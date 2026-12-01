/* 与框架无关的通用 UI：标签、进度、Toast、模态框、抽屉。 */
(function (global) {
  'use strict';

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function money(value) {
    return '¥' + Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function minutes(value) {
    const n = Number(value || 0);
    return Math.floor(n / 60) + '小时' + (n % 60 ? (n % 60) + '分' : '');
  }

  function priorityDot(priority) {
    return '<span class="priority-dot priority-' + escapeHtml(priority) + '" aria-label="优先级 ' + escapeHtml(priority) + '"></span>';
  }

  function tag(text, kind) {
    return '<span class="tag tag-' + escapeHtml(kind || 'neutral') + '">' + escapeHtml(text) + '</span>';
  }

  function statusTag(status) {
    const kind = { '已完成': 'success', '进行中': 'info', '已删除': 'muted', '待完成': 'warning', '未还': 'warning', '已还清': 'success', '已发': 'success', '失败': 'danger' }[status] || 'neutral';
    return tag(status, kind);
  }

  function progress(value, label) {
    const pct = Math.max(0, Math.min(100, Number(value) || 0));
    return '<div class="progress" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><span style="width:' + pct + '%"></span></div>' + (label ? '<div class="progress-label">' + escapeHtml(label) + '</div>' : '');
  }

  let toastTimer;
  function toast(message, type) {
    let node = document.getElementById('app-toast');
    if (!node) {
      node = document.createElement('div');
      node.id = 'app-toast';
      node.className = 'toast';
      node.setAttribute('role', 'status');
      document.body.appendChild(node);
    }
    node.textContent = message;
    node.className = 'toast toast-visible ' + (type === 'error' ? 'toast-error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { node.className = 'toast'; }, 2800);
  }

  function closeModal() {
    const root = document.getElementById('ui-modal-root');
    if (root) root.remove();
    document.body.classList.remove('modal-open');
  }

  function modal(options) {
    closeModal();
    const opts = Object.assign({ title: '', content: '', submitText: '保存', cancelText: '取消', size: '', onSubmit: null, onOpen: null }, options || {});
    const root = document.createElement('div');
    root.id = 'ui-modal-root';
    root.className = 'modal-backdrop';
    root.innerHTML = '<section class="modal ' + (opts.size === 'drawer' ? 'modal-drawer' : '') + '" role="dialog" aria-modal="true" aria-label="' + escapeHtml(opts.title) + '">' +
      '<header class="modal-header"><h2>' + escapeHtml(opts.title) + '</h2><button class="icon-btn" type="button" data-close aria-label="关闭">×</button></header>' +
      '<form class="modal-form" novalidate>' + (opts.content || '') +
      '<footer class="modal-footer"><button class="btn btn-ghost" type="button" data-close>' + escapeHtml(opts.cancelText) + '</button><button class="btn btn-primary" type="submit">' + escapeHtml(opts.submitText) + '</button></footer></form></section>';
    document.body.appendChild(root);
    document.body.classList.add('modal-open');
    root.addEventListener('click', function (event) { if (event.target === root || event.target.closest('[data-close]')) closeModal(); });
    root.querySelector('form').addEventListener('submit', async function (event) {
      event.preventDefault();
      const form = event.currentTarget;
      const data = Object.fromEntries(new FormData(form).entries());
      if (typeof opts.onSubmit === 'function') {
        const result = opts.onSubmit(data, form);
        if (result && typeof result.then === 'function') {
          try { if (await result) closeModal(); } catch (error) { toast(error.message || '保存失败', 'error'); }
        } else if (result !== false) closeModal();
      } else closeModal();
    });
    document.addEventListener('keydown', modalEsc);
    setTimeout(function () { const first = root.querySelector('input:not([type=hidden]), textarea, select'); if (first) first.focus(); if (opts.onOpen) opts.onOpen(root); }, 30);
    return root;
  }

  function modalEsc(event) { if (event.key === 'Escape') closeModal(); }

  async function confirm(message, options) {
    const opts = Object.assign({ title: '确认操作', submitText: '确认', danger: false }, options || {});
    return new Promise(function (resolve) {
      closeModal();
      const root = document.createElement('div');
      root.id = 'ui-modal-root'; root.className = 'modal-backdrop';
      root.innerHTML = '<section class="modal modal-small" role="alertdialog" aria-modal="true"><header class="modal-header"><h2>' + escapeHtml(opts.title) + '</h2></header><div class="modal-body"><p>' + escapeHtml(message) + '</p></div><footer class="modal-footer"><button class="btn btn-ghost" data-no>取消</button><button class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" data-yes>' + escapeHtml(opts.submitText) + '</button></footer></section>';
      document.body.appendChild(root); document.body.classList.add('modal-open');
      const done = function (value) { closeModal(); document.removeEventListener('keydown', esc); resolve(value); };
      const esc = function (event) { if (event.key === 'Escape') done(false); };
      root.querySelector('[data-no]').onclick = function () { done(false); };
      root.querySelector('[data-yes]').onclick = function () { done(true); };
      document.addEventListener('keydown', esc);
    });
  }

  function field(label, name, value, options) {
    const opts = Object.assign({ type: 'text', required: false, placeholder: '', rows: 3, options: null, min: '', max: '', step: '' }, options || {});
    let input;
    if (opts.type === 'textarea') input = '<textarea id="f-' + name + '" name="' + name + '" rows="' + opts.rows + '" placeholder="' + escapeHtml(opts.placeholder) + '">' + escapeHtml(value) + '</textarea>';
    else if (opts.type === 'select') input = '<select id="f-' + name + '" name="' + name + '">' + opts.options.map(function (option) { const val = typeof option === 'string' ? option : option.value; const text = typeof option === 'string' ? option : option.label; return '<option value="' + escapeHtml(val) + '"' + (String(value) === String(val) ? ' selected' : '') + '>' + escapeHtml(text) + '</option>'; }).join('') + '</select>';
    else input = '<input id="f-' + name + '" name="' + name + '" type="' + opts.type + '" value="' + escapeHtml(value == null ? '' : value) + '" placeholder="' + escapeHtml(opts.placeholder) + '"' + (opts.required ? ' required' : '') + (opts.min !== '' ? ' min="' + opts.min + '"' : '') + (opts.max !== '' ? ' max="' + opts.max + '"' : '') + (opts.step !== '' ? ' step="' + opts.step + '"' : '') + '>';
    return '<label class="field">' + '<span>' + escapeHtml(label) + (opts.required ? ' <em>*</em>' : '') + '</span>' + input + '</label>';
  }

  global.UI = { escapeHtml: escapeHtml, money: money, minutes: minutes, priorityDot: priorityDot, tag: tag, statusTag: statusTag, progress: progress, toast: toast, modal: modal, confirm: confirm, field: field, closeModal: closeModal };
})(window);
