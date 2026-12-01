/* 飞书自定义机器人统一推送入口。webhook 为空时静默跳过。 */
(function (global) {
  'use strict';

  async function sendText(text, options) {
    const opts = Object.assign({ type: '任务', force: false }, options || {});
    const setting = global.DB.getSetting();
    const webhook = String(setting.feishuWebhook || '').trim();
    if (!webhook) return { ok: true, skipped: true, reason: '未配置飞书 webhook' };
    if (!opts.force && setting.push && setting.push[opts.type] === false) return { ok: true, skipped: true, reason: '该板块推送已关闭' };
    if (!/^https:\/\/open\.feishu\.cn\/open-apis\/bot\/v2\/hook\//.test(webhook)) throw new Error('飞书 webhook 格式不正确');
    let status = '已发';
    try {
      const response = await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ msg_type: 'text', content: { text: String(text) } })
      });
      const result = await response.json().catch(function () { return {}; });
      if (!response.ok || (result.code != null && result.code !== 0)) throw new Error(result.msg || '飞书返回发送失败');
    } catch (error) {
      status = '失败';
      global.DB.create('notification', { type: opts.type, content: String(text), channel: '飞书', status: status });
      throw error;
    }
    global.DB.create('notification', { type: opts.type, content: String(text), channel: '飞书', status: status });
    return { ok: true, status: status };
  }

  function dailyReminder() {
    const tasks = global.DB.list('task').filter(function (task) { return task.status !== '已完成' && task.status !== '已删除' && task.dueDate <= global.DB.today(); });
    const lines = tasks.slice(0, 8).map(function (task) { return '· ' + task.title; }).join('\n');
    return sendText('【上岸系统 · 今日提醒】\n今天还有 ' + tasks.length + ' 件待办，做一件就很棒。' + (lines ? '\n' + lines : ''), { type: 'task' });
  }

  function weeklyReminder() {
    const start = global.DB.weekStart();
    const done = global.DB.list('task').filter(function (task) { return task.status === '已完成' && task.completedAt && task.completedAt.slice(0, 10) >= start; });
    return sendText('【上岸系统 · 本周回顾】\n本周已完成 ' + done.length + ' 件事。无需追求完美，看看哪些事情让你离目标更近。', { type: 'task' });
  }

  global.Notify = { sendText: sendText, dailyReminder: dailyReminder, weeklyReminder: weeklyReminder };
})(window);
