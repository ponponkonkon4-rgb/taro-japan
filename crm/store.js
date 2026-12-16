/* 保存層（design.md §5）：ここだけが保存先を知っている。
   第1段＝端末内（localStorage）。第2段で外部DBに差し替えるときは、このファイルの中身だけを書き換える。 */
'use strict';
const Store = (() => {
  const KEY = 'tjcrm.v1';
  const APP = 'taro-japan-crm';
  let db = empty();

  function empty() {
    return { app: APP, version: 1, prospects: [], events: [], meta: { lastBackupAt: null, createdAt: new Date().toISOString() } };
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && Array.isArray(d.prospects)) db = Object.assign(empty(), d);
      }
    } catch (e) {
      console.error(e);
      db = empty();
      return { ok: false, error: '保存データを読めませんでした' };
    }
    return { ok: true };
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
      return true;
    } catch (e) {
      console.error(e);
      alert('保存できませんでした（端末の保存容量の不足など）。すぐに「データ」画面から書き出してください。');
      return false;
    }
  }
  function uid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  const normHandle = (h) => {
    const m = String(h || '').trim().match(/@?([A-Za-z0-9._]+)/);
    return m ? '@' + m[1].replace(/\.+$/, '').toLowerCase() : '';
  };

  const all = () => db.prospects;
  const get = (id) => db.prospects.find((p) => p.id === id) || null;
  const byHandle = (h) => {
    const k = normHandle(h);
    return k ? db.prospects.find((p) => p.instagram === k) || null : null;
  };
  function upsert(p) {
    p.updated_at = new Date().toISOString();
    const i = db.prospects.findIndex((x) => x.id === p.id);
    if (i >= 0) db.prospects[i] = p;
    else {
      p.created_at = p.created_at || p.updated_at;
      db.prospects.push(p);
    }
    save();
    return p;
  }
  /* 複数の店をまとめて更新（保存は1回だけ）。新しい店は足さない＝既にある店だけ */
  function upsertMany(list) {
    const now = new Date().toISOString();
    let n = 0;
    list.forEach((p) => {
      const i = db.prospects.findIndex((x) => x.id === p.id);
      if (i < 0) return;
      p.updated_at = now;
      db.prospects[i] = p;
      n++;
    });
    return save() ? n : 0;
  }
  /* 元に戻す：操作前の控え（店）に戻し、その操作で付いた履歴だけを消す。
     updated_at は「今」にする（戻した結果が、取り消し前の書き出しファイルより新しいと分かるように） */
  function restore(snaps, eventIds) {
    const now = new Date().toISOString();
    let n = 0;
    snaps.forEach((s) => {
      const i = db.prospects.findIndex((x) => x.id === s.id);
      if (i < 0) return;
      db.prospects[i] = Object.assign(JSON.parse(JSON.stringify(s)), { updated_at: now });
      n++;
    });
    const drop = new Set(eventIds || []);
    if (drop.size) db.events = db.events.filter((e) => !drop.has(e.id));
    save();
    return n;
  }
  function removeProspect(id) {
    db.prospects = db.prospects.filter((p) => p.id !== id);
    db.events = db.events.filter((e) => e.prospect_id !== id);
    save();
  }
  function addEvent(e) {
    const ev = Object.assign({ id: uid(), at: new Date().toISOString(), from: null, to: null, text: '' }, e);
    db.events.push(ev);
    save();
    return ev;
  }
  const eventsFor = (pid) => db.events.filter((e) => e.prospect_id === pid).sort((a, b) => (a.at < b.at ? 1 : -1));
  function removeEvent(id) {
    const e = db.events.find((x) => x.id === id);
    if (!e || e.type !== 'memo') return false; // 手で消せるのはメモだけ
    db.events = db.events.filter((x) => x.id !== id);
    save();
    return true;
  }

  function exportData() {
    return { app: APP, version: 1, kind: 'backup', exported_at: new Date().toISOString(), prospects: db.prospects, events: db.events };
  }
  function markBackup() {
    db.meta.lastBackupAt = new Date().toISOString();
    save();
  }
  const meta = () => db.meta;

  function validate(obj) {
    if (!obj || typeof obj !== 'object') return '中身がJSONのオブジェクトではありません';
    if (obj.app !== APP) return 'このアプリの書き出しファイルではありません（app 項目が違います）';
    if (!Array.isArray(obj.prospects)) return 'prospects（店の一覧）がありません';
    return null;
  }
  function previewImport(obj) {
    const err = validate(obj);
    if (err) return { error: err };
    const res = { total: obj.prospects.length, add: 0, update: 0, same: 0, older: 0, invalid: [], events: (obj.events || []).length };
    obj.prospects.forEach((p, i) => {
      if (!p || !p.id || !p.name) { res.invalid.push(i + 1); return; }
      const cur = get(p.id) || (p.instagram && byHandle(p.instagram));
      if (!cur) res.add++;
      else if ((p.updated_at || '') > (cur.updated_at || '')) res.update++;
      else if ((p.updated_at || '') === (cur.updated_at || '')) res.same++;
      else res.older++;
    });
    return res;
  }
  /* mode: 'merge'（新しい方を残す）| 'replace'（全部入れ替え） */
  function importData(obj, mode) {
    const err = validate(obj);
    if (err) throw new Error(err);
    const valid = obj.prospects.filter((p) => p && p.id && p.name);
    const evs = (obj.events || []).filter((e) => e && e.id && e.prospect_id);
    if (mode === 'replace') {
      db.prospects = valid;
      db.events = evs;
    } else {
      const idMap = {};
      valid.forEach((p) => {
        const cur = get(p.id) || (p.instagram && byHandle(p.instagram));
        if (!cur) db.prospects.push(p);
        else {
          idMap[p.id] = cur.id;
          if ((p.updated_at || '') > (cur.updated_at || '')) Object.assign(cur, p, { id: cur.id });
        }
      });
      const have = new Set(db.events.map((e) => e.id));
      evs.forEach((e) => {
        if (have.has(e.id)) return;
        db.events.push(Object.assign({}, e, { prospect_id: idMap[e.prospect_id] || e.prospect_id }));
      });
    }
    db.meta.lastImportAt = new Date().toISOString();
    return save();
  }
  function wipe() {
    db = empty();
    save();
  }
  async function persist() {
    try {
      if (navigator.storage && navigator.storage.persist) {
        if (await navigator.storage.persisted()) return true;
        return await navigator.storage.persist();
      }
    } catch (e) { /* 未対応 */ }
    return false;
  }
  function usageBytes() {
    try { return (localStorage.getItem(KEY) || '').length * 2; } catch (e) { return 0; }
  }

  return { load, save, uid, normHandle, all, get, byHandle, upsert, upsertMany, restore, removeProspect, addEvent, eventsFor, removeEvent,
    exportData, markBackup, meta, previewImport, importData, wipe, persist, usageBytes };
})();
