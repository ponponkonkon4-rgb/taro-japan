/* 保存層（design.md §3・§8）：ここだけが保存先を知っている。CRM（営業台帳）の store.js を一般化したもの。
   第1段＝端末内（localStorage）。複数スタッフ共有にするときは、このファイルの中身だけを外部DBに差し替える。 */
'use strict';
const Store = (() => {
  const KEY = 'sundays.v1';
  const APP = 'sundays-ops';
  /* コレクションごとの必須項目（取り込み時の検査に使う） */
  const COLS = {
    rooms: { label: '赤部屋', req: ['room'] },
    tasks: { label: 'タスク', req: ['title'] },
    handovers: { label: '引き継ぎ', req: ['title'] },
    ideas: { label: 'アイデア', req: ['title'] },
  };
  const NAMES = Object.keys(COLS);
  let db = empty();

  function empty() {
    const d = { app: APP, version: 1, events: [], meta: { lastBackupAt: null, lastImportAt: null, lastInventoryAt: null, createdAt: new Date().toISOString() } };
    NAMES.forEach((c) => { d[c] = []; });
    return d;
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && d.app === APP) {
          db = Object.assign(empty(), d);
          db.meta = Object.assign(empty().meta, d.meta || {});
          NAMES.concat('events').forEach((c) => { if (!Array.isArray(db[c])) db[c] = []; });
        }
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
      alert('保存できませんでした（端末の保存容量の不足など）。すぐに「その他 → データ」から書き出してください。');
      return false;
    }
  }
  function uid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  const all = (c) => db[c];
  const get = (c, id) => db[c].find((x) => x.id === id) || null;
  function upsert(c, rec, { silent = false } = {}) {
    rec.updated_at = new Date().toISOString();
    const i = db[c].findIndex((x) => x.id === rec.id);
    if (i >= 0) db[c][i] = rec;
    else {
      rec.created_at = rec.created_at || rec.updated_at;
      db[c].push(rec);
    }
    if (!silent) save();
    return rec;
  }
  function remove(c, id) {
    db[c] = db[c].filter((x) => x.id !== id);
    db.events = db.events.filter((e) => e.ref_id !== id);
    save();
  }
  function addEvent(e, { silent = false } = {}) {
    const ev = Object.assign({ id: uid(), at: new Date().toISOString(), type: 'edit', from: null, to: null, text: '' }, e);
    db.events.push(ev);
    if (!silent) save();
    return ev;
  }
  const eventsFor = (id) => db.events.filter((e) => e.ref_id === id).sort((a, b) => (a.at < b.at ? 1 : -1));

  function exportData() {
    const out = { app: APP, version: 1, kind: 'backup', exported_at: new Date().toISOString() };
    NAMES.forEach((c) => { out[c] = db[c]; });
    out.events = db.events;
    out.meta = { lastInventoryAt: db.meta.lastInventoryAt };
    return out;
  }
  function markBackup() {
    db.meta.lastBackupAt = new Date().toISOString();
    save();
  }
  const meta = () => db.meta;
  function setMeta(k, v) { db.meta[k] = v; save(); }

  const validRec = (c, r) => r && typeof r === 'object' && r.id && COLS[c].req.every((k) => r[k] != null && String(r[k]).trim() !== '');
  function validate(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return '中身がJSONのオブジェクトではありません';
    if (obj.app !== APP) return `このアプリ用のファイルではありません（app 項目が "${APP}" ではありません）`;
    if (!NAMES.some((c) => Array.isArray(obj[c]))) return 'rooms／tasks／handovers／ideas のどれも入っていません';
    for (const c of NAMES.concat('events')) if (obj[c] != null && !Array.isArray(obj[c])) return `${c} が一覧（配列）ではありません`;
    return null;
  }
  function previewImport(obj) {
    const err = validate(obj);
    if (err) return { error: err };
    const res = { cols: {}, events: (obj.events || []).length, invalid: 0 };
    NAMES.forEach((c) => {
      const r = { total: 0, add: 0, update: 0, same: 0, older: 0, invalid: [] };
      (obj[c] || []).forEach((rec, i) => {
        r.total++;
        if (!validRec(c, rec)) { r.invalid.push(i + 1); return; }
        const cur = get(c, rec.id);
        if (!cur) r.add++;
        else if ((rec.updated_at || '') > (cur.updated_at || '')) r.update++;
        else if ((rec.updated_at || '') === (cur.updated_at || '')) r.same++;
        else r.older++;
      });
      res.invalid += r.invalid.length;
      res.cols[c] = r;
    });
    return res;
  }
  /* mode: 'merge'（id 基準・新しい方を残す）| 'replace'（全部入れ替え） */
  function importData(obj, mode) {
    const err = validate(obj);
    if (err) throw new Error(err);
    const now = new Date().toISOString();
    const evs = (obj.events || []).filter((e) => e && e.id && e.ref_id);
    if (mode === 'replace') {
      const keep = { lastBackupAt: db.meta.lastBackupAt };
      db = empty();
      Object.assign(db.meta, keep);
    }
    NAMES.forEach((c) => {
      (obj[c] || []).filter((r) => validRec(c, r)).forEach((r) => {
        const rec = Object.assign({}, r);
        rec.created_at = rec.created_at || now;
        rec.updated_at = rec.updated_at || rec.created_at;
        const cur = get(c, rec.id);
        if (!cur) db[c].push(rec);
        else if ((rec.updated_at || '') > (cur.updated_at || '')) Object.assign(cur, rec);
      });
    });
    const have = new Set(db.events.map((e) => e.id));
    evs.forEach((e) => { if (!have.has(e.id)) db.events.push(Object.assign({}, e)); });
    if (obj.meta && obj.meta.lastInventoryAt && (obj.meta.lastInventoryAt > (db.meta.lastInventoryAt || ''))) db.meta.lastInventoryAt = obj.meta.lastInventoryAt;
    db.meta.lastImportAt = now;
    return save();
  }
  function wipe() {
    db = empty();
    save();
  }
  const isEmpty = () => NAMES.every((c) => !db[c].length);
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

  return { APP, COLS, NAMES, load, save, uid, all, get, upsert, remove, addEvent, eventsFor,
    exportData, markBackup, meta, setMeta, previewImport, importData, wipe, isEmpty, persist, usageBytes };
})();
