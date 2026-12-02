/* 上岸系统 · 个人管理：Vue 3 + 原生，所有数据经 shared/db.js。 */
(function () {
  'use strict';
  const { createApp } = Vue;
  const DB = window.DB;
  const UI = window.UI;
  const C = window.APP_CONFIG;
  const PRIORITY_RANK = { '高': 0, '中': 1, '低': 2 };

  function rank(p) { return PRIORITY_RANK[p] == null ? 3 : PRIORITY_RANK[p]; }
  function dateShort(date) { return String(date || '').slice(5); }

  const app = createApp({
    data() {
      return {
        tab: 'today',
        today: DB.today(),
        tasks: [], goals: [], sleeps: [], weights: [], exercises: [], water: [], journals: [], debts: [],
        setting: DB.getSetting(),
        newTask: '',
        taskFilter: '待完成',
        sleepForm: { date: DB.today(), sleepTime: '23:00', wakeTime: '07:30' },
        weightInput: '',
        journalDraft: '',
        toastText: ''
      };
    },
    computed: {
      tabTitle() { return { today: '今天', tasks: '任务', record: '记录', me: '我的' }[this.tab] || '今天'; },
      activeTasks() { return this.tasks.filter(t => t.status !== '已完成' && t.status !== '已删除'); },
      todayList() {
        const today = this.today;
        return this.activeTasks
          .filter(t => !t.dueDate || t.dueDate <= today)
          .sort((a, b) => rank(a.priority) - rank(b.priority));
      },
      doneToday() {
        const today = this.today;
        return this.tasks.filter(t => t.status === '已完成' && t.completedAt && t.completedAt.slice(0, 10) === today);
      },
      filteredTasks() {
        const f = this.taskFilter;
        return this.tasks
          .filter(t => {
            if (f === '全部') return t.status !== '已删除';
            if (f === '已完成') return t.status === '已完成';
            return t.status === f;
          })
          .sort((a, b) => rank(a.priority) - rank(b.priority));
      },
      waterToday() { const today = this.today; return this.water.find(w => w.date === today) || null; },
      waterCount() { return this.waterToday ? Number(this.waterToday.count || 0) : 0; },
      latestWeight() { return this.weights.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || null; },
      sleepToday() { return this.sleeps.find(s => s.date === this.today) || null; },
      exerciseToday() { const today = this.today; return this.exercises.filter(e => e.date === today); },
      journalToday() { return this.journals.find(j => j.date === this.today) || null; },
      topGoals() { return this.goals.filter(g => !g.parentId || g.type === '大目标'); },
      debtTotal() { return this.debts.filter(d => d.status !== '已还清').reduce((s, d) => s + Number(d.principal || 0), 0); },
      todayLabel() { const d = new Date(this.today + 'T12:00:00'); const w = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()]; return this.today + ' 周' + w; }
    },
    mounted() {
      this.refresh();
      DB.subscribe(() => this.refresh());
      if (window.Sync) Sync.autoStart().then(() => this.refresh());
    },
    methods: {
      refresh() {
        this.tasks = DB.list('task');
        this.goals = DB.list('goal');
        this.sleeps = DB.list('sleep');
        this.weights = DB.list('healthWeight');
        this.exercises = DB.list('healthExercise');
        this.water = DB.list('healthWater');
        this.journals = DB.list('journal');
        this.debts = DB.list('debt');
        this.setting = DB.getSetting();
        document.documentElement.dataset.theme = this.setting.theme || 'ink';
      },
      toast(text) { UI.toast(text); },
      addTask() {
        const title = this.newTask.trim();
        if (!title) return this.toast('先写点要做什么');
        DB.create('task', { title: title, dueDate: this.today, priority: '中', category: '生活' });
        this.newTask = '';
        this.refresh();
        this.toast('加上了 ✅');
      },
      advance(task) {
        const next = { '待完成': '进行中', '进行中': '已完成', '已完成': '待完成' }[task.status] || '待完成';
        if (next === '已完成') DB.update('task', task.id, { status: '已完成', completedAt: new Date().toISOString() });
        else DB.update('task', task.id, { status: next, completedAt: null });
        this.refresh();
      },
      removeTask(task) { DB.remove('task', task.id); this.refresh(); },
      saveJournal() {
        const text = this.journalDraft.trim();
        if (!text) return this.toast('写一句就好');
        if (this.journalToday) DB.update('journal', this.journalToday.id, { content: text });
        else DB.create('journal', { date: this.today, content: text });
        this.journalDraft = '';
        this.refresh();
        this.toast('记下了 ✍️');
      },
      saveSleep() {
        const f = this.sleepForm;
        if (!f.sleepTime || !f.wakeTime) return this.toast('填一下睡和起的时间');
        const exist = this.sleeps.find(s => s.date === f.date);
        if (exist) DB.update('sleep', exist.id, { sleepTime: f.sleepTime, wakeTime: f.wakeTime });
        else DB.create('sleep', { date: f.date, sleepTime: f.sleepTime, wakeTime: f.wakeTime });
        this.refresh();
        this.toast('睡眠已记录');
      },
      addWater(delta) {
        const exist = this.waterToday;
        if (exist) {
          const next = Math.max(0, Number(exist.count || 0) + delta);
          DB.update('healthWater', exist.id, { count: next });
        } else if (delta > 0) {
          DB.create('healthWater', { date: this.today, count: delta });
        }
        this.refresh();
      },
      saveWeight() {
        const value = Number(this.weightInput);
        if (!value) return this.toast('填一个体重');
        const exist = this.weights.find(w => w.date === this.today);
        if (exist) DB.update('healthWeight', exist.id, { weight: value });
        else DB.create('healthWeight', { date: this.today, weight: value });
        this.weightInput = '';
        this.refresh();
        this.toast('体重已记录');
      },
      addExercise(type) {
        DB.create('healthExercise', { date: this.today, type: type, done: true });
        this.refresh();
        this.toast(type + ' 打卡成功');
      },
      openTraining(item) {
        if (item.url) window.open(item.url, '_blank');
        DB.create('healthExercise', { date: this.today, type: item.part, done: true });
        this.refresh();
        this.toast('训练完成，已打卡');
      },
      openSettings() {
        const self = this;
        UI.modal({
          title: '设置',
          content: UI.field('飞书机器人 Webhook', 'webhook', this.setting.feishuWebhook, { type: 'text', placeholder: 'https://open.feishu.cn/open-apis/bot/v2/hook/...' }) +
                   UI.field('主题', 'theme', this.setting.theme, { type: 'select', options: [{ value: 'ink', label: '墨白' }] }),
          submitText: '保存',
          onSubmit: function (data) {
            DB.saveSetting({ feishuWebhook: String(data.webhook || '').trim(), theme: data.theme });
            self.refresh();
            self.toast('设置已保存');
          }
        });
      },
      exportData() {
        const blob = new Blob([DB.exportData()], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'shangan-backup-' + this.today + '.json';
        a.click();
        URL.revokeObjectURL(a.href);
        this.toast('备份已导出');
      },
      installPwa() {
        if (window.PWA && window.PWA.promptInstall) {
          window.PWA.promptInstall().then(ok => this.toast(ok ? '请按提示安装' : '请用浏览器菜单「添加到主屏幕」'));
        } else this.toast('请用浏览器菜单「添加到主屏幕」');
      }
    },
    template: `
<div class="mobile-app">
  <header class="mobile-header">
    <div>
      <h1>{{ tabTitle }}</h1>
    </div>
    <div class="personal-header-meta">
      <small>{{ todayLabel }}</small>
      <b>{{ doneToday.length }}/{{ todayList.length + doneToday.length }}</b>
    </div>
  </header>

  <main class="mobile-content">
    <!-- 今天 -->
    <section v-if="tab === 'today'">
      <div class="mobile-hero">
        <p class="label">今日待办</p>
        <strong>{{ todayList.length === 0 ? '清空啦' : todayList.length + ' 件' }}</strong>
        <small>做一件就很棒，不用全做完。</small>
      </div>

      <div class="stack" style="margin-top:16px">
        <div v-if="todayList.length === 0" class="empty">
          <p>今天没有待办。想给自己加一件事吗？</p>
        </div>
        <button v-for="task in todayList" :key="task.id" type="button" class="task-row" @click="advance(task)">
          <span :class="['priority-dot', 'priority-' + task.priority]"></span>
          <span class="task-title">{{ task.title }}</span>
          <span class="tag tag-muted">{{ task.status }}</span>
        </button>
      </div>

      <div class="row" style="margin-top:16px">
        <input class="grow" v-model="newTask" placeholder="加一件今天想做的事…" @keyup.enter="addTask">
        <button class="btn btn-primary" type="button" @click="addTask">加上</button>
      </div>

      <div class="card" style="margin-top:18px">
        <div class="card-head"><h2 class="card-title">今天一句话</h2></div>
        <textarea v-model="journalDraft" rows="3" placeholder="完成了什么，或者想明白了什么…"></textarea>
        <div class="row-between" style="margin-top:10px">
          <span class="small muted" v-if="journalToday">已记：{{ journalToday.content }}</span>
          <span v-else class="small muted">给今天留一行字</span>
          <button class="btn btn-primary btn-sm" type="button" @click="saveJournal">记下</button>
        </div>
      </div>
    </section>

    <!-- 任务 -->
    <section v-if="tab === 'tasks'">
      <div class="segmented">
        <button v-for="f in ['待完成', '进行中', '已完成', '全部']" :key="f" type="button"
          :class="{ active: taskFilter === f }" @click="taskFilter = f">{{ f }}</button>
      </div>
      <div class="stack" style="margin-top:14px">
        <div v-if="filteredTasks.length === 0" class="empty"><p>这里暂时是空的。</p></div>
        <div v-for="task in filteredTasks" :key="task.id" class="task-row">
          <button type="button" class="task-check" :class="{ done: task.status === '已完成' }" @click="advance(task)"></button>
          <div class="grow">
            <p class="task-title">{{ task.title }}</p>
            <p class="task-meta">
              <span :class="['priority-dot', 'priority-' + task.priority]"></span>
              {{ task.priority }} · {{ task.category }} · {{ dateShort(task.dueDate) }}
            </p>
          </div>
          <button type="button" class="icon-btn" @click="removeTask(task)" aria-label="删除">×</button>
        </div>
      </div>
    </section>

    <!-- 记录 -->
    <section v-if="tab === 'record'">
      <div class="record-block">
        <div class="record-date">{{ today }}</div>

        <div class="card">
          <div class="card-head"><h2 class="card-title">睡眠</h2><span v-if="sleepToday" class="tag tag-info">{{ UI.minutes(sleepToday.duration) }}</span></div>
          <div class="form-grid">
            <label class="field"><span>睡</span><input type="time" v-model="sleepForm.sleepTime"></label>
            <label class="field"><span>起</span><input type="time" v-model="sleepForm.wakeTime"></label>
          </div>
          <button class="btn btn-ghost btn-sm" type="button" @click="saveSleep">记录睡眠</button>
        </div>

        <div class="card">
          <div class="card-head"><h2 class="card-title">喝水</h2><span class="tag tag-info">{{ waterCount }}/8 杯</span></div>
          <div class="water-cups">
            <button v-for="n in 8" :key="n" type="button" class="water-cup" :class="{ filled: n <= waterCount }" :aria-label="'第 ' + n + ' 杯'" @click="addWater(n <= waterCount ? -1 : 1)"></button>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h2 class="card-title">体重</h2><span v-if="latestWeight" class="tag tag-success">{{ latestWeight.weight }} kg</span></div>
          <div class="row">
            <input class="grow" v-model="weightInput" type="number" step="0.1" placeholder="今天多少 kg">
            <button class="btn btn-ghost" type="button" @click="saveWeight">记录</button>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h2 class="card-title">运动</h2></div>
          <div class="row" style="flex-wrap:wrap">
            <button v-for="type in C.EXERCISE_TYPES" :key="type" type="button" class="btn btn-ghost btn-sm" @click="addExercise(type)">{{ type }}</button>
          </div>
          <p class="small muted" style="margin-top:8px">今天已打卡 {{ exerciseToday.length }} 次</p>
        </div>
      </div>
    </section>

    <!-- 我的 -->
    <section v-if="tab === 'me'">
      <div class="profile-hero">
        <p class="label">我的进度</p>
        <h2>上岸路上，慢慢来</h2>
        <p v-if="debtTotal > 0">待还债务合计 {{ UI.money(debtTotal) }}</p>
        <p v-else>没有登记的债务，轻装上阵。</p>
      </div>

      <div class="progress-card" style="margin-top:16px">
        <h2 class="section-title"><span>30 天目标</span></h2>
        <div v-if="topGoals.length === 0" class="empty"><p>还没有目标，先去网页后台建一个。</p></div>
        <div v-for="goal in topGoals" :key="goal.id" class="card">
          <div class="row-between"><b>{{ goal.title }}</b><span class="muted small">{{ goal.progress || 0 }}%</span></div>
          <div class="progress"><span :style="{ width: (goal.progress || 0) + '%' }"></span></div>
        </div>
      </div>

      <div class="stack" style="margin-top:16px">
        <button type="button" class="goal-link" @click="openSettings"><span>设置 · 飞书提醒 / 主题</span><span>›</span></button>
        <button type="button" class="goal-link" @click="exportData"><span>导出备份（JSON）</span><span>›</span></button>
        <button type="button" class="goal-link" @click="installPwa"><span>安装到手机主屏幕</span><span>›</span></button>
      </div>
      <p class="small muted" style="margin-top:16px;text-align:center">上岸系统 v1 · 数据保存在本机浏览器</p>
    </section>
  </main>

  <nav class="bottom-nav">
    <button v-for="t in [['today','⌂','今天'],['tasks','☑','任务'],['record','◷','记录'],['me','◎','我的']]" :key="t[0]" type="button"
      :class="{ active: tab === t[0] }" @click="tab = t[0]"><span aria-hidden="true">{{ t[1] }}</span>{{ t[2] }}</button>
  </nav>
</div>`
  });

  // UI 辅助在模板里可直接用
  app.config.globalProperties.UI = UI;
  app.config.globalProperties.C = C;
  app.config.globalProperties.dateShort = dateShort;

  try { if (window.SEED && !DB.list('goal').length) { window.SEED.maybeSeed(); } } catch (err) { console.warn('seed skipped', err); }

  app.mount('#app');
  if (window.PWA) window.PWA.register();
})();
