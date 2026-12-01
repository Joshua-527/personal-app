/* 云同步：Supabase（REST，无需后端）。
   设计取舍：单人单机小数据量 → 「上传=整份覆盖云端」「下载=整份覆盖本机」，
   不做字段级合并，避免删除记录被「复活」这类麻烦。
   接口保持 push / pull / pullMerge 三个，页面不感知实现。 */
(function (global) {
  'use strict';

  function config() {
    const setting = global.DB.getSetting();
    const url = String(setting.cloudUrl || '').trim().replace(/\/+$/, '');
    const key = String(setting.cloudKey || '').trim();
    return { url: url, key: key, ready: !!(url && key) };
  }

  function headers(key) {
    return {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json'
    };
  }

  async function request(path, options) {
    const cfg = config();
    if (!cfg.ready) throw new Error('还没填 Supabase 地址和 key（设置 → 云同步）');
    const response = await fetch(cfg.url + '/rest/v1' + path, Object.assign({ headers: headers(cfg.key) }, options || {}));
    if (!response.ok) {
      let detail = '';
      try { detail = JSON.stringify(await response.json()); } catch (error) { detail = await response.text().catch(function () { return ''; }); }
      throw new Error('Supabase 返回 ' + response.status + (detail ? '：' + detail.slice(0, 200) : ''));
    }
    return response;
  }

  function snapshotRows() {
    const state = JSON.parse(global.DB.exportData());
    const rows = [];
    global.DB.ENTITIES.forEach(function (entity) {
      (state.entities[entity] || []).forEach(function (item) {
        rows.push({ id: entity + ':' + item.id, entity: entity, data: item, updated_at: new Date().toISOString() });
      });
    });
    rows.push({ id: 'setting:__setting__', entity: 'setting', data: state.setting || {}, updated_at: new Date().toISOString() });
    return rows;
  }

  const SupabaseAdapter = {
    name: 'supabase',
    async push() {
      const cfg = config();
      if (!cfg.ready) return { ok: true, mode: 'local', message: '未配置 Supabase，仍是本地模式' };
      const rows = snapshotRows();
      // 先清空，再整份写入：保证「本机 = 云端」
      await request('/records?id=not.is.null', { method: 'DELETE', headers: Object.assign(headers(cfg.key), { Prefer: 'return=minimal' }) });
      for (let i = 0; i < rows.length; i += 200) {
        await request('/records', {
          method: 'POST',
          headers: Object.assign(headers(cfg.key), { Prefer: 'return=minimal' }),
          body: JSON.stringify(rows.slice(i, i + 200))
        });
      }
      return { ok: true, mode: 'cloud', message: '已上传 ' + rows.length + ' 条记录到云端' };
    },
    async pull() {
      const cfg = config();
      if (!cfg.ready) return { ok: true, mode: 'local', data: JSON.parse(global.DB.exportData()), message: '未配置 Supabase，仍是本地模式' };
      const response = await request('/records?select=id,entity,data&limit=10000', { headers: headers(cfg.key) });
      const rows = await response.json();
      if (!rows.length) return { ok: true, mode: 'cloud', rows: 0, message: '云端还没有数据，先在本机点「上传」' };
      const state = { entities: {}, setting: null };
      global.DB.ENTITIES.forEach(function (entity) { state.entities[entity] = []; });
      rows.forEach(function (row) {
        if (row.entity === 'setting') { state.setting = row.data || {}; return; }
        if (!state.entities[row.entity]) state.entities[row.entity] = [];
        state.entities[row.entity].push(row.data);
      });
      if (!state.setting) state.setting = global.DB.getSetting();
      global.DB.importData(JSON.stringify(state));
      return { ok: true, mode: 'cloud', rows: rows.length, message: '已从云端下载 ' + rows.length + ' 条记录' };
    },
    async pullMerge() { return SupabaseAdapter.pull(); }
  };

  const LocalAdapter = {
    name: 'localStorage',
    async push() { return { ok: true, mode: 'local', message: '未配置 Supabase，仍是本地模式' }; },
    async pull() { return { ok: true, mode: 'local', data: JSON.parse(global.DB.exportData()), message: '未配置 Supabase，仍是本地模式' }; },
    async pullMerge() { return { ok: true, mode: 'local', merged: false, message: '未配置 Supabase，仍是本地模式' }; }
  };

  let pushTimer = null;

  const Sync = {
    config: config,
    get adapter() { return config().ready ? SupabaseAdapter : LocalAdapter; },
    push: function () { return Sync.adapter.push(); },
    pull: function () { return Sync.adapter.pull(); },
    pullMerge: function () { return Sync.adapter.pullMerge(); },
    async exportBackup() { return global.DB.exportData(); },

    /* 页面加载时调用：配置了云同步就自动下载一次，并订阅本地改动自动上传（3 秒防抖）。 */
    async autoStart() {
      const cfg = config();
      if (!cfg.ready || !global.DB.getSetting().autoSync) return { ok: true, skipped: true };
      try { await Sync.pull(); } catch (error) { console.warn('[Sync] 自动下载失败', error); }
      global.DB.subscribe(function () {
        clearTimeout(pushTimer);
        pushTimer = setTimeout(function () {
          Sync.push().catch(function (error) { console.warn('[Sync] 自动上传失败', error); });
        }, 3000);
      });
      return { ok: true };
    }
  };

  global.Sync = Sync;
})(window);
