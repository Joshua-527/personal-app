/* 上岸系统 · 财务：Vue 3 + 原生，所有数据经 shared/db.js。 */
(function () {
  'use strict';
  const { createApp } = Vue;
  const DB = window.DB;
  const UI = window.UI;
  const C = window.APP_CONFIG;

  const app = createApp({
    data() {
      return {
        tab: 'record',
        today: DB.today(),
        month: DB.monthString(),
        txns: [], debts: [], setting: DB.getSetting(),
        form: { type: '支出', amount: '', category: '其他', date: DB.today(), note: '' },
        debtForm: { name: '', principal: '', monthlyPayment: '' },
        toastText: ''
      };
    },
    computed: {
      monthLabel() { return this.month; },
      monthRows() { const m = this.month; return this.txns.filter(t => String(t.date).startsWith(m)).sort((a, b) => String(b.date).localeCompare(String(a.date))); },
      monthIncome() { return this.monthRows.filter(t => t.type === '收入').reduce((s, t) => s + Number(t.amount || 0), 0); },
      monthExpense() { return this.monthRows.filter(t => t.type === '支出').reduce((s, t) => s + Number(t.amount || 0), 0); },
      monthBalance() { return this.monthIncome - this.monthExpense; },
      recentRows() { return this.txns.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 8); },
      categoryStats() {
        const map = {};
        this.monthRows.filter(t => t.type === '支出').forEach(t => { map[t.category] = (map[t.category] || 0) + Number(t.amount || 0); });
        const max = Math.max(1, ...Object.values(map));
        return Object.keys(map).map(k => ({ name: k, value: map[k], pct: Math.round(map[k] / max * 100) })).sort((a, b) => b.value - a.value);
      },
      openDebts() { return this.debts.filter(d => d.status !== '已还清'); },
      debtTotal() { return this.openDebts.reduce((s, d) => s + Number(d.principal || 0), 0); },
      debtPaid() { return this.debts.reduce((s, d) => s + Number(d.paid || 0), 0); },
      milestones() {
        const income = this.monthIncome;
        return C.MILESTONES.map(m => ({ label: m.label, target: m.target, pct: Math.min(100, Math.round(income / m.target * 100)), done: income >= m.target }));
      }
    },
    mounted() {
      this.refresh();
      DB.subscribe(() => this.refresh());
      if (window.Sync) Sync.autoStart().then(() => this.refresh());
    },
    methods: {
      refresh() { this.txns = DB.list('txn'); this.debts = DB.list('debt'); this.setting = DB.getSetting(); },
      toast(text) { UI.toast(text); },
      saveTxn() {
        const amount = Number(this.form.amount);
        if (!amount || amount <= 0) return this.toast('金额要大于 0');
        DB.create('txn', { type: this.form.type, amount: amount, category: this.form.category, date: this.form.date, note: this.form.note.trim() });
        this.form.amount = ''; this.form.note = '';
        this.refresh();
        this.toast('记好了');
      },
      removeTxn(txn) { DB.remove('txn', txn.id); this.refresh(); },
      saveDebt() {
        const principal = Number(this.debtForm.principal);
        if (!this.debtForm.name.trim()) return this.toast('给债务起个名字');
        if (!principal || principal <= 0) return this.toast('金额要大于 0');
        DB.create('debt', { name: this.debtForm.name.trim(), principal: principal, monthlyPayment: Number(this.debtForm.monthlyPayment) || 0 });
        this.debtForm = { name: '', principal: '', monthlyPayment: '' };
        this.refresh();
        this.toast('债务已登记');
      },
      markDebtPaid(debt) { DB.update('debt', debt.id, { status: debt.status === '已还清' ? '未还' : '已还清', paid: debt.status === '已还清' ? 0 : Number(debt.principal || 0) }); this.refresh(); }
    },
    template: `
<div class="mobile-app">
  <header class="mobile-header">
    <div>
      <p class="eyebrow">SHANGAN · 财务</p>
      <h1>{{ tab === 'record' ? '记账' : (tab === 'cashflow' ? '现金流' : '上岸') }}</h1>
    </div>
    <div class="personal-header-meta">
      <small>{{ monthLabel }}</small>
      <b>{{ UI.money(monthBalance) }}</b>
    </div>
  </header>

  <main class="mobile-content">
    <!-- 记账 -->
    <section v-if="tab === 'record'">
      <div class="cash-hero">
        <p class="eyebrow">本月结余</p>
        <strong>{{ UI.money(monthBalance) }}</strong>
        <small>收入 {{ UI.money(monthIncome) }} · 支出 {{ UI.money(monthExpense) }}</small>
      </div>

      <div class="card" style="margin-top:16px">
        <div class="segmented">
          <button type="button" :class="{ active: form.type === '支出' }" @click="form.type = '支出'">支出</button>
          <button type="button" :class="{ active: form.type === '收入' }" @click="form.type = '收入'">收入</button>
        </div>
        <div class="form-grid" style="margin-top:14px">
          <label class="field"><span>金额</span><input type="number" step="0.01" v-model="form.amount" placeholder="0.00"></label>
          <label class="field"><span>日期</span><input type="date" v-model="form.date"></label>
          <label class="field"><span>分类</span>
            <select v-model="form.category"><option v-for="c in C.TXN_CATEGORIES" :key="c" :value="c">{{ c }}</option></select>
          </label>
          <label class="field"><span>备注</span><input type="text" v-model="form.note" placeholder="可选"></label>
        </div>
        <button class="btn btn-primary" type="button" style="width:100%" @click="saveTxn">记一笔</button>
      </div>

      <h2 class="section-title" style="margin:18px 0 10px"><span>最近流水</span></h2>
      <div class="finance-list">
        <div v-if="recentRows.length === 0" class="empty"><p>还没有流水。</p></div>
        <div v-for="txn in recentRows" :key="txn.id" class="finance-row">
          <div class="grow">
            <p>{{ txn.note || txn.category }}</p>
            <p class="small muted">{{ txn.date }} · {{ txn.category }}</p>
          </div>
          <b :class="txn.type === '收入' ? 'amount-in' : 'amount-out'">{{ txn.type === '收入' ? '+' : '-' }}{{ UI.money(txn.amount) }}</b>
          <button class="icon-btn" type="button" @click="removeTxn(txn)" aria-label="删除">×</button>
        </div>
      </div>
    </section>

    <!-- 现金流 -->
    <section v-if="tab === 'cashflow'">
      <div class="cash-hero">
        <p class="eyebrow">{{ month }} 现金流</p>
        <strong>{{ UI.money(monthBalance) }}</strong>
        <small>收入 {{ UI.money(monthIncome) }} · 支出 {{ UI.money(monthExpense) }}</small>
      </div>
      <div class="row" style="margin-top:14px">
        <input type="month" v-model="month" class="grow">
      </div>
      <div class="card" style="margin-top:16px">
        <div class="card-head"><h2 class="card-title">支出分类</h2></div>
        <div v-if="categoryStats.length === 0" class="empty"><p>本月还没有支出记录。</p></div>
        <div v-for="row in categoryStats" :key="row.name" style="margin-bottom:12px">
          <div class="row-between"><span>{{ row.name }}</span><span class="mono">{{ UI.money(row.value) }}</span></div>
          <div class="progress"><span :style="{ width: row.pct + '%' }"></span></div>
        </div>
      </div>
      <div class="finance-list" style="margin-top:16px">
        <div v-for="txn in monthRows" :key="txn.id" class="finance-row">
          <div class="grow"><p>{{ txn.note || txn.category }}</p><p class="small muted">{{ txn.date }} · {{ txn.category }}</p></div>
          <b :class="txn.type === '收入' ? 'amount-in' : 'amount-out'">{{ txn.type === '收入' ? '+' : '-' }}{{ UI.money(txn.amount) }}</b>
        </div>
      </div>
    </section>

    <!-- 上岸 -->
    <section v-if="tab === 'debt'">
      <div class="cash-hero">
        <p class="eyebrow">待还债务</p>
        <strong>{{ UI.money(debtTotal) }}</strong>
        <small>{{ openDebts.length }} 笔未还清 · 已还 {{ UI.money(debtPaid) }}</small>
      </div>

      <div class="card" style="margin-top:16px">
        <div class="card-head"><h2 class="card-title">上岸里程碑</h2></div>
        <div v-for="m in milestones" :key="m.label" class="milestone-mobile">
          <div class="row-between"><span>{{ m.label }}</span><span class="small" :class="m.done ? 'tag tag-success' : 'muted'">{{ m.done ? '已达成' : m.pct + '%' }}</span></div>
          <div class="progress"><span :style="{ width: m.pct + '%' }"></span></div>
        </div>
      </div>

      <div class="card" style="margin-top:16px">
        <div class="card-head"><h2 class="card-title">债务清单</h2></div>
        <div v-if="debts.length === 0" class="empty"><p>还没有登记债务。</p></div>
        <div v-for="debt in debts" :key="debt.id" class="debt-card" style="margin-bottom:10px">
          <div class="row-between"><b>{{ debt.name }}</b><span :class="debt.status === '已还清' ? 'tag tag-success' : 'tag tag-warning'">{{ debt.status }}</span></div>
          <p class="small muted">本金 {{ UI.money(debt.principal) }} · 月供 {{ UI.money(debt.monthlyPayment) }}</p>
          <button class="btn btn-ghost btn-sm" type="button" @click="markDebtPaid(debt)">{{ debt.status === '已还清' ? '标记未还' : '标记已还清' }}</button>
        </div>
      </div>

      <div class="card" style="margin-top:16px">
        <div class="card-head"><h2 class="card-title">登记一笔</h2></div>
        <div class="form-grid">
          <label class="field"><span>名称</span><input type="text" v-model="debtForm.name" placeholder="例如：信用卡"></label>
          <label class="field"><span>本金</span><input type="number" step="0.01" v-model="debtForm.principal" placeholder="0"></label>
          <label class="field"><span>月供</span><input type="number" step="0.01" v-model="debtForm.monthlyPayment" placeholder="0"></label>
        </div>
        <button class="btn btn-primary" type="button" style="width:100%" @click="saveDebt">登记</button>
      </div>
    </section>
  </main>

  <nav class="bottom-nav">
    <button v-for="t in [['record','▤','记账'],['cashflow','◷','现金流'],['debt','◎','上岸']]" :key="t[0]" type="button"
      :class="{ active: tab === t[0] }" @click="tab = t[0]"><span aria-hidden="true">{{ t[1] }}</span>{{ t[2] }}</button>
  </nav>
</div>`
  });

  app.config.globalProperties.UI = UI;
  app.config.globalProperties.C = C;

  try { if (window.SEED && !DB.list('goal').length) { window.SEED.maybeSeed(); } } catch (err) { console.warn('seed skipped', err); }

  app.mount('#app');
  if (window.PWA) window.PWA.register();
})();
