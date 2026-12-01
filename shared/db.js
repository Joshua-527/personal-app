/* 唯一数据读写入口。所有实体、设置、订阅、导入导出均经此处。 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'shangan.system.v1';
  const ENTITIES = ['task', 'goal', 'txn', 'debt', 'sleep', 'healthWeight', 'healthExercise', 'healthWater', 'journal', 'knowledge', 'notification'];
  const listeners = new Set();
  let memoryFallback = null;

  function clone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function pad(n) { return String(n).padStart(2, '0'); }

  function dateString(date) {
    const d = date || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function today() { return dateString(new Date()); }

  function monthString(date) { return today().slice(0, 7); }

  function addDays(dateStringValue, amount) {
    const d = new Date((dateStringValue || today()) + 'T12:00:00');
    d.setDate(d.getDate() + amount);
    return dateString(d);
  }

  function weekStart(dateStringValue) {
    const d = new Date((dateStringValue || today()) + 'T12:00:00');
    const day = d.getDay() || 7;
    d.setDate(d.getDate() - day + 1);
    return dateString(d);
  }

  function defaultState() {
    const state = { version: 1, entities: {}, setting: clone(global.APP_CONFIG.DEFAULT_SETTING) };
    ENTITIES.forEach(function (name) { state.entities[name] = []; });
    return state;
  }

  function normalize(raw) {
    const base = defaultState();
    if (!raw || typeof raw !== 'object') return base;
    base.version = 1;
    base.entities = Object.assign(base.entities, raw.entities || {});
    ENTITIES.forEach(function (name) {
      if (!Array.isArray(base.entities[name])) base.entities[name] = [];
    });
    base.setting = Object.assign({}, base.setting, raw.setting || {});
    base.setting.push = Object.assign({}, global.APP_CONFIG.DEFAULT_SETTING.push, base.setting.push || {});
    base.setting.pushTimes = Object.assign({}, global.APP_CONFIG.DEFAULT_SETTING.pushTimes, base.setting.pushTimes || {});
    base.setting.sleepPlan = Object.assign({}, global.APP_CONFIG.DEFAULT_SETTING.sleepPlan, base.setting.sleepPlan || {});
    return base;
  }

  function read() {
    if (memoryFallback) return clone(memoryFallback);
    try {
      return normalize(JSON.parse(global.localStorage.getItem(STORAGE_KEY)));
    } catch (error) {
      if (!memoryFallback) memoryFallback = defaultState();
      return clone(memoryFallback);
    }
  }

  function persist(state) {
    memoryFallback = clone(state);
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.warn('[DB] localStorage 写入失败，已暂存内存', error);
    }
  }

  function emit(entity, action, item) {
    const detail = { entity: entity, action: action, item: clone(item), at: new Date().toISOString() };
    listeners.forEach(function (fn) { try { fn(detail); } catch (error) { console.error(error); } });
    global.dispatchEvent(new CustomEvent('shangan:change', { detail: detail }));
  }

  function defaultsFor(entity, data) {
    const now = new Date().toISOString();
    const defaults = {};
    if (entity === 'task') Object.assign(defaults, { title: '', note: '', goalId: '', dueDate: today(), status: '待完成', priority: '中', category: '其他', parentId: null, repeat: null, createdAt: now, completedAt: null });
    if (entity === 'goal') Object.assign(defaults, { title: '', type: '大目标', parentId: null, domain: '个人·重建', description: '', startDate: today(), endDate: '', kpi: '', status: '进行中', progress: 0 });
    if (entity === 'txn') Object.assign(defaults, { type: '支出', amount: 0, category: '其他', date: today(), note: '', account: '默认账户' });
    if (entity === 'debt') Object.assign(defaults, { name: '', principal: 0, rate: 0, monthlyPayment: 0, startDate: today(), status: '未还', note: '' });
    if (entity === 'sleep') Object.assign(defaults, { date: today(), sleepTime: '23:00', wakeTime: '07:30', note: '' });
    if (entity === 'healthWeight') Object.assign(defaults, { date: today(), weight: 0 });
    if (entity === 'healthExercise') Object.assign(defaults, { date: today(), type: '走步', bodyPart: '', duration: 0, note: '', done: true });
    if (entity === 'healthWater') Object.assign(defaults, { date: today(), count: 1 });
    if (entity === 'journal') Object.assign(defaults, { date: today(), doneSummary: '', reflection: '', content: '' });
    if (entity === 'knowledge') Object.assign(defaults, { title: '', sourcePath: '', aiSummary: '', category: '未分类', tags: [], createdAt: now });
    if (entity === 'notification') Object.assign(defaults, { time: now, type: '任务', content: '', channel: '飞书', status: '已发' });
    return Object.assign(defaults, data || {}, { id: uid(entity) });
  }

  function validate(entity, item) {
    if (!item || typeof item !== 'object') throw new Error('数据格式不正确');
    if (entity === 'task' && !String(item.title || '').trim()) throw new Error('任务标题不能为空');
    if (entity === 'goal' && !String(item.title || '').trim()) throw new Error('目标名称不能为空');
    if (entity === 'txn') {
      if (!['收入', '支出'].includes(item.type)) throw new Error('流水类型不正确');
      if (!Number.isFinite(Number(item.amount)) || Number(item.amount) < 0) throw new Error('金额必须是非负数字');
    }
    if (entity === 'knowledge' && !String(item.title || '').trim()) throw new Error('知识条目标题不能为空');
    return item;
  }

  function finalize(entity, item) {
    if (entity === 'task' && item.status === '已完成' && !item.completedAt) item.completedAt = new Date().toISOString();
    if (entity === 'task' && item.status !== '已完成') item.completedAt = null;
    if (entity === 'txn') item.amount = Math.round(Number(item.amount) * 100) / 100;
    if (entity === 'debt') {
      item.principal = Math.round(Number(item.principal || 0) * 100) / 100;
      item.monthlyPayment = Math.round(Number(item.monthlyPayment || 0) * 100) / 100;
      item.rate = Number(item.rate || 0);
    }
    if (entity === 'goal') item.progress = Math.max(0, Math.min(100, Number(item.progress) || 0));
    if (entity === 'sleep') item.duration = sleepDuration(item.sleepTime, item.wakeTime);
    if (entity === 'healthWater') item.count = Math.max(0, Math.round(Number(item.count) || 0));
    return item;
  }

  function sleepDuration(sleepTime, wakeTime) {
    if (!sleepTime || !wakeTime) return 0;
    const toMinutes = function (time) { const parts = String(time).split(':').map(Number); return (parts[0] || 0) * 60 + (parts[1] || 0); };
    const start = toMinutes(sleepTime), end = toMinutes(wakeTime);
    return end >= start ? end - start : end + 1440 - start;
  }

  const DB = {
    STORAGE_KEY: STORAGE_KEY,
    ENTITIES: ENTITIES,
    uid: uid,
    today: today,
    dateString: dateString,
    monthString: monthString,
    addDays: addDays,
    weekStart: weekStart,
    sleepDuration: sleepDuration,
    clone: clone,
    list: function (entity, predicate) {
      const items = read().entities[entity] || [];
      return clone(predicate ? items.filter(predicate) : items);
    },
    get: function (entity, id) { return clone((read().entities[entity] || []).find(function (item) { return item.id === id; }) || null); },
    getSetting: function () { return read().setting; },
    saveSetting: function (patch) {
      const state = read();
      state.setting = normalize({ setting: Object.assign({}, state.setting, patch || {}) }).setting;
      persist(state); emit('setting', 'update', state.setting); return clone(state.setting);
    },
    create: function (entity, data) {
      const item = finalize(entity, validate(entity, defaultsFor(entity, data)));
      const state = read();
      state.entities[entity].push(item);
      persist(state); emit(entity, 'create', item); return clone(item);
    },
    update: function (entity, id, patch) {
      const state = read();
      const index = (state.entities[entity] || []).findIndex(function (item) { return item.id === id; });
      if (index < 0) throw new Error('记录不存在或已被删除');
      const item = finalize(entity, validate(entity, Object.assign({}, state.entities[entity][index], patch || {}, { id: id })));
      state.entities[entity][index] = item;
      persist(state); emit(entity, 'update', item); return clone(item);
    },
    remove: function (entity, id) {
      const state = read();
      if (entity === 'goal') {
        const ids = new Set([id]);
        let changed = true;
        while (changed) {
          changed = false;
          state.entities.goal.forEach(function (goal) { if (ids.has(goal.parentId) && !ids.has(goal.id)) { ids.add(goal.id); changed = true; } });
        }
        const taskIds = new Set();
        state.entities.task.forEach(function (task) { if (ids.has(task.goalId)) taskIds.add(task.id); });
        changed = true;
        while (changed) {
          changed = false;
          state.entities.task.forEach(function (task) { if (taskIds.has(task.parentId) && !taskIds.has(task.id)) { taskIds.add(task.id); changed = true; } });
        }
        state.entities.goal = state.entities.goal.filter(function (goal) { return !ids.has(goal.id); });
        state.entities.task.forEach(function (task) { if (taskIds.has(task.id)) { task.status = '已删除'; task.completedAt = null; } });
        persist(state); emit(entity, 'remove', { id: id }); return;
      }
      if (entity === 'task') {
        const item = (state.entities.task || []).find(function (task) { return task.id === id; });
        if (!item) return;
        item.status = '已删除'; item.completedAt = null;
        persist(state); emit(entity, 'remove', item); return;
      }
      state.entities[entity] = (state.entities[entity] || []).filter(function (item) { return item.id !== id; });
      persist(state); emit(entity, 'remove', { id: id });
    },
    subscribe: function (fn) { listeners.add(fn); return function () { listeners.delete(fn); }; },
    exportData: function () { return JSON.stringify(read(), null, 2); },
    importData: function (text) {
      const parsed = JSON.parse(text);
      const state = normalize(parsed.entities ? parsed : { entities: parsed, setting: parsed.setting });
      if (!parsed || typeof parsed !== 'object' || !parsed.entities) throw new Error('备份文件格式不正确');
      persist(state); emit('all', 'import', state); return clone(state);
    },
    financeSummary: function (month) {
      const key = month || monthString();
      const rows = this.list('txn').filter(function (item) { return String(item.date).startsWith(key); });
      const income = rows.filter(function (item) { return item.type === '收入'; }).reduce(function (sum, item) { return sum + Number(item.amount); }, 0);
      const expense = rows.filter(function (item) { return item.type === '支出'; }).reduce(function (sum, item) { return sum + Number(item.amount); }, 0);
      return { income: income, expense: expense, balance: income - expense };
    }
  };

  global.addEventListener('storage', function (event) {
    if (event.key === STORAGE_KEY) emit('all', 'sync', null);
  });

  global.DB = DB;
})(window);
