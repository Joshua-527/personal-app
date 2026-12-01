/* 上岸系统网页后台：Vue 3 + 原生 hash 路由，所有数据经 shared/db.js。 */
(function () {
  'use strict';
  const { createApp, reactive, computed, watch, onMounted, onBeforeUnmount, nextTick } = Vue;
  const C = window.APP_CONFIG;
  const F = window.UI.field;
  const esc = window.UI.escapeHtml;
  const money = window.UI.money;

  const store = reactive({
    route: 'home', tasks: [], goals: [], txns: [], debts: [], sleeps: [], weights: [], exercises: [], water: [], journals: [], knowledge: [], notifications: [], setting: window.DB.getSetting()
  });

  const routeMeta = {
    home: ['首页', '今天要做什么，一眼就知道'], tasks: ['任务管理', '把所有想做的事，拆成可以行动的一步'],
    goals: ['目标管理', '大目标 → 小目标 → 任务 → 子任务'], finance: ['财务管理', '看清现金流，也看清上岸的距离'],
    sleep: ['作息管理', '记录睡眠，不评判状态'], health: ['健康管理', '照顾身体也是上岸的一部分'],
    dashboard: ['数据看板', '用趋势代替连续天数，看见积累'], knowledge: ['知识库', '把看过的内容变成自己的索引'],
    journal: ['日志', '最近 30 天完成的任务'], review: ['复盘', '过去每一天的复盘'], settings: ['设置', '提醒、主题、备份与云同步']
  };

  try { if (window.SEED && !DB.list('goal').length) { window.SEED.maybeSeed(); } } catch (err) { console.warn('seed skipped', err); }

  function refresh() {
    store.tasks = DB.list('task'); store.goals = DB.list('goal'); store.txns = DB.list('txn'); store.debts = DB.list('debt');
    store.sleeps = DB.list('sleep'); store.weights = DB.list('healthWeight'); store.exercises = DB.list('healthExercise');
    store.water = DB.list('healthWater'); store.journals = DB.list('journal'); store.knowledge = DB.list('knowledge');
    store.notifications = DB.list('notification'); store.setting = DB.getSetting();
    document.documentElement.dataset.theme = store.setting.theme || 'ink';
  }
  refresh();
  const unsubscribe = DB.subscribe(refresh);

  function readRoute() {
    const raw = location.hash.replace(/^#\/?/, '').split('?')[0];
    store.route = routeMeta[raw] ? raw : 'home';
  }
  window.addEventListener('hashchange', readRoute);
  readRoute();

  function palette() {
    const css = getComputedStyle(document.documentElement);
    return { primary: css.getPropertyValue('--color-primary').trim(), accent: css.getPropertyValue('--color-accent').trim(), warning: css.getPropertyValue('--color-warning').trim(), text: css.getPropertyValue('--color-text').trim(), muted: css.getPropertyValue('--color-text-muted').trim(), line: css.getPropertyValue('--color-line').trim(), surface: css.getPropertyValue('--color-surface').trim() };
  }

  function chart(id, type, data, options) {
    const canvas = document.getElementById(id);
    if (!canvas || !window.Chart) return;
    if (Chart.getChart(canvas)) Chart.getChart(canvas).destroy();
    const colors = palette();
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.color = colors.muted;
    const base = { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { backgroundColor: colors.text } }, scales: { x: { grid: { display: false }, border: { color: colors.line } }, y: { beginAtZero: true, grid: { color: colors.line }, border: { display: false } } } };
    new Chart(canvas, { type: type, data: data, options: Object.assign(base, options || {}) });
  }

  function goalName(id) { const goal = store.goals.find(function (item) { return item.id === id; }); return goal ? goal.title : '未归属目标'; }
  function priorityRank(value) { return { '高': 0, '中': 1, '低': 2 }[value] == null ? 3 : { '高': 0, '中': 1, '低': 2 }[value]; }
  function activeTasks() { return store.tasks.filter(function (task) { return task.status !== '已完成' && task.status !== '已删除'; }); }
  function completedOn(date) { return store.tasks.filter(function (task) { return task.status === '已完成' && task.completedAt && task.completedAt.slice(0, 10) === date; }); }
  function monthOffset(offset) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
  function shortDate(date) { return String(date || '').slice(5).replace('-', '/'); }

  const mixin = {
    computed: {
      UI: function () { return window.UI; },
      C: function () { return window.APP_CONFIG; },
      DB: function () { return window.DB; },
      store: function () { return store; }
    },
    methods: {
      money: money, ui: window.UI, esc: esc, goalName: goalName, priorityRank: priorityRank, shortDate: shortDate, chart: chart,
      openTask: function (task, parentId, goalId) {
        const value = task || { title: '', note: '', goalId: goalId || '', dueDate: DB.today(), status: '待完成', priority: '中', category: '其他', parentId: parentId || null, repeat: null };
        const goalOptions = [{ value: '', label: '不归属目标' }].concat(store.goals.map(function (goal) { return { value: goal.id, label: (goal.type === '大目标' ? '◆ ' : '· ') + goal.title }; }));
        const parentOptions = [{ value: '', label: '无（作为主任务）' }].concat(store.tasks.filter(function (item) { return item.status !== '已删除' && (!task || item.id !== task.id); }).map(function (item) { return { value: item.id, label: item.title }; }));
        const content = '<div class="form-grid">' +
          F('任务名称', 'title', value.title, { required: true, placeholder: '例如：完成 30 道练习题' }) +
          F('所属目标', 'goalId', value.goalId, { type: 'select', options: goalOptions }) +
          F('截止日期', 'dueDate', value.dueDate, { type: 'date', required: true }) +
          F('优先级', 'priority', value.priority, { type: 'select', options: C.PRIORITIES }) +
          F('状态', 'status', value.status, { type: 'select', options: C.TASK_STATUS.filter(function (s) { return s !== '已删除'; }) }) +
          F('分类', 'category', value.category, { type: 'select', options: C.CATEGORIES }) +
          F('父任务', 'parentId', value.parentId || '', { type: 'select', options: parentOptions }) +
          F('重复规则', 'repeat', value.repeat || '', { type: 'select', options: ['', '每天', '每周', '工作日'].map(function (s) { return { value: s, label: s || '不重复' }; }) }) +
          F('备注', 'note', value.note, { type: 'textarea', rows: 3, placeholder: '写下下一步，减少开始时的思考' }) + '</div>';
        UI.modal({ title: task ? '编辑任务' : '新增任务', content: content, onSubmit: function (data) {
          data.parentId = data.parentId || null; data.repeat = data.repeat || null;
          if (task) DB.update('task', task.id, data); else DB.create('task', data);
          UI.toast(task ? '任务已更新' : '任务已加入清单');
        } });
      },
      toggleTask: function (task) { DB.update('task', task.id, { status: task.status === '已完成' ? '待完成' : '已完成' }); },
      deleteTask: async function (task) { if (await UI.confirm('把「' + task.title + '」移到已删除？此操作不会影响其他任务。', { title: '删除任务', submitText: '移到已删除', danger: true })) { DB.remove('task', task.id); UI.toast('已移到已删除'); } },
      openGoal: function (goal, parentId) {
        const value = goal || { title: '', type: parentId ? '小目标' : '大目标', parentId: parentId || null, domain: '个人·重建', description: '', startDate: DB.today(), endDate: '', kpi: '', status: '进行中', progress: 0 };
        const content = '<div class="form-grid">' + F('目标名称', 'title', value.title, { required: true }) +
          F('领域', 'domain', value.domain || '个人·重建', { type: 'select', options: ['财务·搞钱', '事业·电商', '个人·重建', '学习·成长', '社交·表达', '信仰'] }) +
          F('目标层级', 'type', value.type, { type: 'select', options: ['大目标', '小目标'] }) +
          F('所属大目标', 'parentId', value.parentId || '', { type: 'select', options: [{ value: '', label: '无' }].concat(store.goals.filter(function (g) { return g.type === '大目标' && (!goal || g.id !== goal.id); }).map(function (g) { return { value: g.id, label: g.title }; })) }) +
          F('开始日期', 'startDate', value.startDate, { type: 'date' }) + F('结束日期', 'endDate', value.endDate, { type: 'date' }) +
          F('量化指标 KPI', 'kpi', value.kpi, { placeholder: '例如：完成 120 小时有效学习' }) +
          F('状态', 'status', value.status, { type: 'select', options: ['进行中', '已完成', '暂停'] }) +
          F('进度（0–100）', 'progress', value.progress, { type: 'number', min: 0, max: 100 }) +
          F('描述', 'description', value.description, { type: 'textarea', rows: 3 }) + '</div>';
        UI.modal({ title: goal ? '编辑目标' : '新增目标', content: content, onSubmit: function (data) {
          data.parentId = data.type === '小目标' ? (data.parentId || null) : null;
          if (goal) DB.update('goal', goal.id, data); else DB.create('goal', data); UI.toast('目标已保存');
        } });
      },
      deleteGoal: async function (goal) { if (await UI.confirm('删除「' + goal.title + '」及其下的小目标、任务和子任务？', { title: '删除目标', submitText: '确认删除', danger: true })) { DB.remove('goal', goal.id); UI.toast('目标已删除'); } },
      openTxn: function (txn) {
        const value = txn || { type: '支出', amount: '', category: '其他', date: DB.today(), note: '', account: '默认账户' };
        const content = '<div class="form-grid">' + F('类型', 'type', value.type, { type: 'select', options: C.TXN_TYPES }) +
          F('金额（元）', 'amount', value.amount, { type: 'number', min: 0, step: '0.01', required: true }) + F('分类', 'category', value.category, { type: 'select', options: C.TXN_CATEGORIES }) +
          F('日期', 'date', value.date, { type: 'date', required: true }) + F('账户', 'account', value.account) + F('备注', 'note', value.note, { type: 'textarea', rows: 2 }) + '</div>';
        UI.modal({ title: txn ? '编辑流水' : '记一笔', content: content, onSubmit: function (data) { if (txn) DB.update('txn', txn.id, data); else DB.create('txn', data); UI.toast('流水已保存'); } });
      },
      deleteTxn: async function (txn) { if (await UI.confirm('删除这笔 ' + money(txn.amount) + ' 的流水？', { title: '删除流水', submitText: '删除', danger: true })) { DB.remove('txn', txn.id); UI.toast('流水已删除'); } },
      openDebt: function (debt) {
        const value = debt || { name: '', principal: '', rate: '', monthlyPayment: '', startDate: DB.today(), status: '未还', note: '' };
        const content = '<div class="form-grid">' + F('债务名称', 'name', value.name, { required: true }) + F('本金（元）', 'principal', value.principal, { type: 'number', min: 0, step: '0.01' }) +
          F('年利率（%）', 'rate', value.rate, { type: 'number', min: 0, step: '0.01' }) + F('月供（元）', 'monthlyPayment', value.monthlyPayment, { type: 'number', min: 0, step: '0.01' }) +
          F('开始日期', 'startDate', value.startDate, { type: 'date' }) + F('状态', 'status', value.status, { type: 'select', options: ['未还', '已还清'] }) + F('备注', 'note', value.note, { type: 'textarea', rows: 2 }) + '</div>';
        UI.modal({ title: debt ? '编辑债务' : '新增债务', content: content, onSubmit: function (data) { if (debt) DB.update('debt', debt.id, data); else DB.create('debt', data); UI.toast('债务已保存'); } });
      },
      deleteDebt: async function (debt) { if (await UI.confirm('删除债务「' + debt.name + '」？', { title: '删除债务', submitText: '删除', danger: true })) { DB.remove('debt', debt.id); UI.toast('债务已删除'); } },
      openSleep: function (record) {
        const value = record || { date: DB.today(), sleepTime: store.setting.sleepPlan.sleep, wakeTime: store.setting.sleepPlan.wake, note: '' };
        const content = '<div class="form-grid">' + F('日期', 'date', value.date, { type: 'date', required: true }) + F('入睡时间', 'sleepTime', value.sleepTime, { type: 'time', required: true }) +
          F('起床时间', 'wakeTime', value.wakeTime, { type: 'time', required: true }) + F('备注', 'note', value.note, { type: 'textarea', rows: 2 }) + '</div>';
        UI.modal({ title: record ? '编辑作息' : '记录作息', content: content, onSubmit: function (data) { if (record) DB.update('sleep', record.id, data); else DB.create('sleep', data); UI.toast('作息已记录'); } });
      },
      deleteSleep: async function (record) { if (await UI.confirm('删除 ' + record.date + ' 的作息记录？', { title: '删除记录', submitText: '删除', danger: true })) { DB.remove('sleep', record.id); UI.toast('记录已删除'); } },
      openWeight: function (record) {
        const value = record || { date: DB.today(), weight: '' };
        UI.modal({ title: record ? '编辑体重' : '记录体重', content: '<div class="form-grid">' + F('日期', 'date', value.date, { type: 'date', required: true }) + F('体重（kg）', 'weight', value.weight, { type: 'number', min: 0, step: '0.1', required: true }) + '</div>', onSubmit: function (data) { if (record) DB.update('healthWeight', record.id, data); else DB.create('healthWeight', data); UI.toast('体重已记录'); } });
      },
      openKnowledge: function (item) {
        const value = item || { title: '', sourcePath: '', aiSummary: '', category: '未分类', tags: [] };
        const content = '<div class="form-grid">' + F('标题', 'title', value.title, { required: true }) + F('分类', 'category', value.category, { type: 'select', options: ['未分类', '学习', '工作', '财务', '健康', '上岸'] }) +
          F('本地路径 / 链接', 'sourcePath', value.sourcePath, { placeholder: '/Users/… 或 https://…' }) + F('标签（逗号分隔）', 'tags', (value.tags || []).join(', ')) + F('AI 总结', 'aiSummary', value.aiSummary, { type: 'textarea', rows: 4, placeholder: 'v1 预留字段，可手动填写' }) + '</div>';
        UI.modal({ title: item ? '编辑知识条目' : '新增知识条目', content: content, onSubmit: function (data) { data.tags = String(data.tags || '').split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean); if (item) DB.update('knowledge', item.id, data); else DB.create('knowledge', data); UI.toast('知识条目已保存'); } });
      },
      deleteKnowledge: async function (item) { if (await UI.confirm('删除「' + item.title + '」？', { title: '删除条目', submitText: '删除', danger: true })) { DB.remove('knowledge', item.id); UI.toast('条目已删除'); } },
      openNotifications: function () {
        const rows = store.notifications.slice().sort(function (a, b) { return String(b.time).localeCompare(String(a.time)); });
        UI.modal({ title: '消息中心', size: 'drawer', submitText: '全部已读', cancelText: '关闭', content: rows.length ? rows.map(function (item) { return '<div class="notification-item"><div class="row-between">' + UI.tag(item.type, 'info') + '<span class="small muted">' + esc(item.time.slice(0, 16).replace('T', ' ')) + '</span></div><p style="margin-top:8px">' + esc(item.content) + '</p><div class="small muted">' + esc(item.channel) + ' · ' + esc(item.status) + '</div></div>'; }).join('') : '<div class="empty"><strong>还没有消息</strong>配置飞书后，提醒会记录在这里。</div>', onSubmit: function () { store.notifications.forEach(function (item) { if (!item.readAt) DB.update('notification', item.id, { readAt: new Date().toISOString() }); }); UI.toast('已全部标为已读'); } });
      }
    }
  };

  const TaskRow = {
    props: { task: { type: Object, required: true }, showGoal: { type: Boolean, default: false } },
    emits: ['edit', 'toggle', 'remove'],
    template: '<div class="task-row" :class="{completed: task.status === \'已完成\'}" @click="$emit(\'edit\', task)" @keydown.enter="$emit(\'edit\', task)" role="button" tabindex="0"><button class="task-del" type="button" @click.stop=\"$emit(\'remove\', task)\" aria-label="删除任务">✕</button><button class="task-check" type="button" @click.stop="$emit(\'toggle\', task)" :aria-label="task.status === \'已完成\' ? \'恢复任务\' : \'完成任务\'">✓</button><div class="grow"><div class="row"><span class="priority-dot" :class="\'priority-\' + task.priority"></span><span class="task-title">{{ task.title }}</span><span v-if="task.parentId" class="tag tag-muted">子任务</span></div><div class="task-meta"><span>{{ task.dueDate }}</span><span>{{ task.category }}</span><span v-if="showGoal">{{ task.goalId ? goalName(task.goalId) : \'无目标\' }}</span><span v-if="task.repeat">{{ task.repeat }}</span></div></div><span class="tag" :class="task.status === \'已完成\' ? \'tag-success\' : task.status === \'进行中\' ? \'tag-info\' : \'tag-warning\'">{{ task.status }}</span></div>',
    methods: { goalName: goalName }
  };
  const StatCard = { props: ['label', 'value', 'note', 'tone'], template: '<article class="card stat"><div><div class="stat-label">{{ label }}</div><div class="stat-value" :class="tone || \'\'">{{ value }}</div></div><div class="stat-note">{{ note }}</div></article>' };
  const EmptyState = { props: ['title', 'text'], template: '<div class="empty"><strong>{{ title }}</strong><span>{{ text }}</span></div>' };

  const App = {
    setup() {
      const unread = computed(function () { return store.notifications.filter(function (item) { return !item.readAt; }).length; });
      const dateLabel = computed(function () { return new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date()); });
      const current = computed(function () { return routeMeta[store.route]; });
      onMounted(function () { document.documentElement.dataset.theme = store.setting.theme || 'ink'; PWA.register(); if (window.Sync) Sync.autoStart().then(function () { refresh(); }); });
      watch(function () { return store.route; }, function () { UI.closeModal(); if (window.Chart) Object.values(Chart.instances || {}).forEach(function (instance) { instance.destroy(); }); window.scrollTo(0, 0); });
      return { store: store, unread: unread, dateLabel: dateLabel, current: current, openNotifications: mixin.methods.openNotifications };
    },
    template: '<div class="app-shell"><aside class="sidebar"><a class="brand" href="#/home"><span class="brand-mark">上</span><span class="brand-text"><strong>上岸系统</strong><small>SHANGAN / 2026</small></span></a><nav class="nav" aria-label="主导航"><a v-for="item in nav" :key="item.key" :href="\'#/\' + item.key" :class="{active: store.route === item.key}"><span class="nav-icon" aria-hidden="true">{{ item.icon }}</span><span>{{ item.label }}</span></a></nav></aside><div class="workspace"><header class="topbar"><div><div class="eyebrow">{{ current[0] }}</div><div class="topbar-date">{{ dateLabel }}</div></div><div class="row"><a class="btn btn-ghost btn-sm" href="../app-personal/index.html">个人 App</a><a class="btn btn-ghost btn-sm" href="../app-finance/index.html">财务 App</a><button class="icon-btn" type="button" aria-label="消息" @click="openNotifications">♧<span v-if="unread" class="red-dot"></span></button></div></header><main class="content"><component :is="store.route + \'-view\'"></component></main></div></div>',
    data: function () { return { nav: [{ key: 'home', label: '首页', icon: '⌂' }, { key: 'tasks', label: '任务管理', icon: '☑' }, { key: 'goals', label: '目标管理', icon: '◎' }, { key: 'finance', label: '财务管理', icon: '¥' }, { key: 'sleep', label: '作息管理', icon: '◷' }, { key: 'health', label: '健康管理', icon: '♡' }, { key: 'dashboard', label: '数据看板', icon: '▥' }, { key: 'knowledge', label: '知识库', icon: '▤' }, { key: 'journal', label: '日志', icon: '▤' }, { key: 'review', label: '复盘', icon: '✎' }, { key: 'settings', label: '设置', icon: '⚙' }] }; }
  };

  const app = createApp(App);
  app.component('task-row', TaskRow); app.component('stat-card', StatCard); app.component('empty-state', EmptyState);
  Object.assign(app.config.globalProperties, { UI: window.UI, C: window.APP_CONFIG, DB: window.DB, store: store });
  app.mixin(mixin);
  const HomeView = {
    data: function () { return { tab: '今日', expanded: false }; },
    computed: {
      bigGoal: function () { return store.goals.filter(function (g) { return g.type === '大目标' && g.status !== '已完成'; }).sort(function (a, b) { return String(a.endDate || '9999').localeCompare(String(b.endDate || '9999')); })[0] || null; },
      daysLeft: function () { if (!this.bigGoal || !this.bigGoal.endDate) return null; return Math.ceil((new Date(this.bigGoal.endDate + 'T12:00:00') - new Date(DB.today() + 'T12:00:00')) / 86400000); },
      todayTasks: function () { return activeTasks().filter(function (t) { return t.dueDate <= DB.today(); }).sort(function (a, b) { return priorityRank(a.priority) - priorityRank(b.priority) || String(a.dueDate).localeCompare(String(b.dueDate)); }); },
      visibleTasks: function () {
        if (this.tab === '已完成') return store.tasks.filter(function (t) { return t.status === '已完成'; }).sort(function (a, b) { return String(b.completedAt).localeCompare(String(a.completedAt)); });
        const start = DB.weekStart(), end = DB.addDays(start, 6), month = DB.today().slice(0, 7);
        return activeTasks().filter(function (t) { return this.tab === '今日' ? t.dueDate <= DB.today() : this.tab === '本周' ? t.dueDate >= start && t.dueDate <= end : String(t.dueDate).startsWith(month); }.bind(this)).sort(function (a, b) { return priorityRank(a.priority) - priorityRank(b.priority) || String(a.dueDate).localeCompare(String(b.dueDate)); });
      },
      weekDone: function () { return store.tasks.filter(function (t) { return t.status === '已完成' && t.completedAt && t.completedAt.slice(0, 10) >= DB.weekStart(); }); },
      weekActive: function () { return activeTasks().filter(function (t) { return t.dueDate >= DB.weekStart() && t.dueDate <= DB.addDays(DB.weekStart(), 6); }); },
      weekRate: function () { const total = this.weekDone.length + this.weekActive.length; return total ? Math.round(this.weekDone.length / total * 100) : 0; },
      upcoming: function () { return activeTasks().filter(function (t) { return t.dueDate > DB.today(); }).sort(function (a, b) { return String(a.dueDate).localeCompare(String(b.dueDate)); }).slice(0, 5); },
      finance: function () { return DB.financeSummary(); }
    },
    template: '<section><div class="page-head"><div><div class="eyebrow">TODAY / 首屏零思考</div><h1>今天，先做这一件。</h1><p>不用一次做完所有事。划掉一件，剩余就少一件。</p></div><button class="btn btn-primary" type="button" @click="openTask()">＋ 新增任务</button></div>' +
      '<article class="hero"><div><div class="eyebrow">30 天目标</div><template v-if="bigGoal"><h2>{{ bigGoal.title }}</h2><p>{{ bigGoal.kpi || bigGoal.description || \'把注意力放在下一步。\' }}</p><div style="margin-top:22px"><div class="progress"><span :style="{width: bigGoal.progress + \'%\'}"></span></div><div class="row-between small" style="margin-top:8px"><span>进度 {{ bigGoal.progress }}%</span><span>{{ daysLeft === null ? \'未设截止\' : daysLeft >= 0 ? \'还剩 \' + daysLeft + \' 天\' : \'已过截止，继续也算数\' }}</span></div></div><button class="btn btn-accent btn-sm" style="margin-top:18px" type="button" @click="expanded = !expanded">{{ expanded ? \'收起详情\' : \'展开详情\' }}</button></template><template v-else><h2>先定一个想靠近的大目标</h2><p>目标不用宏大，具体到可以在 30 天内验证就好。</p><button class="btn btn-accent btn-sm" style="margin-top:18px" type="button" @click="openGoal()">＋ 建立目标</button></template></div><div class="hero-number">{{ bigGoal ? bigGoal.progress : 0 }}<small>PERCENT / 目标进度</small></div><div v-if="expanded && bigGoal" class="grid-2" style="grid-column:1/-1;padding-top:20px;border-top:1px solid var(--color-primary-dark)"><div><div class="eyebrow">时间</div><p>{{ bigGoal.startDate }} → {{ bigGoal.endDate || \'未设\' }}</p></div><div><div class="eyebrow">衡量方式</div><p>{{ bigGoal.kpi || \'暂未填写 KPI\' }}</p></div><div style="grid-column:1/-1"><p>{{ bigGoal.description || \'暂时没有补充描述。\' }}</p><button class="btn btn-accent btn-sm" type="button" @click="openGoal(bigGoal)">编辑目标</button></div></div></article>' +
      '<div class="home-grid"><section class="card"><div class="card-head"><div><div class="eyebrow">ACTION LIST</div><h2 style="margin-top:5px">任务看板</h2></div><div class="tabs"><button v-for="item in [\'今日\', \'本周\', \'本月\', \'已完成\']" :key="item" type="button" :class="{active: tab === item}" @click="tab = item">{{ item }}</button></div></div><task-row v-for="task in visibleTasks" :key="task.id" :task="task" show-goal @edit="openTask" @toggle="toggleTask" @remove="deleteTask"></task-row><empty-state v-if="!visibleTasks.length" title="这里暂时是空的" text="添加一件小事，或者好好休息都可以。"></empty-state></section>' +
      '<aside class="side-stack"><section class="card"><div class="eyebrow">THIS WEEK</div><h2 style="margin:6px 0 14px">本周完成率</h2><div class="stat-value accent">{{ weekRate }}<span style="font-size:16px">%</span></div><div class="progress"><span :style="{width: weekRate + \'%\'}"></span></div><p class="goal-caption">已完成 {{ weekDone.length }} 件 · 待完成 {{ weekActive.length }} 件</p></section><section class="card"><div class="card-head"><h3>接下来</h3><a href="#/tasks" class="small">全部任务 →</a></div><div class="mini-list"><div class="mini-item" v-for="task in upcoming" :key="task.id"><div><div class="row"><span class="priority-dot" :class="\'priority-\' + task.priority"></span><span>{{ task.title }}</span></div><div class="small muted">{{ task.dueDate }}</div></div><button class="btn btn-ghost btn-sm" type="button" @click="openTask(task)">详情</button></div><div v-if="!upcoming.length" class="small muted">没有即将到期的任务，节奏可以慢一点。</div></div></section></aside></div></section>'
  };
  app.component('home-view', HomeView);

  const TasksView = {
    data: function () { return { status: 'active', priority: '', category: '', goalId: '', search: '' }; },
    computed: {
      filtered: function () {
        return store.tasks.filter(function (task) {
          if (this.status === 'active' && (task.status === '已删除')) return false;
          if (this.status !== 'active' && this.status !== 'all' && task.status !== this.status) return false;
          if (this.status === 'active' && task.status === '已完成') return false;
          if (this.priority && task.priority !== this.priority) return false;
          if (this.category && task.category !== this.category) return false;
          if (this.goalId && task.goalId !== this.goalId) return false;
          if (this.search && !(task.title + ' ' + (task.note || '')).toLowerCase().includes(this.search.toLowerCase())) return false;
          return true;
        }.bind(this)).sort(function (a, b) { return priorityRank(a.priority) - priorityRank(b.priority) || String(a.dueDate).localeCompare(String(b.dueDate)); });
      },
      activeCount: function () { return activeTasks().length; }
    },
    template: '<section><div class="page-head"><div><div class="eyebrow">TASKS / 行动清单</div><h1>任务管理</h1><p>当前活跃 {{ activeCount }} 件。删除采用软删除，随时可以恢复。</p></div><button class="btn btn-primary" type="button" @click="openTask()">＋ 新增任务</button></div><div class="card"><div class="filter-bar"><input class="input" v-model="search" placeholder="搜索标题或备注"><select v-model="status"><option value="active">活跃任务</option><option value="all">全部状态</option><option value="待完成">待完成</option><option value="进行中">进行中</option><option value="已完成">已完成</option><option value="已删除">已删除</option></select><select v-model="priority"><option value="">全部优先级</option><option v-for="p in [\'高\',\'中\',\'低\']" :key="p" :value="p">{{ p }}</option></select><select v-model="category"><option value="">全部分类</option><option v-for="c in categories" :key="c" :value="c">{{ c }}</option></select><select v-model="goalId"><option value="">全部目标</option><option v-for="g in store.goals" :key="g.id" :value="g.id">{{ g.title }}</option></select></div><div class="row-between" style="margin-bottom:8px"><span class="small muted">筛选结果 {{ filtered.length }} 件</span><button v-if="filtered.length" class="btn btn-ghost btn-sm" type="button" @click="status = \'all\'; priority = \'\'; category = \'\'; goalId = \'\'; search = \'\'">清除筛选</button></div><task-row v-for="task in filtered" :key="task.id" :task="task" show-goal @edit="openTask" @toggle="toggleTask" @remove="deleteTask"></task-row><empty-state v-if="!filtered.length" title="没有符合条件的任务" text="试试调整筛选，或新增一件小事。"></empty-state></div><div class="notice section-gap">小提示：在任务详情的「父任务」中选择一项，即可完成子任务拆分。已删除任务可在状态筛选中查看并编辑恢复。</div></section>',
    data: function () { return { status: 'active', priority: '', category: '', goalId: '', search: '', categories: C.CATEGORIES }; }
  };
  app.component('tasks-view', TasksView);

  const DOMAINS = ['财务·搞钱', '事业·电商', '个人·重建', '学习·成长', '社交·表达', '信仰'];
  const GoalsView = {
    computed: {
      groups: function () {
        const list = DOMAINS.map(function (name) {
          return { name: name, goals: store.goals.filter(function (g) { return g.type === '大目标' && (g.domain || '个人·重建') === name; }) };
        });
        const other = store.goals.filter(function (g) { return g.type === '大目标' && DOMAINS.indexOf(g.domain || '个人·重建') < 0; });
        if (other.length) list.push({ name: '未分类', goals: other });
        return list;
      }
    },
    methods: {
      children: function (id) { return store.goals.filter(function (g) { return g.parentId === id && g.type === '小目标'; }); },
      tasks: function (id) { return store.tasks.filter(function (t) { return t.goalId === id && t.status !== '已删除'; }); },
      doneCount: function (id) { return store.tasks.filter(function (t) { return t.goalId === id && t.status === '已完成'; }).length; },
      allTasks: function (goal) {
        const ids = [goal.id].concat(this.children(goal.id).map(function (g) { return g.id; }));
        const self = this;
        return store.tasks.filter(function (t) { return ids.indexOf(t.goalId) >= 0 && t.status !== '已删除'; });
      },
      progressOf: function (goal) {
        const tasks = this.allTasks(goal);
        if (!tasks.length) return goal.progress || 0;
        return Math.round(tasks.filter(function (t) { return t.status === '已完成'; }).length / tasks.length * 100);
      }
    },
    template: `<section><div class="page-head"><div><div class="eyebrow">PANORAMA / 全景看板</div><h1>目标管理</h1><p>六个领域，大目标 → 小目标 → 任务，每一层都能直接改。</p></div><button class="btn btn-primary" type="button" @click="openGoal()">＋ 新增大目标</button></div><div class="tree"><article class="tree-group" v-for="group in groups" :key="group.name"><div class="tree-head"><div class="grow"><div class="eyebrow">DOMAIN</div><h2 style="margin-top:4px">{{ group.name }}</h2></div><button class="btn btn-ghost btn-sm" type="button" @click="openGoal()">＋ 目标</button></div><div class="tree-children"><div v-if="!group.goals.length" class="small muted">这个领域还没有目标，先写一个想靠近的。</div><div class="tree-node" v-for="goal in group.goals" :key="goal.id"><div class="node-line"><div class="grow"><div class="node-title"><strong>{{ goal.title }}</strong><span class="tag tag-info">{{ goal.status }}</span><span class="tag">{{ progressOf(goal) }}%</span></div><div class="progress" style="max-width:420px;margin-top:8px"><span :style="{width: progressOf(goal) + \'%\'}"></span></div><div class="small muted" style="margin-top:6px">{{ goal.kpi || goal.description || '还没写衡量方式' }} · 任务 {{ allTasks(goal).length }} 件 / 已完成 {{ allTasks(goal).filter(t => t.status === '已完成').length }}</div></div><div class="inline-actions"><button class="btn btn-ghost btn-sm" type="button" @click="openGoal(goal)">编辑</button><button class="btn btn-ghost btn-sm" type="button" @click="openGoal(null, goal.id)">＋ 小目标</button><button class="btn btn-primary btn-sm" type="button" @click="openTask(null, null, goal.id)">＋ 任务</button><button class="btn btn-ghost btn-sm" type="button" @click="deleteGoal(goal)">删除</button></div></div><div class="tree-children" style="padding:0 0 0 18px"><div class="tree-node" v-for="small in children(goal.id)" :key="small.id"><div class="node-line"><div class="grow"><div class="node-title"><strong>{{ small.title }}</strong><span class="tag">{{ small.progress || 0 }}%</span></div></div><div class="inline-actions"><button class="btn btn-ghost btn-sm" type="button" @click="openGoal(small)">编辑</button><button class="btn btn-primary btn-sm" type="button" @click="openTask(null, null, small.id)">＋ 任务</button><button class="btn btn-ghost btn-sm" type="button" @click="deleteGoal(small)">删除</button></div></div><div class="tree-node" v-for="task in tasks(small.id)" :key="task.id" style="margin-left:12px"><div class="node-line"><div class="grow"><div class="node-title"><span class="priority-dot" :class="\'priority-\' + task.priority"></span><span :class="{completed: task.status === \'已完成\'}">{{ task.title }}</span><span class="tag" :class="task.status === \'已完成\' ? \'tag-success\' : \'tag-warning\'">{{ task.status }}</span></div></div><div class="inline-actions"><button class="btn btn-ghost btn-sm" type="button" @click="openTask(task)">编辑</button><button class="btn btn-ghost btn-sm" type="button" @click="deleteTask(task)">删除</button></div></div></div></div><div class="tree-node" v-for="task in tasks(goal.id)" :key="task.id" style="margin-left:2px"><div class="node-line"><div class="grow"><div class="node-title"><span class="priority-dot" :class="\'priority-\' + task.priority"></span><span :class="{completed: task.status === \'已完成\'}">{{ task.title }}</span><span class="tag" :class="task.status === \'已完成\' ? \'tag-success\' : \'tag-warning\'">{{ task.status }}</span></div></div><div class="inline-actions"><button class="btn btn-ghost btn-sm" type="button" @click="toggleTask(task)">{{ task.status === \'已完成\' ? \'恢复\' : \'完成\' }}</button><button class="btn btn-ghost btn-sm" type="button" @click="deleteTask(task)">删除</button></div></div></div></div></div></article></div></section>`,
    data: function () { return { domains: DOMAINS }; }
  };
  app.component('goals-view', GoalsView);

  const LogView = {
    computed: {
      days: function () {
        const limit = DB.addDays(DB.today(), -30);
        const done = store.tasks.filter(function (t) { return t.status === '已完成' && t.completedAt && String(t.completedAt).slice(0, 10) >= limit; });
        const map = {};
        done.forEach(function (t) {
          const day = String(t.completedAt).slice(0, 10);
          (map[day] = map[day] || []).push(t);
        });
        return Object.keys(map).sort().reverse().map(function (day) { return { date: day, tasks: map[day] }; });
      },
      total: function () { return this.days.reduce(function (sum, d) { return sum + d.tasks.length; }, 0); }
    },
    template: `<section><div class="page-head"><div><div class="eyebrow">LOG / 最近 30 天</div><h1>日志</h1><p>不看连续天数，只看这段时间真正完成了什么。</p></div><span class="tag tag-success">共 {{ total }} 件</span></div><div class="card"><div class="log-day" v-for="day in days" :key="day.date"><div class="log-date">{{ day.date }} 周{{ '日一二三四五六'[new Date(day.date + 'T00:00:00').getDay()] }}</div><div class="done-list"><div v-for="task in day.tasks" :key="task.id">{{ task.title }}</div></div></div><empty-state v-if="!days.length" title="最近 30 天还没有完成记录" text="完成第一件任务后，这里会开始有东西。"></empty-state></div></section>`
  };
  app.component('journal-view', LogView);




  const FinanceView = {
    data: function () { return { month: DB.today().slice(0, 7) }; },
    computed: {
      summary: function () { return DB.financeSummary(this.month); },
      rows: function () { return store.txns.filter(function (t) { return String(t.date).startsWith(this.month); }.bind(this)).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }); },
      cumulativeIncome: function () { return store.txns.filter(function (t) { return t.type === '收入'; }).reduce(function (sum, t) { return sum + Number(t.amount); }, 0); },
      debtTotal: function () { return store.debts.filter(function (d) { return d.status !== '已还清'; }).reduce(function (sum, d) { return sum + Number(d.principal || 0); }, 0); },
      milestones: function () { return C.MILESTONES.map(function (m) { return Object.assign({}, m, { value: this.cumulativeIncome, percent: Math.min(100, Math.round(this.cumulativeIncome / m.target * 100)) }); }.bind(this)); },
      trend: function () { return Array.from({ length: 6 }, function (_, index) { const month = monthOffset(index - 5); const s = DB.financeSummary(month); return { month: month.slice(5), income: s.income, expense: s.expense }; }); }
    },
    updated: function () { this.$nextTick(function () { chart('finance-trend', 'line', { labels: this.trend.map(function (x) { return x.month; }), datasets: [{ label: '收入', data: this.trend.map(function (x) { return x.income; }), borderColor: palette().primary, backgroundColor: palette().primary, tension: .25 }, { label: '支出', data: this.trend.map(function (x) { return x.expense; }), borderColor: palette().warning, backgroundColor: palette().warning, tension: .25 }] }, { plugins: { legend: { display: true } } }); }.bind(this)); },
    template: `<section><div class="page-head"><div><div class="eyebrow">FINANCE / 现金流</div><h1>财务管理</h1><p>记录每一笔，不苛待自己；看趋势，不看单日波动。</p></div><div class="page-actions"><input class="input" type="month" v-model="month" aria-label="统计月份"><button class="btn btn-primary" type="button" @click="openTxn()">＋ 记一笔</button></div></div>
      <div class="grid-3"><stat-card label="本月收入" :value="money(summary.income)" note="所有收入累计" tone="accent"></stat-card><stat-card label="本月支出" :value="money(summary.expense)" note="所有支出累计" tone="warning"></stat-card><stat-card label="本月结余" :value="money(summary.balance)" :note="summary.balance >= 0 ? '正结余，继续积累' : '先看见，再调整'" :tone="summary.balance >= 0 ? 'accent' : 'warning'"></stat-card></div>
      <div class="finance-layout section-gap"><div class="stack"><section class="card"><div class="card-head"><h2>收支趋势</h2><span class="small muted">最近 6 个月</span></div><div class="chart-box"><canvas id="finance-trend"></canvas></div></section><section class="card flush"><div class="card-head" style="padding:20px 20px 0"><h2>流水明细</h2><span class="small muted">{{ rows.length }} 笔</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>日期</th><th>分类 / 备注</th><th>账户</th><th>金额</th><th>操作</th></tr></thead><tbody><tr v-for="txn in rows" :key="txn.id"><td class="mono">{{ txn.date }}</td><td><div>{{ txn.category }}</div><div class="small muted">{{ txn.note || '—' }}</div></td><td class="small">{{ txn.account }}</td><td :class="txn.type === '收入' ? 'amount-in' : 'amount-out'">{{ txn.type === '收入' ? '+' : '−' }}{{ money(txn.amount) }}</td><td><div class="inline-actions"><button class="btn btn-ghost btn-sm" type="button" @click="openTxn(txn)">编辑</button><button class="btn btn-ghost btn-sm" type="button" @click="deleteTxn(txn)">删除</button></div></td></tr></tbody></table></div><empty-state v-if="!rows.length" title="本月还没有流水" text="点击「记一笔」开始记录。"></empty-state></section></div>
      <aside class="stack"><section class="card"><div class="eyebrow">SHORE PROGRESS</div><h2 style="margin:6px 0 4px">上岸进度</h2><p class="small muted">累计收入 {{ money(cumulativeIncome) }}</p><div class="milestone" :class="{reached: m.percent >= 100}" v-for="m in milestones" :key="m.label"><div class="milestone-head"><strong>{{ m.label }}</strong><span class="mono">{{ m.percent }}%</span></div><div class="progress"><span :style="{width: m.percent + '%'}"></span></div><div class="small muted" style="margin-top:5px">目标 {{ money(m.target) }}</div></div></section><section class="card"><div class="card-head"><div><h2>债务清单</h2><p class="small muted">未还本金 {{ money(debtTotal) }}</p></div><button class="btn btn-ghost btn-sm" type="button" @click="openDebt()">＋ 新增</button></div><div class="stack"><article class="card" style="padding:15px" v-for="debt in store.debts" :key="debt.id"><div class="row-between"><strong>{{ debt.name }}</strong><span class="tag" :class="debt.status === '已还清' ? 'tag-success' : 'tag-warning'">{{ debt.status }}</span></div><div class="row-between small" style="margin-top:8px"><span class="muted">本金</span><b class="mono">{{ money(debt.principal) }}</b></div><div class="row-between small"><span class="muted">月供 / 年利率</span><span>{{ money(debt.monthlyPayment) }} / {{ debt.rate }}%</span></div><div class="inline-actions" style="margin-top:10px"><button class="btn btn-ghost btn-sm" type="button" @click="openDebt(debt)">编辑</button><button class="btn btn-ghost btn-sm" type="button" @click="deleteDebt(debt)">删除</button></div></article><div v-if="!store.debts.length" class="small muted">暂无债务记录。</div></div></section></aside></div></section>`
  };
  app.component('finance-view', FinanceView);

  const SleepView = {
    data: function () { return { plan: Object.assign({}, store.setting.sleepPlan), push: store.setting.timetablePush !== false, form: { date: DB.today(), sleepTime: store.setting.sleepPlan.sleep, wakeTime: store.setting.sleepPlan.wake, note: '' } }; },
    computed: {
      recent: function () { const map = {}; store.sleeps.forEach(function (r) { map[r.date] = r; }); return Object.values(map).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); }).slice(-14); },
      average: function () { return this.recent.length ? Math.round(this.recent.reduce(function (sum, r) { return sum + Number(r.duration || 0); }, 0) / this.recent.length) : 0; },
      preview: function () { return DB.sleepDuration(this.form.sleepTime, this.form.wakeTime); },
      history: function () { return store.sleeps.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }); },
      timetable: function () { return (window.APP_CONFIG.TIMETABLE || []); },
      nowHM: function () { const d = new Date(Date.now() + 8 * 3600 * 1000); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); },
      nowIndex: function () { const hm = this.nowHM; return this.timetable.findIndex(function (n) { return hm >= n.time && hm < n.end; }); },
      bjDay: function () { const d = new Date(Date.now() + 8 * 3600 * 1000); return d.getUTCDay(); }
    },
    methods: { savePush: function () { DB.saveSetting({ timetablePush: this.push }); UI.toast(this.push ? '时间表推送已开启（周一至周六）' : '时间表推送已关闭'); }, savePlan: function () { DB.saveSetting({ sleepPlan: Object.assign({}, this.plan) }); UI.toast('作息计划已更新'); }, saveRecord: function () { if (!this.form.sleepTime || !this.form.wakeTime) return UI.toast('请填写入睡和起床时间', 'error'); DB.create('sleep', Object.assign({}, this.form)); UI.toast('作息已记录，时长 ' + UI.minutes(this.preview)); this.form.note = ''; } },
    updated: function () { this.$nextTick(function () { chart('sleep-chart', 'line', { labels: this.recent.map(function (r) { return shortDate(r.date); }), datasets: [{ label: '睡眠时长', data: this.recent.map(function (r) { return Math.round(r.duration / 60 * 10) / 10; }), borderColor: palette().primary, backgroundColor: palette().primary, fill: true, tension: .25 }] }, { scales: { y: { beginAtZero: false, title: { display: true, text: '小时' } } } }); }.bind(this)); },
    template: `<section><div class="page-head"><div><div class="eyebrow">SLEEP / 作息</div><h1>作息管理</h1><p>昨晚睡得怎样，只是信息，不是判决。</p></div><button class="btn btn-primary" type="button" @click="openSleep()">＋ 记录作息</button></div><div class="grid-3"><stat-card label="近 14 天平均睡眠" :value="UI.minutes(average)" note="按最近记录计算"></stat-card><stat-card label="计划起床" :value="plan.wake" note="可以从一个容易达到的时间开始" tone="accent"></stat-card><stat-card label="计划入睡" :value="plan.sleep" note="睡前给自己留一点缓冲" tone="accent"></stat-card></div>
      <div class="grid-2 section-gap"><section class="card"><div class="card-head"><h2>每日作息计划</h2><span class="tag tag-info">可随时调整</span></div><div class="form-grid"><label class="field"><span>起床时间</span><input type="time" v-model="plan.wake"></label><label class="field"><span>睡觉时间</span><input type="time" v-model="plan.sleep"></label></div><button class="btn btn-primary" style="margin-top:16px" type="button" @click="savePlan">保存计划</button><div class="divider"></div><h3>快速记录</h3><div class="form-grid" style="margin-top:12px"><label class="field"><span>日期</span><input type="date" v-model="form.date"></label><label class="field"><span>入睡</span><input type="time" v-model="form.sleepTime"></label><label class="field"><span>起床</span><input type="time" v-model="form.wakeTime"></label><label class="field"><span>自动时长</span><input :value="UI.minutes(preview)" disabled></label><label class="field full"><span>备注</span><input v-model="form.note" placeholder="例如：昨晚有点晚，今天先按计划来"></label></div><button class="btn btn-accent" style="margin-top:14px" type="button" @click="saveRecord">保存今晚的记录</button></section><section class="card"><div class="card-head"><h2>睡眠时长可视化</h2><span class="small muted">最近 14 天</span></div><div class="chart-box tall"><canvas id="sleep-chart"></canvas></div></section></div>
      <section class="card section-gap"><div class="card-head"><h2>每日时间表</h2><span class="tag tag-info">周一至周六 · 北京时间</span></div>
        <div class="timetable-head"><div class="small muted">每个节点到点会推送到飞书。现在：<b class="mono">{{ nowHM }}</b><span v-if="nowIndex > -1"> · 正在「{{ timetable[nowIndex].title }}」</span><span v-else> · 不在时间表内，自由安排</span></div>
        <label class="switch-line"><input type="checkbox" v-model="push" @change="savePush"> <span>到点推送提醒</span></label></div>
        <div class="table-wrap"><table class="data-table timetable-table"><thead><tr><th>时间</th><th>模块</th><th>任务与建议</th></tr></thead><tbody>
        <tr v-for="(node, index) in timetable" :key="node.time" :class="{ 'row-now': index === nowIndex, 'row-rest': node.kind === 'rest' }"><td class="mono">{{ node.time }}–{{ node.end }}</td><td><b>{{ node.title }}</b><span class="tag tag-info" v-if="index === nowIndex">当前</span></td><td class="small">{{ node.desc }}</td></tr>
        </tbody></table></div></section><section class="card section-gap"><div class="card-head"><h2>作息记录</h2><span class="small muted">{{ history.length }} 条</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>日期</th><th>入睡</th><th>起床</th><th>时长</th><th>备注</th><th>操作</th></tr></thead><tbody><tr v-for="record in history" :key="record.id"><td class="mono">{{ record.date }}</td><td>{{ record.sleepTime }}</td><td>{{ record.wakeTime }}</td><td>{{ UI.minutes(record.duration) }}</td><td class="small muted">{{ record.note || '—' }}</td><td><div class="inline-actions"><button class="btn btn-ghost btn-sm" type="button" @click="openSleep(record)">编辑</button><button class="btn btn-ghost btn-sm" type="button" @click="deleteSleep(record)">删除</button></div></td></tr></tbody></table></div><empty-state v-if="!history.length" title="还没有作息记录" text="从今晚开始，记录一次就好。"></empty-state></section></section>`
  };
  app.component('sleep-view', SleepView);

  const HealthView = {
    data: function () { return { selectedPart: '肩颈', weightForm: { date: DB.today(), weight: '' }, waterDate: DB.today(), walk: { date: DB.today(), duration: 20, note: '' } }; },
    computed: {
      month: function () { return DB.today().slice(0, 7); },
      monthDays: function () { const d = new Date(); const y = d.getFullYear(), m = d.getMonth(); const blanks = new Date(y, m, 1).getDay(); return Array.from({ length: blanks }, function () { return null; }).concat(Array.from({ length: new Date(y, m + 1, 0).getDate() }, function (_, i) { return y + '-' + String(m + 1).padStart(2, '0') + '-' + String(i + 1).padStart(2, '0'); })); },
      monthExercises: function () { return store.exercises.filter(function (e) { return e.done && String(e.date).startsWith(this.month); }.bind(this)); },
      exerciseCount: function () { return this.monthExercises.length; },
      exerciseMinutes: function () { return this.monthExercises.reduce(function (sum, e) { return sum + Number(e.duration || 0); }, 0); },
      weightRows: function () { return store.weights.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); }); },
      todayWater: function () { return store.water.filter(function (w) { return w.date === this.waterDate; }.bind(this)).reduce(function (sum, w) { return sum + Number(w.count); }, 0); },
      training: function () { return C.TRAINING.filter(function (t) { return t.part === this.selectedPart; }.bind(this)); },
      hasExercise: function () { return function (date) { return store.exercises.some(function (e) { return e.done && e.date === date; }); }; }
    },
    methods: {
      saveWeight: function () { if (!this.weightForm.weight) return UI.toast('请输入体重', 'error'); DB.create('healthWeight', Object.assign({}, this.weightForm)); this.weightForm.weight = ''; UI.toast('体重已记录'); },
      changeWater: function (delta) { const target = Math.max(0, this.todayWater + delta); const rows = store.water.filter(function (w) { return w.date === this.waterDate; }.bind(this)); if (rows.length) DB.update('healthWater', rows[0].id, { count: target }); else if (target > 0) DB.create('healthWater', { date: this.waterDate, count: target }); },
      checkTraining: function (item) { DB.create('healthExercise', { date: DB.today(), type: item.part === '其他' ? '走步' : item.part, bodyPart: item.part, duration: item.duration, note: item.title, done: true }); UI.toast('已完成「' + item.title + '」'); },
      openWalk: function () { UI.modal({ title: '其他运动打卡', content: '<div class="form-grid">' + F('日期', 'date', this.walk.date, { type: 'date' }) + F('时长（分钟）', 'duration', this.walk.duration, { type: 'number', min: 1 }) + F('备注', 'note', this.walk.note, { type: 'textarea', rows: 2 }) + '</div>', onSubmit: function (data) { DB.create('healthExercise', Object.assign({}, data, { type: '走步', bodyPart: '其他', done: true })); UI.toast('运动已打卡'); } }); },
      deleteWeight: async function (record) { if (await UI.confirm('删除 ' + record.date + ' 的体重记录？', { title: '删除记录', submitText: '删除', danger: true })) DB.remove('healthWeight', record.id); }
    },
    updated: function () { this.$nextTick(function () { chart('weight-chart', 'line', { labels: this.weightRows.map(function (r) { return shortDate(r.date); }), datasets: [{ label: '体重', data: this.weightRows.map(function (r) { return r.weight; }), borderColor: palette().primary, backgroundColor: palette().primary, tension: .2, fill: true }] }); }.bind(this)); },
    template: `<section><div class="page-head"><div><div class="eyebrow">HEALTH / 身体记录</div><h1>健康管理</h1><p>今天照顾好身体，明天才有力气继续走。</p></div><button class="btn btn-primary" type="button" @click="openWeight()">＋ 记录体重</button></div><div class="grid-3"><stat-card label="本月运动次数" :value="exerciseCount" note="每一次打卡都算数" tone="accent"></stat-card><stat-card label="本月运动时长" :value="exerciseMinutes + ' 分钟'" note="不追求过量，保持节奏"></stat-card><stat-card label="今日喝水" :value="todayWater + ' 杯'" note="少量多次，按需即可" tone="accent"></stat-card></div>
      <div class="health-layout section-gap"><div class="stack"><section class="card"><div class="card-head"><h2>体重趋势</h2><span class="small muted">全部记录</span></div><div class="chart-box"><canvas id="weight-chart"></canvas></div><div class="table-wrap section-gap"><table class="data-table"><thead><tr><th>日期</th><th>体重</th><th>操作</th></tr></thead><tbody><tr v-for="record in weightRows.slice().reverse()" :key="record.id"><td>{{ record.date }}</td><td class="mono">{{ record.weight }} kg</td><td><button class="btn btn-ghost btn-sm" type="button" @click="deleteWeight(record)">删除</button></td></tr></tbody></table></div></section><section class="card"><div class="card-head"><div><h2>本周运动日历</h2><p class="small muted">本月已运动 {{ exerciseCount }} 次</p></div><button class="btn btn-ghost btn-sm" type="button" @click="openWalk()">＋ 其他运动</button></div><div class="calendar"><div v-for="(date, index) in monthDays" :key="index" class="calendar-day" :class="{today: date === DB.today(), 'has-record': date && hasExercise(date)}"><template v-if="date"><b>{{ date.slice(-2) }}</b><span v-if="hasExercise(date)">✓</span></template></div></div></section></div>
      <aside class="stack"><section class="card"><div class="card-head"><h2>喝水打卡</h2><input type="date" v-model="waterDate" class="input" style="width:145px"></div><div class="water-cups"><span v-for="n in Math.max(8, todayWater)" :key="n" class="water-cup" :class="{filled: n <= todayWater}">●</span></div><div class="row"><button class="btn btn-ghost" type="button" @click="changeWater(-1)">−</button><b class="mono" style="font-size:24px">{{ todayWater }} 杯</b><button class="btn btn-primary" type="button" @click="changeWater(1)">＋ 一杯</button></div></section><section class="card"><div class="eyebrow">TRAINING</div><h2 style="margin:6px 0 14px">按部位训练</h2><div class="tabs" style="margin-bottom:14px"><button v-for="part in ['肩颈','腰','腹','其他']" :key="part" type="button" :class="{active: selectedPart === part}" @click="selectedPart = part">{{ part }}</button></div><div class="training-list"><article class="training-item" v-for="item in training" :key="item.title"><div><strong>{{ item.title }}</strong><div class="small muted">{{ item.duration }} 分钟</div></div><div class="inline-actions"><a v-if="item.url" class="btn btn-ghost btn-sm" :href="item.url" target="_blank" rel="noopener">视频</a><button class="btn btn-primary btn-sm" type="button" @click="checkTraining(item)">打卡</button></div></article></div></section></aside></div></section>`
  };
  app.component('health-view', HealthView);

  const DashboardView = {
    computed: {
      taskStats: function () { const all = store.tasks.filter(function (t) { return t.status !== '已删除'; }); const done = all.filter(function (t) { return t.status === '已完成'; }); return { done: done.length, total: all.length, rate: all.length ? Math.round(done.length / all.length * 100) : 0 }; },
      taskDays: function () { return Array.from({ length: 7 }, function (_, index) { const date = DB.addDays(DB.today(), index - 6); return { date: date, label: shortDate(date), count: completedOn(date).length }; }); },
      financeTrend: function () { return Array.from({ length: 6 }, function (_, index) { const month = monthOffset(index - 5); const s = DB.financeSummary(month); return { label: month.slice(5), income: s.income, expense: s.expense }; }); },
      sleepRows: function () { const map = {}; store.sleeps.forEach(function (r) { map[r.date] = r; }); return Object.values(map).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); }).slice(-14); },
      sleepAverage: function () { return this.sleepRows.length ? Math.round(this.sleepRows.reduce(function (sum, r) { return sum + Number(r.duration || 0); }, 0) / this.sleepRows.length) : 0; },
      exerciseCount: function () { return store.exercises.filter(function (e) { return e.done && String(e.date).startsWith(DB.today().slice(0, 7)); }).length; },
      waterToday: function () { return store.water.filter(function (w) { return w.date === DB.today(); }).reduce(function (sum, w) { return sum + Number(w.count); }, 0); }
    },
    updated: function () { this.$nextTick(function () {
      chart('dashboard-task', 'bar', { labels: this.taskDays.map(function (d) { return d.label; }), datasets: [{ label: '完成数', data: this.taskDays.map(function (d) { return d.count; }), backgroundColor: palette().primary, borderRadius: 3 }] });
      chart('dashboard-finance', 'line', { labels: this.financeTrend.map(function (d) { return d.label; }), datasets: [{ label: '收入', data: this.financeTrend.map(function (d) { return d.income; }), borderColor: palette().primary, tension: .25 }, { label: '支出', data: this.financeTrend.map(function (d) { return d.expense; }), borderColor: palette().warning, tension: .25 }] }, { plugins: { legend: { display: true } } });
      chart('dashboard-sleep', 'line', { labels: this.sleepRows.map(function (r) { return shortDate(r.date); }), datasets: [{ label: '睡眠小时', data: this.sleepRows.map(function (r) { return Math.round(r.duration / 60 * 10) / 10; }), borderColor: palette().primary, backgroundColor: palette().primary, fill: true, tension: .2 }] });
      chart('dashboard-weight', 'line', { labels: store.weights.map(function (r) { return shortDate(r.date); }), datasets: [{ label: '体重', data: store.weights.map(function (r) { return r.weight; }), borderColor: palette().warning, backgroundColor: palette().warning, tension: .2 }] });
    }.bind(this)); },
    template: `<section><div class="page-head"><div><div class="eyebrow">DASHBOARD / 数据看板</div><h1>看见积累，不制造焦虑。</h1><p>所有指标只描述过去，不定义你。</p></div><a class="btn btn-ghost" href="#/home">回到今天 →</a></div><div class="grid-4"><stat-card label="任务完成率" :value="taskStats.rate + '%'" :note="'已完成 ' + taskStats.done + ' / ' + taskStats.total + ' 件'" tone="accent"></stat-card><stat-card label="本月运动" :value="exerciseCount + ' 次'" note="每一次都算数"></stat-card><stat-card label="今日喝水" :value="waterToday + ' 杯'" note="按身体需要调整" tone="accent"></stat-card><stat-card label="平均睡眠" :value="UI.minutes(sleepAverage)" note="近 14 天记录"></stat-card></div><div class="grid-2 section-gap"><section class="card"><div class="card-head"><h2>任务完成数</h2><span class="small muted">最近 7 天</span></div><div class="chart-box"><canvas id="dashboard-task"></canvas></div></section><section class="card"><div class="card-head"><h2>收支趋势</h2><span class="small muted">最近 6 个月</span></div><div class="chart-box"><canvas id="dashboard-finance"></canvas></div></section><section class="card"><div class="card-head"><h2>睡眠时长</h2><span class="small muted">最近 14 天</span></div><div class="chart-box"><canvas id="dashboard-sleep"></canvas></div></section><section class="card"><div class="card-head"><h2>体重趋势</h2><span class="small muted">全部记录</span></div><div class="chart-box"><canvas id="dashboard-weight"></canvas></div></section></div></section>`
  };
  app.component('dashboard-view', DashboardView);

  const KnowledgeView = {
    data: function () { return { search: '', category: '' }; },
    computed: { filtered: function () { return store.knowledge.filter(function (item) { return (!this.category || item.category === this.category) && (!this.search || (item.title + ' ' + (item.aiSummary || '') + ' ' + (item.tags || []).join(' ')).toLowerCase().includes(this.search.toLowerCase())); }.bind(this)).sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); }); } },
    methods: { sourceHref: function (path) { if (!path) return ''; if (/^https?:\/\//.test(path)) return path; if (/^file:\/\//.test(path)) return path; return path.startsWith('/') ? 'file://' + path : 'file:///' + path; } },
    template: `<section><div class="page-head"><div><div class="eyebrow">KNOWLEDGE / 知识索引</div><h1>知识库</h1><p>标题是入口，总结是线索，标签方便以后找回。</p></div><button class="btn btn-primary" type="button" @click="openKnowledge()">＋ 新增条目</button></div><div class="card"><div class="toolbar"><div class="search grow"><input class="input" v-model="search" placeholder="搜索标题、总结或标签"></div><select v-model="category"><option value="">全部分类</option><option v-for="c in ['学习','工作','财务','健康','上岸','未分类']" :key="c" :value="c">{{ c }}</option></select></div><article class="knowledge-item" v-for="item in filtered" :key="item.id"><div class="row-between"><div><a class="knowledge-title" :href="sourceHref(item.sourcePath)" target="_blank" rel="noopener">{{ item.title }}</a><div class="small muted" style="margin-top:4px">{{ item.sourcePath || '未填写来源路径' }}</div></div><div class="inline-actions"><button class="btn btn-ghost btn-sm" type="button" @click="openKnowledge(item)">编辑</button><button class="btn btn-ghost btn-sm" type="button" @click="deleteKnowledge(item)">删除</button></div></div><div class="tag-list"><span class="tag tag-info">{{ item.category }}</span><span class="tag" v-for="tag in item.tags" :key="tag">{{ tag }}</span></div><p class="muted">{{ item.aiSummary || '暂时没有总结，点击编辑补充。' }}</p></article><empty-state v-if="!filtered.length" title="没有找到知识条目" text="换个关键词，或新增一条索引。"></empty-state></div><div class="notice section-gap">AI 分析与自动分类在 v1 中预留字段与界面，逻辑后置。本地路径是否可直接打开取决于浏览器安全策略。</div></section>`
  };
  app.component('knowledge-view', KnowledgeView);



  const ReviewView = {
    computed: {
      reviews: function () { return store.journals.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }); }
    },
    methods: {
      lines: function (text) { return String(text || '').split(/\n+/).filter(Boolean); }
    },
    template: `<section>
      <div class="page-head"><div><div class="eyebrow">REVIEW / 复盘</div><h1>过去每一天的复盘</h1><p>每天一行字，攒起来就是轨迹。</p></div><span class="tag tag-info">共 {{ reviews.length }} 天</span></div>
      <div class="review-list">
        <article class="review-card" v-for="item in reviews" :key="item.id">
          <div class="review-date">{{ item.date }}</div>
          <div class="review-done" v-if="item.doneSummary">{{ item.doneSummary }}</div>
          <p class="review-note" v-if="item.reflection">{{ item.reflection }}</p>
        </article>
        <empty-state v-if="!reviews.length" title="还没有复盘记录" text="在个人 App 的「今天」里写一句，就会出现在这里。"></empty-state>
      </div>
    </section>`
  };
  app.component('review-view', ReviewView);


  const SettingsView = {
    data: function () { return { form: DB.clone(store.setting), syncMessage: '', installable: false }; },
    computed: { dataCount: function () { return DB.ENTITIES.reduce(function (sum, entity) { return sum + DB.list(entity).length; }, 0); } },
    methods: {
      save: function () { DB.saveSetting(this.form); UI.toast('设置已保存'); },
      exportData: function () { const blob = new Blob([DB.exportData()], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = '上岸系统备份-' + DB.today() + '.json'; a.click(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); UI.toast('备份文件已导出'); },
      importFile: async function (event) { const file = event.target.files[0]; if (!file) return; try { const text = await file.text(); if (!await UI.confirm('导入备份会覆盖当前本地数据，建议先导出备份。继续吗？', { title: '导入备份', submitText: '确认导入', danger: true })) return; DB.importData(text); refresh(); this.form = DB.clone(store.setting); UI.toast('备份已导入'); } catch (error) { UI.toast(error.message || '导入失败', 'error'); } finally { event.target.value = ''; } },
      testNotify: async function () { this.save(); try { await Notify.sendText('【上岸系统】测试消息：提醒通道已连接。做一件，就很棒。', { force: true }); UI.toast('测试消息已发送'); } catch (error) { UI.toast(error.message, 'error'); } },
      syncPush: async function () { this.save(); try { const result = await Sync.push(); this.syncMessage = result.message || '同步完成'; UI.toast(this.syncMessage); } catch (error) { this.syncMessage = error.message; UI.toast(error.message, 'error'); } },
      syncPull: async function () { this.save(); try { const result = await Sync.pull(); this.syncMessage = result.message || '同步完成'; refresh(); this.form = DB.clone(store.setting); UI.toast(this.syncMessage); } catch (error) { this.syncMessage = error.message; UI.toast(error.message, 'error'); } },
      install: async function () { const ok = await PWA.promptInstall(); if (!ok) UI.toast('请使用浏览器菜单中的「添加到主屏幕」'); }
    },
    template: `<section><div class="page-head"><div><div class="eyebrow">SETTINGS / 设置</div><h1>设置</h1><p>提醒、主题、备份都在这里。Webhook 只保存在你的浏览器。</p></div><button class="btn btn-primary" type="button" @click="save">保存设置</button></div><div class="grid-2"><div class="stack"><section class="card"><div class="card-head"><h2>飞书提醒</h2><span class="tag tag-info">Webhook</span></div><label class="field"><span>机器人 Webhook</span><input type="password" v-model="form.feishuWebhook" placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/…" autocomplete="off"></label><div class="setting-row"><div><strong>任务提醒</strong><p>每日待办与本周回顾</p></div><label class="switch"><input type="checkbox" v-model="form.push.task"><span></span></label></div><div class="setting-row"><div><strong>财务提醒</strong><p>财务板块消息</p></div><label class="switch"><input type="checkbox" v-model="form.push.finance"><span></span></label></div><div class="setting-row"><div><strong>作息提醒</strong><p>作息板块消息</p></div><label class="switch"><input type="checkbox" v-model="form.push.sleep"><span></span></label></div><div class="setting-row"><div><strong>健康提醒</strong><p>健康板块消息</p></div><label class="switch"><input type="checkbox" v-model="form.push.health"><span></span></label></div><div class="form-grid section-gap"><label class="field"><span>每日推送</span><input type="time" v-model="form.pushTimes.daily"></label><label class="field"><span>每周推送</span><input type="time" v-model="form.pushTimes.weekly"></label></div><button class="btn btn-accent section-gap" type="button" @click="testNotify">发送测试消息</button></section><section class="card"><h2>作息计划</h2><div class="form-grid section-gap"><label class="field"><span>起床</span><input type="time" v-model="form.sleepPlan.wake"></label><label class="field"><span>入睡</span><input type="time" v-model="form.sleepPlan.sleep"></label></div></section><section class="card"><h2>主题</h2><label class="field section-gap"><span>视觉主题</span><select v-model="form.theme"><option value="ink">克莱因蓝 · 默认</option><option value="lemon">柠檬黄</option><option value="orange">安全橙</option></select></label></section></div><div class="stack"><section class="card"><div class="eyebrow">BACKUP</div><h2 style="margin:6px 0 4px">数据备份</h2><p class="muted small">当前共 {{ dataCount }} 条业务记录。导出 JSON 可完整迁移。</p><div class="row section-gap"><button class="btn btn-primary" type="button" @click="exportData">导出 JSON</button><label class="btn btn-ghost import-label">导入 JSON<input class="sr-only" type="file" accept="application/json,.json" @change="importFile"></label></div></section><section class="card"><div class="eyebrow">CLOUD SYNC</div><h2 style="margin:6px 0 4px">云同步</h2><p class="muted small">Supabase：手机和电脑共用一份数据。上传=本机覆盖云端，下载=云端覆盖本机。</p><label class="field section-gap"><span>Supabase 地址</span><input v-model="form.cloudUrl" placeholder="https://xxxx.supabase.co" autocomplete="off"></label><label class="field"><span>Publishable Key</span><input type="password" v-model="form.cloudKey" placeholder="sb_publishable_…" autocomplete="off"></label><div class="setting-row"><div><strong>自动同步</strong><p>打开时下载、改动后 3 秒自动上传</p></div><label class="switch"><input type="checkbox" v-model="form.autoSync"><span></span></label></div><div class="row section-gap"><button class="btn btn-primary" type="button" @click="syncPush">上传到云端</button><button class="btn btn-ghost" type="button" @click="syncPull">从云端下载</button></div><p v-if="syncMessage" class="small muted">{{ syncMessage }}</p></section><section class="card"><div class="eyebrow">PWA</div><h2 style="margin:6px 0 4px">添加到主屏幕</h2><p class="muted small">安装后可离线打开，数据仍保存在本机浏览器。</p><button class="btn btn-primary section-gap" type="button" @click="install">安装上岸系统</button></section><section class="card"><h2>本地优先</h2><p class="muted small" style="margin-top:8px">三个入口使用同一域名下的同一份 localStorage 数据。更换浏览器、清理站点数据或使用无痕模式前，请先导出备份。</p></section></div></div></section>`
  };
  app.component('settings-view', SettingsView);

  app.mount('#app');
  window.__SHANGAN__ = { store: store, refresh: refresh, chart: chart };
})();