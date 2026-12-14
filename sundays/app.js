/* 業務・部屋管理（サンデイズ奄美）— 画面 S01〜S05（design.md §2） */
'use strict';

/* ---------- 定数 ---------- */
/* 部屋マスタ（design.md §4）。1階に客室があるかは未確認 → 1階が客室でなければ FLOOR_ROOMS[1] を 0 にする */
const FLOOR_ROOMS = { 1: 25, 2: 25, 3: 25, 4: 25, 5: 25, 6: 25, 7: 25, 8: 25, 9: 25, 10: 6 };
const SMOKING_FLOORS = [5];
const FLOORS = Object.keys(FLOOR_ROOMS).map(Number).filter((f) => FLOOR_ROOMS[f] > 0).sort((a, b) => a - b);
const roomsOf = (f) => Array.from({ length: FLOOR_ROOMS[f] || 0 }, (_, i) => String(f * 100 + i + 1));
const ROOM_SET = new Set(FLOORS.flatMap(roomsOf));
const floorOf = (room) => { const s = String(room || ''); return s.length >= 4 ? +s.slice(0, s.length - 2) : +s.slice(0, 1) || null; };

const KINDS = [
  { key: 'general', label: '一般' }, { key: 'laundry', label: 'ランドリー' }, { key: 'room', label: 'ルーム' },
  { key: 'bath', label: '大浴場' }, { key: 'clean', label: 'クリーン室' },
];
const KIND = Object.fromEntries(KINDS.map((k) => [k.key, k.label]));
const FACILITY_KINDS = ['laundry', 'room', 'bath', 'clean'];
const PILLARS = [{ key: 'facility', label: '施設管理' }, { key: 'guest', label: 'お客様対応' }, { key: 'other', label: 'その他' }];
const PILLAR = Object.fromEntries(PILLARS.map((p) => [p.key, p.label]));
const TASK_ST = [{ key: 'todo', label: '未着手' }, { key: 'doing', label: '対応中' }, { key: 'done', label: '完了' }];
const TASK_STL = Object.fromEntries(TASK_ST.map((s) => [s.key, s.label]));
/* アイデアの状態名は既存スペースと未照合（design.md §4）。移行時に合わせる */
const IDEA_ST = [
  { key: 'memo', label: 'メモ' }, { key: 'proposed', label: '提案あり' }, { key: 'review', label: '検討中' },
  { key: 'doing', label: '実行中' }, { key: 'dropped', label: '見送り' }, { key: 'done', label: '完了' },
];
const IDEA_STL = Object.fromEntries(IDEA_ST.map((s) => [s.key, s.label]));
/* stale段階（design.md §5・案）。既存定義と未照合 */
const STALE = [{ min: 14, key: 's3', label: '長期滞留' }, { min: 7, key: 's2', label: '滞留' }, { min: 3, key: 's1', label: '放置' }, { min: 0, key: 's0', label: '新しい' }];
const IDLE_DAYS = 3;
const TASK_UI_KEY = 'sundays.ui.tasks';

/* ---------- 小道具（CRMから流用） ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const addDays = (base, n) => { const d = base ? new Date(base + 'T00:00:00') : new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const localISO = (d = new Date()) => {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
};
const WD = ['日', '月', '火', '水', '木', '金', '土'];
function fmtDate(s) {
  if (!s) return '';
  const d = new Date(String(s).slice(0, 10) + 'T00:00:00');
  if (isNaN(d)) return esc(s);
  const y = d.getFullYear() !== new Date().getFullYear() ? `${d.getFullYear()}/` : '';
  return `${y}${d.getMonth() + 1}/${d.getDate()}（${WD[d.getDay()]}）`;
}
function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return esc(iso);
  return `${fmtDate(ymd(d))} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const diffDays = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5);
const dayOfISO = (iso) => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? String(iso).slice(0, 10) : ymd(d); };
const daysSince = (isoOrDay) => { const d = String(isoOrDay || '').length > 10 ? dayOfISO(isoOrDay) : isoOrDay; return d ? Math.max(0, diffDays(d, today())) : 0; };
function relDays(s) {
  if (!s) return '';
  const n = diffDays(today(), s);
  if (n === 0) return '今日';
  if (n === 1) return '明日';
  if (n === -1) return '1日超過';
  return n < 0 ? `${-n}日超過` : `${n}日後`;
}
const optsKV = (list, cur) => list.map((o) => `<option value="${esc(o.key)}"${o.key === cur ? ' selected' : ''}>${esc(o.label)}</option>`).join('');
const staleOf = (days) => STALE.find((s) => days >= s.min);
const staleBadge = (days) => { const s = staleOf(days); return `<span class="badge stale-${s.key}">${esc(s.label)} ${days}日</span>`; };

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ---------- 下から出るシート・確認ダイアログ（CRMから流用） ---------- */
let sheetCloseCb = null;
let lastFocus = null;
function openSheet(title, html, onMount, onClose) {
  const wasOpen = !$('#sheet').hidden;
  if (wasOpen) closeSheet(true); // シートからシートへ（例：部屋カード → 確認）。戻り先のフォーカスは最初のものを保つ
  else lastFocus = document.activeElement;
  $('#sheetTitle').textContent = title;
  $('#sheetBody').innerHTML = html;
  $('#sheet').hidden = false;
  $('#sheetBackdrop').hidden = false;
  requestAnimationFrame(() => { $('#sheet').classList.add('open'); $('#sheetBackdrop').classList.add('open'); });
  sheetCloseCb = onClose || null;
  if (onMount) onMount($('#sheetBody'));
  const f = $('#sheetBody [autofocus]') || $('#sheetBody button, #sheetBody input, #sheetBody select');
  if (f) f.focus({ preventScroll: true });
}
function closeSheet(keepFocus) {
  if ($('#sheet').hidden) return;
  $('#sheet').classList.remove('open');
  $('#sheetBackdrop').classList.remove('open');
  $('#sheet').hidden = true;
  $('#sheetBackdrop').hidden = true;
  $('#sheetBody').innerHTML = '';
  const cb = sheetCloseCb; sheetCloseCb = null;
  if (cb) cb();
  if (keepFocus !== true && lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
}
$('#sheetBackdrop').addEventListener('click', () => closeSheet());
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

/* 既定は「中止」。tone: 'danger' | 'warn' */
function confirmBox({ title, body, ok = '実行する', cancel = 'やめる', tone = 'danger' }) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (done) return; done = true; resolve(v); closeSheet(); };
    openSheet(title, `
      <div class="alert ${tone}">${body}</div>
      <div class="btn-col">
        <button type="button" class="btn primary" data-act="cancel" autofocus>${esc(cancel)}</button>
        <button type="button" class="btn ${tone === 'danger' ? 'danger-ghost' : 'ghost'}" data-act="ok">${esc(ok)}</button>
      </div>`, (root) => {
      root.querySelector('[data-act=cancel]').onclick = () => finish(false);
      root.querySelector('[data-act=ok]').onclick = () => finish(true);
    }, () => { if (!done) { done = true; resolve(false); } });
  });
}

/* ---------- データの整形（取り込み時に日本語の値も受け付ける） ---------- */
const mapVal = (v, table, def) => {
  if (v == null || v === '') return def;
  const s = String(v).trim();
  for (const [k, words] of Object.entries(table)) if (k === s || words.includes(s)) return k;
  return def;
};
const T_KIND = { general: ['一般', '一般タスク'], laundry: ['ランドリー'], room: ['ルーム', '客室'], bath: ['大浴場'], clean: ['クリーン室', 'クリーンルーム'] };
const T_PILLAR = { facility: ['施設', '施設管理'], guest: ['お客様', 'お客様対応'], other: ['その他'] };
const T_TASK = { todo: ['未着手', 'TODO', 'ToDo'], doing: ['対応中', '着手', '進行中'], done: ['完了', '済'] };
const T_HO = { open: ['未完了', 'todo', 'doing'], done: ['完了', '済'] };
const T_ROOM = { blocked: ['使用不可', '赤部屋', 'block'], released: ['解除', 'release'] };
const T_IDEA = Object.fromEntries(IDEA_ST.map((s) => [s.key, [s.label]]));
const roomFromTitle = (t) => { const m = String(t || '').match(/#\s?(\d{3,4})(?!\d)/); return m && ROOM_SET.has(m[1]) ? m[1] : ''; };
function normalizeAll() {
  let changed = false;
  const set = (r, k, v) => { if (r[k] !== v) { r[k] = v; changed = true; } };
  Store.all('rooms').forEach((r) => {
    set(r, 'room', String(r.room).trim());
    set(r, 'floor', floorOf(r.room));
    set(r, 'status', mapVal(r.status, T_ROOM, 'blocked'));
    ['group_id', 'reason', 'start_date', 'next_action_date', 'next_action', 'released_at'].forEach((k) => { if (r[k] === undefined) set(r, k, k === 'reason' || k === 'next_action' ? '' : null); });
  });
  Store.all('tasks').forEach((t) => {
    set(t, 'kind', mapVal(t.kind, T_KIND, 'general'));
    set(t, 'status', mapVal(t.status, T_TASK, 'todo'));
    set(t, 'pillar', FACILITY_KINDS.includes(t.kind) ? 'facility' : mapVal(t.pillar, T_PILLAR, 'other'));
    if (!t.last_touched_at) set(t, 'last_touched_at', t.updated_at || t.created_at || new Date().toISOString());
    if (t.room != null && t.room !== '') set(t, 'room', String(t.room));
  });
  Store.all('handovers').forEach((h) => {
    set(h, 'status', mapVal(h.status, T_HO, 'open'));
    if (!h.room) { const r = roomFromTitle(h.title); if (r) set(h, 'room', r); }
    else set(h, 'room', String(h.room));
  });
  Store.all('ideas').forEach((i) => { set(i, 'status', mapVal(i.status, T_IDEA, 'memo')); });
  if (changed) Store.save();
}

/* ---------- 履歴 ---------- */
function logEv(ref_type, rec, type, text, from = null, to = null) {
  Store.addEvent({ ref_type, ref_id: rec.id, type, text, from, to });
}
const EV_LABEL = { create: '登録', status: '状態', release: '解除', reblock: '再開', edit: '編集', import: '取り込み', proposal: '提案' };
function evList(evs, limit = 30) {
  if (!evs.length) return '<p class="muted small">履歴はまだありません</p>';
  return `<ol class="timeline">${evs.slice(0, limit).map((e) => `<li class="ev ev-${esc(e.type)}"><span class="ev-at">${fmtDateTime(e.at)}</span>
    <span class="ev-t">${esc(EV_LABEL[e.type] || e.type)}｜${esc(e.text || '')}</span></li>`).join('')}</ol>`;
}

/* ---------- 赤部屋の小道具 ---------- */
const blockedRecs = () => Store.all('rooms').filter((r) => r.status === 'blocked');
const activeBlock = (room) => Store.all('rooms').find((r) => r.room === room && r.status === 'blocked') || null;
const latestRec = (room) => Store.all('rooms').filter((r) => r.room === room).sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))[0] || null;
const groupMates = (rec) => (rec && rec.group_id ? Store.all('rooms').filter((r) => r.group_id === rec.group_id && r.status === 'blocked') : []);
function newBlock(room, f, group_id = null) {
  return { id: Store.uid(), room, floor: floorOf(room), group_id, status: 'blocked', reason: f.reason || '', start_date: f.start_date || today(),
    next_action_date: f.next_action_date || null, next_action: f.next_action || '', released_at: null, source: 'アプリで登録' };
}
function releaseRec(r) {
  r.status = 'released'; r.released_at = new Date().toISOString();
  Store.upsert('rooms', r, { silent: true });
  Store.addEvent({ ref_type: 'room', ref_id: r.id, type: 'release', text: `${r.room} 使用不可を解除`, from: 'blocked', to: 'released' }, { silent: true });
}
function reblockRec(r) {
  r.status = 'blocked'; r.released_at = null;
  Store.upsert('rooms', r, { silent: true });
  Store.addEvent({ ref_type: 'room', ref_id: r.id, type: 'reblock', text: `${r.room} 使用不可に戻す`, from: 'released', to: 'blocked' }, { silent: true });
}
const openHandoversFor = (room) => Store.all('handovers').filter((h) => h.status === 'open' && h.room === room);
const openTasksFor = (room) => Store.all('tasks').filter((t) => t.status !== 'done' && t.room === room);

/* ---------- 通知ルールと緊急度（design.md §5）：agenda(today) 1つで S01・棚卸し・バッジを共用 ---------- */
function agenda(t = today()) {
  const items = [];
  Store.all('tasks').filter((x) => x.status !== 'done').forEach((x) => items.push({
    type: 'task', id: x.id, title: x.title, date: x.due_date || null, age: daysSince(x.last_touched_at || x.updated_at), pillar: x.pillar,
    href: `#/task/${x.id}`, sub: [KIND[x.kind], TASK_STL[x.status], x.assignee].filter(Boolean).join('・'), status: x.status,
  }));
  Store.all('handovers').filter((x) => x.status === 'open').forEach((x) => items.push({
    type: 'handover', id: x.id, title: x.title, date: x.date || null, age: daysSince(x.updated_at), pillar: 'guest',
    href: `#/ho/${x.id}`, sub: ['引き継ぎ', [x.from, x.to].filter(Boolean).join('→')].filter(Boolean).join('・'),
  }));
  const groups = new Map();
  blockedRecs().forEach((r) => {
    const k = r.group_id ? `${r.group_id}|${r.next_action_date || ''}|${r.next_action || ''}` : r.id;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  });
  groups.forEach((recs) => {
    const r = recs[0];
    const f = r.floor;
    const title = recs.length > 1 ? (recs.length === FLOOR_ROOMS[f] ? `${f}階全室` : `${f}階 ${recs.length}室`) : `${r.room}号室`;
    const startAge = Math.max(...recs.map((x) => daysSince(x.start_date || x.created_at)));
    items.push({
      type: 'room', id: r.id, ids: recs.map((x) => x.id), title: `${title}（${r.reason || '理由未記入'}）`, date: r.next_action_date || null,
      age: startAge, pillar: 'facility', href: `#/rooms?room=${r.room}`, sub: ['赤部屋', r.next_action].filter(Boolean).join('・'), rooms: recs.length,
    });
  });
  items.forEach((it) => {
    if (it.date) {
      const d = diffDays(t, it.date);
      it.cat = d < 0 ? 'over' : d === 0 ? 'today' : d === 1 ? 'tomorrow' : 'later';
      it.over = d < 0 ? -d : 0;
      it.ahead = d;
    } else if (it.type === 'room') it.cat = 'unset';
    else it.cat = it.age >= IDLE_DAYS ? 'idle' : 'nodate';
  });
  return items.sort(byUrgency);
}
const CAT_ORDER = { over: 0, today: 1, tomorrow: 2, idle: 3, later: 4, unset: 5, nodate: 6 };
function byUrgency(a, b) {
  return (CAT_ORDER[a.cat] - CAT_ORDER[b.cat]) ||
    (a.cat === 'over' ? b.over - a.over : 0) ||
    (a.cat === 'idle' ? b.age - a.age : 0) ||
    (a.cat === 'later' ? a.ahead - b.ahead : 0) ||
    (b.age - a.age) || String(a.title).localeCompare(String(b.title), 'ja');
}
function dueText(it) {
  if (it.cat === 'over') return `<span class="due over">${it.over}日超過</span>`;
  if (it.cat === 'today') return '<span class="due today">今日</span>';
  if (it.cat === 'tomorrow') return '<span class="due">明日</span>';
  if (it.cat === 'later') return `<span class="due">${fmtDate(it.date)}</span>`;
  if (it.cat === 'idle') return `<span class="due idle">${it.age}日放置</span>`;
  if (it.cat === 'unset') return '<span class="due none">次回日なし</span>';
  return '<span class="due none">日付なし</span>';
}
const TYPE_MARK = { task: 'タ', handover: '引', room: '赤' };
function itemRow(it, { stale = false } = {}) {
  return `<a class="row is-${it.cat}" href="${esc(it.href)}">
    <span class="tmark t-${it.type}" aria-label="${esc({ task: 'タスク', handover: '引き継ぎ', room: '赤部屋' }[it.type])}">${TYPE_MARK[it.type]}</span>
    <span class="row-main"><span class="row-name">${esc(it.title)}</span>
      <span class="row-sub">${stale ? staleBadge(it.age) : ''}${esc(it.sub || '')}</span></span>
    <span class="row-side">${dueText(it)}<span class="chev" aria-hidden="true">›</span></span></a>`;
}
function pillarStats(items, key) {
  const list = items.filter((i) => i.pillar === key);
  const longest = list.slice().sort((a, b) => b.age - a.age)[0];
  return { n: list.length, over: list.filter((i) => i.cat === 'over').length, longest };
}
function updateAppBadge(items) {
  try {
    const n = items.filter((i) => i.cat === 'over' || i.cat === 'today').length;
    if (navigator.setAppBadge) { if (n) navigator.setAppBadge(n); else navigator.clearAppBadge(); }
  } catch (e) { /* 未対応・未許可 */ }
}

/* ---------- ルーター（CRMから流用） ---------- */
const routes = [];
const route = (re, fn) => routes.push([re, fn]);
let currentTab = 'today';
let a11yFocus = false;
function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
function render() {
  closeSheet(true);
  const h = location.hash || '#/today';
  for (const [re, fn] of routes) {
    const m = h.match(re);
    if (m) {
      const tab = fn(...m.slice(1));
      if (tab) currentTab = tab;
      $$('.tabbar a').forEach((a) => { const on = a.dataset.tab === currentTab; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
      if (a11yFocus) $('#view').focus({ preventScroll: true });
      a11yFocus = true;
      return;
    }
  }
  go('#/today');
}
const refresh = () => { a11yFocus = false; const y = window.scrollY; render(); window.scrollTo(0, y); };
window.addEventListener('hashchange', render);

function topbar(title, { back = false, right = '' } = {}) {
  $('#topbar').innerHTML = `
    ${back ? '<button type="button" class="icon-btn" id="backBtn" aria-label="戻る">‹</button>' : '<span class="brand" aria-hidden="true"><b>サンデイズ</b>奄美</span>'}
    <h1>${esc(title)}</h1>
    <div class="tb-right">${right}</div>`;
  if (back) $('#backBtn').onclick = () => (history.length > 1 ? history.back() : go('#/today'));
}
function setView(html, { fab = true } = {}) {
  $('#view').innerHTML = html;
  $('#fab').hidden = !fab;
  window.scrollTo(0, 0);
}
function backupBanner() {
  if (Store.isEmpty()) return '';
  const last = Store.meta().lastBackupAt;
  const days = last ? Math.floor((Date.now() - new Date(last)) / 864e5) : null;
  if (days !== null && days < 7) return '';
  return `<a class="alert warn banner" href="#/data">${last ? `最後の書き出しから${days}日たっています。` : 'まだ一度も書き出していません。'}<b>データを書き出す ›</b></a>`;
}

/* ---------- S01 今日 ---------- */
route(/^#\/today$/, () => {
  topbar('今日', { right: `<span class="tb-date">${fmtDate(today())}</span>` });
  if (Store.isEmpty()) {
    setView(`<div class="empty big">
      <p class="empty-title">まだデータが入っていません</p>
      <p>「その他 → データ」で初期データ（JSON）を取り込むか、右下の＋で登録してください。</p>
      <a class="btn primary" href="#/data">データ画面を開く</a></div>`);
    updateAppBadge([]);
    return 'today';
  }
  const items = agenda();
  updateAppBadge(items);
  const by = (c) => items.filter((i) => i.cat === c);
  const unset = by('unset');
  const unsetRooms = unset.reduce((s, i) => s + i.rooms, 0);
  const isMon = new Date().getDay() === 1;
  const invDone = dayOfISO(Store.meta().lastInventoryAt) === today();
  const pc = (key) => {
    const s = pillarStats(items, key);
    return `<a class="pillar" href="#/stock?p=${key}">
      <span class="pillar-h">${esc(PILLAR[key])}</span>
      <span class="pillar-nums"><span><b>${s.n}</b><small>未完了</small></span><span class="${s.over ? 'tx-danger' : ''}"><b>${s.over}</b><small>超過</small></span></span>
      <span class="pillar-long">${s.longest ? `最長 <b>${s.longest.age}日</b>：${esc(s.longest.title)}` : '滞留なし'}</span></a>`;
  };
  const sec = (cls, title, list, empty, note = '') => `<section class="sec ${cls}">
    <h2 class="sec-h"><span class="dot"></span>${esc(title)}<span class="count">${list.length}</span></h2>
    ${note ? `<p class="sec-note">${note}</p>` : ''}
    ${list.length ? `<div class="rows">${list.map((i) => itemRow(i)).join('')}</div>` : `<p class="sec-empty">${esc(empty)}</p>`}</section>`;
  setView(`${backupBanner()}
    ${isMon && !invDone ? `<a class="alert info banner inv" href="#/stock"><b class="inv-h">今週の棚卸し（月曜）</b>未完了 ${items.length}件を緊急度順に見直す ›</a>` : ''}
    <div class="pillars">${pc('facility')}${pc('guest')}</div>
    ${sec('c-over', '超過', by('over'), '超過はありません', '期限・引き継ぎ日・次回アクション日を過ぎた未完了。終わるまで毎日出ます')}
    ${sec('c-today', '今日着手', by('today'), '今日の予定はありません')}
    ${sec('c-tomorrow', '明日着手（予告）', by('tomorrow'), '明日の予定はありません')}
    ${sec('c-idle', `放置（日付なし${IDLE_DAYS}日以上）`, by('idle'), '放置はありません')}
    ${unset.length ? `<a class="unset-line" href="#/rooms">未設定：次回アクション日のない赤部屋 ${unsetRooms}室（${unset.length}件）›</a>` : ''}`);
  return 'today';
});

/* ---------- S02 部屋（赤部屋フロア図） ---------- */
route(/^#\/rooms(?:\?room=(\d+))?$/, (room) => {
  topbar('部屋');
  const blocked = blockedRecs();
  const bset = new Map(blocked.map((r) => [r.room, r]));
  const hoRooms = new Set(Store.all('handovers').filter((h) => h.status === 'open' && h.room).map((h) => h.room));
  const t = today();
  const perFloor = FLOORS.map((f) => [f, roomsOf(f).filter((r) => bset.has(r)).length]);
  const groups = new Map();
  blocked.filter((r) => r.group_id).forEach((r) => { if (!groups.has(r.group_id)) groups.set(r.group_id, []); groups.get(r.group_id).push(r); });
  setView(`
    <section class="panel room-sum">
      <p class="room-total">使用不可 <b>${blocked.length}</b>室 <span class="muted small">／ 全${ROOM_SET.size}室</span></p>
      <p class="muted small">${perFloor.filter(([, n]) => n).map(([f, n]) => `${f}階 ${n}`).join('・') || '使用不可の部屋はありません'}</p>
    </section>
    <div class="legend" aria-hidden="true"><span><i class="lg blk"></i>使用不可</span><span><i class="lg smk"></i>喫煙階</span><span><i class="lg mk"></i>引き継ぎあり</span><span><i class="lg ov"></i>次回日超過</span></div>
    <div class="floors">${FLOORS.slice().reverse().map((f) => {
      const smoking = SMOKING_FLOORS.includes(f);
      const n = perFloor.find(([x]) => x === f)[1];
      return `<section class="floor ${smoking ? 'smoking' : ''}" aria-label="${f}階">
        <h2 class="floor-h"><span class="floor-no">${f}階</span>${smoking ? '<span class="smk-tag" title="全室喫煙">喫</span>' : ''}
          <span class="floor-n ${n ? 'tx-danger' : 'muted'}">${n ? `使用不可 ${n}/${FLOOR_ROOMS[f]}` : `${FLOOR_ROOMS[f]}室`}</span>
          <button type="button" class="icon-btn floor-menu" data-floor="${f}" aria-label="${f}階をまとめて操作">…</button></h2>
        <div class="cells">${roomsOf(f).map((r) => {
          const b = bset.get(r);
          const ov = b && b.next_action_date && b.next_action_date < t;
          const label = `${r}${b ? ' 使用不可' : ''}${smoking ? ' 喫煙' : ''}${hoRooms.has(r) ? ' 引き継ぎあり' : ''}`;
          return `<button type="button" class="cell ${b ? 'blk' : ''} ${ov ? 'ov' : ''} ${hoRooms.has(r) ? 'mk' : ''}" data-room="${r}" aria-label="${esc(label)}">${r.slice(-2)}</button>`;
        }).join('')}</div></section>`;
    }).join('')}</div>
    ${groups.size ? `<section class="sec"><h2 class="sec-h"><span class="dot"></span>まとめて登録した赤部屋</h2><div class="rows">${Array.from(groups.values()).map((g) => {
      const r = g[0];
      return `<button type="button" class="row as-btn" data-room="${r.room}"><span class="row-main"><span class="row-name">${r.floor}階 ${g.length === FLOOR_ROOMS[r.floor] ? '全室' : g.length + '室'}（${esc(r.reason || '理由未記入')}）</span>
        <span class="row-sub">開始 ${fmtDate(r.start_date)}${r.next_action ? '・' + esc(r.next_action) : ''}</span></span>
        <span class="row-side">${r.next_action_date ? `<span class="due ${r.next_action_date < t ? 'over' : r.next_action_date === t ? 'today' : ''}">${relDays(r.next_action_date)}</span>` : '<span class="due none">次回日なし</span>'}<span class="chev">›</span></span></button>`;
    }).join('')}</div></section>` : ''}
    <p class="hint">マスをタップで部屋カード。「…」で階まるごと登録・解除。まとめて登録した階も1室ずつ解除できます。</p>`);
  $$('[data-room]').forEach((c) => (c.onclick = () => roomSheet(c.dataset.room)));
  $$('.floor-menu').forEach((b) => (b.onclick = () => floorSheet(+b.dataset.floor)));
  if (room && ROOM_SET.has(room)) {
    history.replaceState(null, '', '#/rooms');
    roomSheet(room);
  }
  return 'rooms';
});

const blockFields = (r = {}) => `
  <label class="fld"><span>理由</span><input type="text" id="bReason" value="${esc(r.reason || '')}" placeholder="例：カビ修繕／エアコン故障"></label>
  <div class="grid2">
    <label class="fld"><span>開始日</span><input type="date" id="bStart" value="${esc(r.start_date || today())}"></label>
    <label class="fld"><span>次回アクション日</span><input type="date" id="bNext" value="${esc(r.next_action_date || '')}"></label>
  </div>
  <div class="quick">${[['明日', 1], ['3日後', 3], ['1週間後', 7], ['2週間後', 14]].map(([l, n]) => `<button type="button" class="chip" data-d="${n}">${l}</button>`).join('')}<button type="button" class="chip" data-d="">消す</button></div>
  <label class="fld"><span>次にやること</span><input type="text" id="bAct" value="${esc(r.next_action || '')}" placeholder="例：業者見積もりの確認"></label>`;
const readBlock = (root) => ({ reason: $('#bReason', root).value.trim(), start_date: $('#bStart', root).value || today(),
  next_action_date: $('#bNext', root).value || null, next_action: $('#bAct', root).value.trim() });
const bindQuick = (root) => $$('.quick .chip[data-d]', root).forEach((c) => (c.onclick = () => { $('#bNext', root).value = c.dataset.d === '' ? '' : addDays(today(), +c.dataset.d); }));

function roomSheet(room) {
  const f = floorOf(room);
  const act = activeBlock(room);
  const last = act || latestRec(room);
  const mates = groupMates(act);
  const hos = openHandoversFor(room);
  const tks = openTasksFor(room);
  const evs = Store.all('rooms').filter((r) => r.room === room).flatMap((r) => Store.eventsFor(r.id)).sort((a, b) => (a.at < b.at ? 1 : -1));
  const related = (hos.length || tks.length) ? `<h3 class="sub-h">この部屋の未完了</h3><div class="rows">
    ${hos.map((h) => `<a class="row" href="#/ho/${esc(h.id)}"><span class="tmark t-handover">引</span><span class="row-main"><span class="row-name">${esc(h.title)}</span><span class="row-sub">引き継ぎあり・${fmtDate(h.date)}</span></span><span class="chev">›</span></a>`).join('')}
    ${tks.map((x) => `<a class="row" href="#/task/${esc(x.id)}"><span class="tmark t-task">タ</span><span class="row-main"><span class="row-name">${esc(x.title)}</span><span class="row-sub">${esc(KIND[x.kind])}・${esc(TASK_STL[x.status])}</span></span><span class="chev">›</span></a>`).join('')}</div>` : '';
  const head = `<p class="muted">${f}階${SMOKING_FLOORS.includes(f) ? '・<b>喫煙</b>' : ''}　${act ? '<span class="badge st-blk">使用不可</span>' : '<span class="badge">使用可</span>'}</p>`;
  if (act) {
    openSheet(`${room}号室`, `${head}
      <p class="muted small">開始 ${fmtDate(act.start_date)}（${daysSince(act.start_date)}日目）${act.next_action_date ? `・次回 ${fmtDate(act.next_action_date)} <b class="${act.next_action_date < today() ? 'tx-danger' : ''}">${relDays(act.next_action_date)}</b>` : '・<b class="tx-warn">次回アクション日 未設定</b>'}</p>
      ${mates.length > 1 ? `<p class="alert info small">${act.floor}階まとめ登録（${mates.length}室が使用不可のまま）の1室です。</p>` : ''}
      ${blockFields(act)}
      ${mates.length > 1 ? `<label class="check"><input type="checkbox" id="bAll" checked><span>同じまとめ登録の${mates.length}室すべてに反映</span></label>` : ''}
      <div class="btn-col">
        <button type="button" class="btn primary" id="bSave">変更を保存</button>
        <button type="button" class="btn danger-ghost" id="bRel">この部屋の使用不可を解除</button>
      </div>
      ${related}
      <h3 class="sub-h">履歴</h3>${evList(evs, 10)}`, (root) => {
      bindQuick(root);
      $('#bSave', root).onclick = () => {
        const v = readBlock(root);
        const targets = $('#bAll', root) && $('#bAll', root).checked ? mates : [act];
        targets.forEach((r) => {
          Object.assign(r, v);
          Store.upsert('rooms', r, { silent: true });
        });
        Store.addEvent({ ref_type: 'room', ref_id: act.id, type: 'edit', text: `${targets.length > 1 ? `${act.floor}階${targets.length}室` : room}：${v.reason}${v.next_action_date ? `／次回 ${v.next_action_date}` : ''}` }, { silent: true });
        Store.save();
        toast('保存しました'); refresh();
      };
      $('#bRel', root).onclick = async () => {
        if (!(await confirmBox({ title: `${room}号室を解除しますか`, body: `「${esc(act.reason || '理由未記入')}」の使用不可を解除します。あとで「再開」で戻せます。`, ok: '解除する', tone: 'warn' }))) return;
        releaseRec(act); Store.save();
        toast(`${room}号室を解除しました`); refresh();
      };
    });
  } else {
    openSheet(`${room}号室`, `${head}
      ${last ? `<div class="alert info small">前回：「${esc(last.reason || '理由未記入')}」${fmtDate(last.start_date)}〜 ${last.released_at ? `${fmtDate(dayOfISO(last.released_at))} 解除` : ''}
        <button type="button" class="btn small" id="bRe">再開（同じ内容で使用不可に戻す）</button></div>` : ''}
      <h3 class="sub-h">使用不可にする</h3>
      ${blockFields({})}
      <div class="btn-col"><button type="button" class="btn primary" id="bNew">使用不可に登録</button></div>
      ${related}
      ${evs.length ? `<h3 class="sub-h">履歴</h3>${evList(evs, 10)}` : ''}`, (root) => {
      bindQuick(root);
      const re = $('#bRe', root);
      if (re) re.onclick = () => { reblockRec(last); Store.save(); toast(`${room}号室を再開しました`); refresh(); };
      $('#bNew', root).onclick = () => {
        const v = readBlock(root);
        if (!v.reason) { toast('理由を入れてください'); $('#bReason', root).focus(); return; }
        const r = newBlock(room, v);
        Store.upsert('rooms', r, { silent: true });
        Store.addEvent({ ref_type: 'room', ref_id: r.id, type: 'create', text: `${room} 使用不可：${v.reason}`, to: 'blocked' }, { silent: true });
        Store.save();
        toast(`${room}号室を使用不可にしました`); refresh();
      };
    });
  }
}

function floorSheet(f) {
  const rs = roomsOf(f);
  const blocked = rs.filter((r) => activeBlock(r));
  const free = rs.filter((r) => !activeBlock(r));
  openSheet(`${f}階をまとめて操作`, `
    <p class="muted small">${f}階：${rs.length}室（使用不可 ${blocked.length}室）${SMOKING_FLOORS.includes(f) ? '・全室喫煙' : ''}</p>
    ${free.length ? `<h3 class="sub-h">階まるごと使用不可に登録（${free.length}室）</h3>
      <p class="muted small">まだ使用不可でない${free.length}室を1室ずつ登録し、1つのまとめとして扱います。あとで1室ずつ解除できます。</p>
      ${blockFields({})}
      <div class="btn-col"><button type="button" class="btn primary" id="fNew">${f}階の${free.length}室を使用不可に登録</button></div>` : '<p class="alert info small">この階は全室が使用不可です。</p>'}
    ${blocked.length ? `<h3 class="sub-h">まとめて解除</h3><div class="btn-col"><button type="button" class="btn danger-ghost" id="fRel">${f}階の使用不可${blocked.length}室をすべて解除…</button></div>` : ''}`, (root) => {
    if (free.length) {
      bindQuick(root);
      $('#fNew', root).onclick = () => {
        const v = readBlock(root);
        if (!v.reason) { toast('理由を入れてください'); $('#bReason', root).focus(); return; }
        const gid = Store.uid();
        free.forEach((room) => {
          const r = newBlock(room, v, gid);
          Store.upsert('rooms', r, { silent: true });
          Store.addEvent({ ref_type: 'room', ref_id: r.id, type: 'create', text: `${f}階まとめ登録（${free.length}室）：${v.reason}`, to: 'blocked' }, { silent: true });
        });
        Store.save();
        toast(`${f}階の${free.length}室を使用不可にしました`); refresh();
      };
    }
    const fr = $('#fRel', root);
    if (fr) fr.onclick = async () => {
      if (!(await confirmBox({ title: `${f}階の${blocked.length}室を解除しますか`, body: '使用不可をすべて解除します。各部屋のカードから「再開」で戻せます。', ok: 'すべて解除する', tone: 'warn' }))) return;
      blocked.forEach((room) => releaseRec(activeBlock(room)));
      Store.save();
      toast(`${f}階の${blocked.length}室を解除しました`); refresh();
    };
  });
}

function registerRoomSheet() {
  openSheet('赤部屋を登録', `
    <label class="fld"><span>部屋番号</span><input type="text" id="rNo" inputmode="numeric" pattern="[0-9]*" placeholder="例：716" autocomplete="off" autofocus></label>
    <p class="form-err" id="rErr" role="alert"></p>
    ${blockFields({})}
    <div class="btn-col"><button type="button" class="btn primary" id="rOk">使用不可に登録</button><button type="button" class="btn ghost" id="rCn">やめる</button></div>
    <p class="muted small">階まるごとは「部屋」タブの各階の「…」から登録します。</p>`, (root) => {
    bindQuick(root);
    $('#rCn', root).onclick = () => closeSheet();
    $('#rOk', root).onclick = () => {
      const no = $('#rNo', root).value.replace(/\D/g, '');
      const err = $('#rErr', root);
      if (!ROOM_SET.has(no)) { err.textContent = 'その部屋番号はありません（1〜9階は01〜25、10階は1001〜1006）'; $('#rNo', root).focus(); return; }
      if (activeBlock(no)) { err.textContent = `${no}号室はすでに使用不可です`; return; }
      const v = readBlock(root);
      if (!v.reason) { err.textContent = '理由を入れてください'; $('#bReason', root).focus(); return; }
      const r = newBlock(no, v);
      Store.upsert('rooms', r, { silent: true });
      Store.addEvent({ ref_type: 'room', ref_id: r.id, type: 'create', text: `${no} 使用不可：${v.reason}`, to: 'blocked' }, { silent: true });
      Store.save();
      toast(`${no}号室を使用不可にしました`);
      if (currentTab === 'rooms') refresh(); else go('#/rooms');
    };
  });
}

/* ---------- S03 タスク ---------- */
function loadTaskUI() {
  try { return Object.assign({ kind: 'all', st: ['todo', 'doing'] }, JSON.parse(localStorage.getItem(TASK_UI_KEY) || '{}')); }
  catch (e) { return { kind: 'all', st: ['todo', 'doing'] }; }
}
let taskUI = loadTaskUI();
const saveTaskUI = () => { try { localStorage.setItem(TASK_UI_KEY, JSON.stringify(taskUI)); } catch (e) { /* 無視 */ } };
const NEXT_ST = { todo: 'doing', doing: 'done' };
function setTaskStatus(x, to) {
  const from = x.status;
  if (from === to) return;
  x.status = to;
  x.done_at = to === 'done' ? new Date().toISOString() : null;
  x.last_touched_at = new Date().toISOString();
  Store.upsert('tasks', x, { silent: true });
  Store.addEvent({ ref_type: 'task', ref_id: x.id, type: 'status', from, to, text: `${TASK_STL[from]} → ${TASK_STL[to]}` }, { silent: true });
  Store.save();
}
route(/^#\/tasks$/, () => {
  topbar('タスク');
  const all = Store.all('tasks');
  const inKind = (x) => taskUI.kind === 'all' || x.kind === taskUI.kind;
  setView(`<div class="seg-wrap">
      <div class="views" role="group" aria-label="種類">${[{ key: 'all', label: 'すべて' }].concat(KINDS).map((k) =>
        `<button type="button" class="chip view ${taskUI.kind === k.key ? 'on' : ''}" data-k="${k.key}" aria-pressed="${taskUI.kind === k.key}">${esc(k.label)}<span class="count">${all.filter((x) => x.status !== 'done' && (k.key === 'all' || x.kind === k.key)).length}</span></button>`).join('')}</div>
      <div class="filters" role="group" aria-label="状態">${TASK_ST.map((s) =>
        `<button type="button" class="chip ${taskUI.st.includes(s.key) ? 'on' : ''}" data-st="${s.key}" aria-pressed="${taskUI.st.includes(s.key)}">${esc(s.label)} ${all.filter((x) => x.status === s.key && inKind(x)).length}</button>`).join('')}</div>
    </div>
    <div class="rows" id="rows"></div>`);
  drawTasks();
  $$('[data-k]').forEach((b) => (b.onclick = () => { taskUI.kind = b.dataset.k; saveTaskUI(); refresh(); }));
  $$('[data-st]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.st;
    taskUI.st = taskUI.st.includes(k) ? taskUI.st.filter((x) => x !== k) : taskUI.st.concat(k);
    saveTaskUI(); refresh();
  }));
  return 'tasks';
});
function drawTasks() {
  const t = today();
  const list = Store.all('tasks').filter((x) => (taskUI.kind === 'all' || x.kind === taskUI.kind) && taskUI.st.includes(x.status));
  const open = list.filter((x) => x.status !== 'done');
  const ord = new Map(agenda(t).map((i, n) => [i.id, n]));
  open.sort((a, b) => (ord.get(a.id) ?? 1e9) - (ord.get(b.id) ?? 1e9));
  const done = list.filter((x) => x.status === 'done').sort((a, b) => (b.done_at || '').localeCompare(a.done_at || ''));
  const rowOf = (x) => {
    const age = daysSince(x.last_touched_at || x.updated_at);
    const dc = x.status === 'done' ? '' : x.due_date ? (x.due_date < t ? 'over' : x.due_date === t ? 'today' : '') : (age >= IDLE_DAYS ? 'idle' : '');
    const due = x.due_date ? `<span class="due ${dc}">${fmtDate(x.due_date)}・${relDays(x.due_date)}</span>` : '';
    return `<div class="row task is-${dc || 'plain'} ${x.status === 'done' ? 'is-done' : ''}">
      <a class="row-main" href="#/task/${esc(x.id)}"><span class="row-name">${esc(x.title)}</span>
        <span class="row-sub">${esc(KIND[x.kind])}${x.assignee ? '・' + esc(x.assignee) : ''}${x.room ? '・#' + esc(x.room) : ''}</span>
        <span class="row-sub">${due}${x.status !== 'done' ? ` <span class="due ${!x.due_date && age >= IDLE_DAYS ? 'idle' : ''}">滞留${age}日</span>` : ` 完了 ${fmtDate(dayOfISO(x.done_at))}`}</span></a>
      <button type="button" class="st-btn st-${x.status}" data-id="${esc(x.id)}" ${x.status === 'done' ? 'disabled' : ''}
        aria-label="${esc(x.title)}：${TASK_STL[x.status]}${NEXT_ST[x.status] ? `。タップで${TASK_STL[NEXT_ST[x.status]]}へ` : ''}">${TASK_STL[x.status]}${NEXT_ST[x.status] ? '<small>→' + TASK_STL[NEXT_ST[x.status]] + '</small>' : ''}</button></div>`;
  };
  $('#rows').innerHTML = (open.length || done.length) ? open.concat(done).map(rowOf).join('')
    : `<p class="empty">${taskUI.st.length ? '該当するタスクはありません' : '状態を1つ以上選んでください'}</p>`;
  $$('.st-btn').forEach((b) => (b.onclick = () => {
    const x = Store.get('tasks', b.dataset.id);
    if (!x || !NEXT_ST[x.status]) return;
    const to = NEXT_ST[x.status];
    setTaskStatus(x, to);
    toast(`「${x.title}」を${TASK_STL[to]}にしました`);
    refresh();
  }));
}

route(/^#\/(task|task-new)(?:\/([\w-]+))?(?:\?kind=(\w+))?$/, (mode, id, kind) => {
  const isNew = mode === 'task-new';
  const x = isNew ? { id: Store.uid(), title: '', kind: KIND[kind] ? kind : 'general', pillar: 'other', status: 'todo', due_date: null, assignee: '', room: '', memo: '', last_touched_at: null, done_at: null, source: 'アプリで登録' } : Store.get('tasks', id);
  if (!x) { topbar('見つかりません', { back: true }); setView('<p class="empty">このタスクは見つかりません（削除された可能性があります）。</p>'); return 'tasks'; }
  if (isNew && FACILITY_KINDS.includes(x.kind)) x.pillar = 'facility';
  topbar(isNew ? 'タスクを追加' : 'タスク', { back: true });
  const age = isNew ? 0 : daysSince(x.last_touched_at);
  setView(`<form id="tf" class="form" novalidate>
    ${!isNew ? `<p class="muted small">滞留 ${age}日 ${staleBadge(age)}${x.done_at ? `・完了 ${fmtDateTime(x.done_at)}` : ''}</p>` : ''}
    <fieldset class="group seg-status"><legend>状態</legend><div class="seg3">${TASK_ST.map((s) => `<label class="segopt"><input type="radio" name="status" value="${s.key}" ${x.status === s.key ? 'checked' : ''}><span>${esc(s.label)}</span></label>`).join('')}</div></fieldset>
    <label class="fld"><span>タイトル <b class="req">必須</b></span><input type="text" name="title" value="${esc(x.title)}" autocomplete="off" ${isNew ? 'autofocus' : ''}></label>
    <div class="grid2">
      <label class="fld"><span>種類</span><select name="kind">${optsKV(KINDS, x.kind)}</select></label>
      <label class="fld"><span>柱</span><select name="pillar" ${FACILITY_KINDS.includes(x.kind) ? 'disabled' : ''}>${optsKV(PILLARS, x.pillar)}</select></label>
    </div>
    <label class="fld"><span>着手予定日（期限）</span><input type="date" name="due_date" value="${esc(x.due_date || '')}"></label>
    <div class="quick" id="dq">${[['今日', 0], ['明日', 1], ['3日後', 3], ['1週間後', 7]].map(([l, n]) => `<button type="button" class="chip" data-d="${n}">${l}</button>`).join('')}<button type="button" class="chip" data-d="">日付なし</button></div>
    <div class="grid2">
      <label class="fld"><span>担当</span><input type="text" name="assignee" value="${esc(x.assignee || '')}" autocomplete="off"></label>
      <label class="fld"><span>部屋（任意）</span><input type="text" name="room" value="${esc(x.room || '')}" inputmode="numeric" placeholder="例：716" autocomplete="off"></label>
    </div>
    <label class="fld"><span>メモ</span><textarea name="memo" rows="3">${esc(x.memo || '')}</textarea></label>
    <p class="muted small">日付なしのタスクは、最後に触ってから${IDLE_DAYS}日で「放置」として今日画面に出ます。</p>
    <p class="form-err" id="err" role="alert"></p>
    <div class="btn-col sticky-actions"><button type="submit" class="btn primary">${isNew ? '登録する' : '保存する'}</button>
      ${isNew ? '' : '<button type="button" class="btn danger-ghost" id="del">このタスクを削除…</button>'}</div>
  </form>
  ${isNew ? '' : `<section class="panel"><h2 class="panel-h">履歴</h2>${evList(Store.eventsFor(x.id))}<p class="muted small">取り込み元：${esc(x.source || '')}</p></section>`}`, { fab: false });
  const form = $('#tf');
  form.kind.onchange = () => {
    const fac = FACILITY_KINDS.includes(form.kind.value);
    form.pillar.disabled = fac;
    if (fac) form.pillar.value = 'facility';
    else if (form.pillar.value === 'facility' && x.pillar !== 'facility') form.pillar.value = 'other';
  };
  $$('#dq .chip').forEach((c) => (c.onclick = () => { form.due_date.value = c.dataset.d === '' ? '' : addDays(today(), +c.dataset.d); }));
  form.onsubmit = (e) => {
    e.preventDefault();
    const title = form.title.value.trim();
    const room = form.room.value.replace(/\D/g, '');
    if (!title) { $('#err').textContent = 'タイトルを入れてください'; form.title.focus(); return; }
    if (room && !ROOM_SET.has(room)) { $('#err').textContent = `部屋番号「${room}」はありません`; form.room.focus(); return; }
    const from = x.status;
    const to = form.status.value;
    Object.assign(x, { title, kind: form.kind.value, pillar: FACILITY_KINDS.includes(form.kind.value) ? 'facility' : form.pillar.value,
      due_date: form.due_date.value || null, assignee: form.assignee.value.trim(), room, memo: form.memo.value.trim(), last_touched_at: new Date().toISOString() });
    if (isNew) {
      x.status = to; if (to === 'done') x.done_at = new Date().toISOString();
      Store.upsert('tasks', x, { silent: true });
      Store.addEvent({ ref_type: 'task', ref_id: x.id, type: 'create', text: `登録（${KIND[x.kind]}）`, to }, { silent: true });
      Store.save();
      toast('登録しました'); location.replace('#/tasks');
      return;
    }
    Store.upsert('tasks', x, { silent: true });
    Store.addEvent({ ref_type: 'task', ref_id: x.id, type: 'edit', text: '内容を編集' }, { silent: true });
    Store.save();
    if (to !== from) setTaskStatus(x, to);
    toast('保存しました'); history.back();
  };
  const del = $('#del');
  if (del) del.onclick = async () => {
    if (await confirmBox({ title: `「${esc(x.title)}」を削除しますか`, body: 'タスクと履歴を消します。元に戻せません。<br>終わったタスクは「完了」にしてください。', ok: '削除する' })) {
      Store.remove('tasks', x.id); toast('削除しました'); go('#/tasks');
    }
  };
  return 'tasks';
});

/* ---------- S04 引き継ぎ ---------- */
let hoView = 'open';
route(/^#\/handovers$/, () => {
  topbar('引き継ぎ');
  const all = Store.all('handovers');
  const t = today();
  const list = all.filter((h) => h.status === hoView).sort((a, b) => hoView === 'open'
    ? (a.date || '9999').localeCompare(b.date || '9999') || (a.created_at || '').localeCompare(b.created_at || '')
    : (b.done_at || '').localeCompare(a.done_at || ''));
  setView(`<div class="seg-wrap"><div class="views" role="group" aria-label="表示">
      ${[['open', '未完了'], ['done', '完了']].map(([k, l]) => `<button type="button" class="chip view ${hoView === k ? 'on' : ''}" data-v="${k}" aria-pressed="${hoView === k}">${l}<span class="count">${all.filter((h) => h.status === k).length}</span></button>`).join('')}</div></div>
    <div class="rows">${list.length ? list.map((h) => {
      const dc = h.status === 'open' && h.date ? (h.date < t ? 'over' : h.date === t ? 'today' : '') : '';
      return `<a class="row is-${dc || 'plain'}" href="#/ho/${esc(h.id)}"><span class="row-main"><span class="row-name">${esc(h.title)}</span>
        <span class="row-sub">${fmtDate(h.date)}${h.from || h.to ? `・${esc(h.from || '?')} → ${esc(h.to || '?')}` : ''}${h.room ? '・#' + esc(h.room) : ''}</span></span>
        <span class="row-side">${h.status === 'open' && h.date ? `<span class="due ${dc}">${relDays(h.date)}</span>` : (h.done_at ? `<span class="due">完了 ${fmtDate(dayOfISO(h.done_at))}</span>` : '')}<span class="chev">›</span></span></a>`;
    }).join('') : `<p class="empty">${hoView === 'open' ? '未完了の引き継ぎはありません' : '完了した引き継ぎはありません'}</p>`}</div>`);
  $$('[data-v]').forEach((b) => (b.onclick = () => { hoView = b.dataset.v; refresh(); }));
  return 'handovers';
});
function setHoStatus(h, to) {
  const from = h.status;
  h.status = to; h.done_at = to === 'done' ? new Date().toISOString() : null;
  Store.upsert('handovers', h, { silent: true });
  Store.addEvent({ ref_type: 'handover', ref_id: h.id, type: 'status', from, to, text: to === 'done' ? '完了' : '再開' }, { silent: true });
  Store.save();
}
route(/^#\/(ho|ho-new)(?:\/([\w-]+))?$/, (mode, id) => {
  const isNew = mode === 'ho-new';
  const h = isNew ? { id: Store.uid(), title: '', memo: '', date: today(), from: '', to: '', room: '', status: 'open', done_at: null, source: 'アプリで登録' } : Store.get('handovers', id);
  if (!h) { topbar('見つかりません', { back: true }); setView('<p class="empty">この引き継ぎは見つかりません。</p>'); return 'handovers'; }
  topbar(isNew ? '引き継ぎを追加' : '引き継ぎ', { back: true });
  setView(`${!isNew ? `<div class="big-actions">${h.status === 'open'
      ? '<button type="button" class="btn primary big" id="hDone">完了にする</button>'
      : `<p class="alert info">完了（${fmtDateTime(h.done_at)}）</p><button type="button" class="btn big" id="hReopen">再開する</button>`}</div>` : ''}
    <form id="hf" class="form" novalidate>
    <label class="fld"><span>タイトル <b class="req">必須</b></span><input type="text" name="title" value="${esc(h.title)}" placeholder="例：#716 忘れ物クローク" autocomplete="off" ${isNew ? 'autofocus' : ''}></label>
    <label class="fld"><span>引き継ぎ日</span><input type="date" name="date" value="${esc(h.date || '')}"></label>
    <div class="grid2">
      <label class="fld"><span>引き継ぎ元</span><input type="text" name="from" value="${esc(h.from || '')}" autocomplete="off"></label>
      <label class="fld"><span>宛先</span><input type="text" name="to" value="${esc(h.to || '')}" autocomplete="off"></label>
    </div>
    <label class="fld"><span>部屋（任意）</span><input type="text" name="room" value="${esc(h.room || '')}" inputmode="numeric" placeholder="タイトルの #716 から自動で入ります" autocomplete="off"></label>
    <label class="fld"><span>メモ</span><textarea name="memo" rows="4">${esc(h.memo || '')}</textarea></label>
    <p class="form-err" id="err" role="alert"></p>
    <div class="btn-col sticky-actions"><button type="submit" class="btn ${isNew ? 'primary' : ''}">${isNew ? '登録する' : '保存する'}</button>
      ${isNew ? '' : '<button type="button" class="btn danger-ghost" id="del">この引き継ぎを削除…</button>'}</div>
  </form>
  ${isNew ? '' : `<section class="panel"><h2 class="panel-h">履歴</h2>${evList(Store.eventsFor(h.id))}<p class="muted small">取り込み元：${esc(h.source || '')}</p></section>`}`, { fab: false });
  const form = $('#hf');
  form.title.addEventListener('blur', () => { if (!form.room.value) { const r = roomFromTitle(form.title.value); if (r) form.room.value = r; } });
  form.onsubmit = (e) => {
    e.preventDefault();
    const title = form.title.value.trim();
    const room = form.room.value.replace(/\D/g, '') || roomFromTitle(title);
    if (!title) { $('#err').textContent = 'タイトルを入れてください'; form.title.focus(); return; }
    if (room && !ROOM_SET.has(room)) { $('#err').textContent = `部屋番号「${room}」はありません`; form.room.focus(); return; }
    Object.assign(h, { title, date: form.date.value || null, from: form.from.value.trim(), to: form.to.value.trim(), room, memo: form.memo.value.trim() });
    Store.upsert('handovers', h, { silent: true });
    Store.addEvent({ ref_type: 'handover', ref_id: h.id, type: isNew ? 'create' : 'edit', text: isNew ? '登録' : '内容を編集' }, { silent: true });
    Store.save();
    toast(isNew ? '登録しました' : '保存しました');
    if (isNew) { hoView = 'open'; location.replace('#/handovers'); } else history.back();
  };
  const dn = $('#hDone'); if (dn) dn.onclick = () => { setHoStatus(h, 'done'); toast('完了にしました'); history.length > 1 ? history.back() : go('#/handovers'); };
  const ro = $('#hReopen'); if (ro) ro.onclick = () => { setHoStatus(h, 'open'); toast('再開しました'); refresh(); };
  const del = $('#del');
  if (del) del.onclick = async () => {
    if (await confirmBox({ title: `「${esc(h.title)}」を削除しますか`, body: '引き継ぎと履歴を消します。元に戻せません。<br>済んだものは「完了にする」を使ってください。', ok: '削除する' })) {
      Store.remove('handovers', h.id); toast('削除しました'); go('#/handovers');
    }
  };
  return 'handovers';
});

/* ---------- S05 その他（棚卸し・アイデア・データ） ---------- */
const moreNav = (cur) => `<nav class="views more-nav" aria-label="その他">${[['stock', '棚卸し', '#/stock'], ['ideas', 'アイデア', '#/ideas'], ['data', 'データ', '#/data']].map(([k, l, h]) =>
  `<a class="chip view ${cur === k ? 'on' : ''}" href="${h}" ${cur === k ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;

let stockP = 'all';
route(/^#\/stock(?:\?p=(\w+))?$/, (p) => {
  if (p) { stockP = PILLAR[p] ? p : 'all'; history.replaceState(null, '', '#/stock'); }
  topbar('棚卸し');
  const items = agenda();
  const list = items.filter((i) => stockP === 'all' || i.pillar === stockP);
  const inv = Store.meta().lastInventoryAt;
  const stCount = STALE.slice().reverse().map((s) => [s, list.filter((i) => staleOf(i.age) === s).length]);
  setView(`${moreNav('stock')}
    <section class="panel"><p class="small">未完了すべて（タスク＋引き継ぎ＋赤部屋）を緊急度順に並べています。<br>
      最後の棚卸し：${inv ? fmtDateTime(inv) : 'まだありません'}</p>
      <button type="button" class="btn ${new Date().getDay() === 1 && dayOfISO(inv) !== today() ? 'primary' : 'ghost'}" id="invDone">棚卸しを見終えた（記録する）</button></section>
    <div class="views" role="group" aria-label="柱">${[{ key: 'all', label: 'すべて' }].concat(PILLARS).map((x) =>
      `<button type="button" class="chip view ${stockP === x.key ? 'on' : ''}" data-p="${x.key}" aria-pressed="${stockP === x.key}">${esc(x.label)}<span class="count">${items.filter((i) => x.key === 'all' || i.pillar === x.key).length}</span></button>`).join('')}</div>
    <p class="muted small stale-sum">${stCount.map(([s, n]) => `<span class="badge stale-${s.key}">${esc(s.label)} ${n}</span>`).join('')}<br>段階：0〜2日 新しい／3〜6日 放置／7〜13日 滞留／14日〜 長期滞留（赤部屋は開始日から）</p>
    <div class="rows">${list.length ? list.map((i) => itemRow(i, { stale: true })).join('') : '<p class="empty">未完了はありません</p>'}</div>`);
  $$('[data-p]').forEach((b) => (b.onclick = () => { stockP = b.dataset.p; refresh(); }));
  $('#invDone').onclick = () => { Store.setMeta('lastInventoryAt', new Date().toISOString()); toast('棚卸しを記録しました'); refresh(); };
  return 'more';
});

let ideaFilter = 'open';
route(/^#\/ideas$/, () => {
  topbar('アイデア');
  const all = Store.all('ideas');
  const CLOSED = ['dropped', 'done'];
  const fl = [{ key: 'open', label: '進行中' }].concat(IDEA_ST, [{ key: 'all', label: 'すべて' }]);
  const match = (i) => ideaFilter === 'all' || (ideaFilter === 'open' ? !CLOSED.includes(i.status) : i.status === ideaFilter);
  const list = all.filter(match).sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
  setView(`${moreNav('ideas')}
    <div class="views" role="group" aria-label="状態">${fl.map((s) => `<button type="button" class="chip view ${ideaFilter === s.key ? 'on' : ''}" data-f="${s.key}" aria-pressed="${ideaFilter === s.key}">${esc(s.label)}<span class="count">${all.filter((i) => s.key === 'all' || (s.key === 'open' ? !CLOSED.includes(i.status) : i.status === s.key)).length}</span></button>`).join('')}</div>
    <div class="rows">${list.length ? list.map((i) => `<a class="row" href="#/idea/${esc(i.id)}"><span class="row-main"><span class="row-name">${esc(i.title)}</span>
      <span class="row-sub"><span class="badge idea-${esc(i.status)}">${esc(IDEA_STL[i.status])}</span>${i.proposal ? '提案あり・' : ''}更新 ${fmtDate(dayOfISO(i.updated_at))}</span></span><span class="chev">›</span></a>`).join('')
      : '<p class="empty">アイデアはありません。右下の＋で追加できます。</p>'}</div>`);
  $$('[data-f]').forEach((b) => (b.onclick = () => { ideaFilter = b.dataset.f; refresh(); }));
  return 'more';
});

/* まろへの依頼文と、返ってきた提案の分解（design.md §7） */
const PROP_KEYS = [
  { key: 'steps', label: '手順', words: ['手順', 'やり方', 'ステップ'] },
  { key: 'effect', label: '効果', words: ['効果', 'メリット'] },
  { key: 'cost', label: '費用感', words: ['費用感', '費用', 'コスト'] },
  { key: 'next', label: '次アクション', words: ['次アクション', '次のアクション', '次の一手', 'ネクストアクション'] },
];
function requestText(i) {
  return `【アイデアの提案をお願いします】
タイトル：${i.title}
${i.body ? `内容：\n${i.body}\n` : ''}
次の4つの見出しで、具体的に提案してください。
【手順】
【効果】
【費用感】
【次アクション】`;
}
function parseProposal(text) {
  const words = PROP_KEYS.flatMap((p) => p.words.map((w) => [w, p.key])).sort((a, b) => b[0].length - a[0].length);
  const re = new RegExp(`^[\\s#*＊■□●○◆◇・\\-–—>｜|]*(?:\\d+[.．、)）]\\s*)?[【\\[［「]?(${words.map(([w]) => w).join('|')})(?:[】\\]］」]|[:：]|\\s|$)\\s*[:：]?\\s*(.*)$`);
  const out = {};
  let cur = null;
  String(text).split(/\r?\n/).forEach((line) => {
    const m = line.match(re);
    if (m) {
      cur = words.find(([w]) => w === m[1])[1];
      out[cur] = out[cur] || [];
      if (m[2].trim()) out[cur].push(m[2].trim());
    } else if (cur) out[cur].push(line);
  });
  const keys = Object.keys(out);
  const clean = (arr) => arr.join('\n').replace(/^\s+|\s+$/g, '');
  if (keys.length >= 2) return Object.fromEntries(PROP_KEYS.map((p) => [p.key, out[p.key] ? clean(out[p.key]) : '']));
  return { raw: String(text).trim() };
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; }
}

route(/^#\/(idea|idea-new)(?:\/([\w-]+))?$/, (mode, id) => {
  const isNew = mode === 'idea-new';
  const i = isNew ? { id: Store.uid(), title: '', body: '', status: 'memo', proposal: null, source: 'アプリで登録' } : Store.get('ideas', id);
  if (!i) { topbar('見つかりません', { back: true }); setView('<p class="empty">このアイデアは見つかりません。</p>'); return 'more'; }
  topbar(isNew ? 'アイデアを追加' : 'アイデア', { back: true });
  const pr = i.proposal;
  setView(`<form id="if" class="form" novalidate>
      <label class="fld"><span>タイトル <b class="req">必須</b></span><input type="text" name="title" value="${esc(i.title)}" autocomplete="off" ${isNew ? 'autofocus' : ''}></label>
      <label class="fld"><span>本文</span><textarea name="body" rows="4">${esc(i.body || '')}</textarea></label>
      <label class="fld"><span>状態</span><select name="status">${optsKV(IDEA_ST, i.status)}</select></label>
      <p class="form-err" id="err" role="alert"></p>
      <div class="btn-col"><button type="submit" class="btn ${isNew ? 'primary' : ''}">${isNew ? '登録する' : '保存する'}</button></div>
    </form>
    ${isNew ? '' : `
    <section class="panel next"><h2 class="panel-h">提案（まろに頼む）</h2>
      ${pr ? `<p class="muted small">${esc(pr.by || 'まろ')}・${fmtDateTime(pr.proposed_at)}</p>
        ${pr.raw ? `<p class="memo">${esc(pr.raw)}</p>` : `<dl>${PROP_KEYS.map((p) => `<div class="kv"><dt>${esc(p.label)}</dt><dd class="memo">${pr[p.key] ? esc(pr[p.key]) : '<span class="muted">—</span>'}</dd></div>`).join('')}</dl>`}` : '<p class="muted small">まだ提案はありません。</p>'}
      <ol class="steps small">
        <li>「依頼文をコピー」→ まろ（チャット）に貼る</li>
        <li>返ってきた提案を下に貼って「提案を保存」</li>
      </ol>
      <p class="muted small">依頼文にはタイトルと本文だけが入ります。お客様名・部屋番号は自動では入れません。</p>
      <div class="btn-col"><button type="button" class="btn primary" id="reqBtn">依頼文をコピー</button></div>
      <label class="fld" style="margin-top:12px"><span>提案を貼り付け</span><textarea id="propIn" rows="5" placeholder="【手順】…【効果】…【費用感】…【次アクション】…"></textarea></label>
      <div class="btn-col"><button type="button" class="btn" id="propSave">提案を保存${pr ? '（上書き）' : ''}</button></div>
    </section>
    <section class="panel"><h2 class="panel-h">履歴</h2>${evList(Store.eventsFor(i.id))}</section>
    <div class="btn-col"><button type="button" class="btn danger-ghost" id="del">このアイデアを削除…</button></div>`}`, { fab: false });
  const form = $('#if');
  form.onsubmit = (e) => {
    e.preventDefault();
    const title = form.title.value.trim();
    if (!title) { $('#err').textContent = 'タイトルを入れてください'; form.title.focus(); return; }
    const from = i.status;
    Object.assign(i, { title, body: form.body.value.trim(), status: form.status.value });
    Store.upsert('ideas', i, { silent: true });
    Store.addEvent({ ref_type: 'idea', ref_id: i.id, type: isNew ? 'create' : (from !== i.status ? 'status' : 'edit'),
      text: isNew ? '登録' : (from !== i.status ? `${IDEA_STL[from]} → ${IDEA_STL[i.status]}` : '内容を編集'), from: isNew ? null : from, to: i.status }, { silent: true });
    Store.save();
    toast(isNew ? '登録しました' : '保存しました');
    if (isNew) location.replace('#/idea/' + i.id); else refresh();
  };
  if (isNew) return 'more';
  $('#reqBtn').onclick = async () => {
    const txt = requestText(i);
    if (await copyText(txt)) { toast('依頼文をコピーしました。まろに貼ってください'); return; }
    openSheet('依頼文（長押しでコピー）', `<textarea id="reqTxt" rows="10" readonly>${esc(txt)}</textarea><p class="muted small">自動コピーできなかったので、全文を選んでコピーしてください。</p>
      <div class="btn-col"><button type="button" class="btn ghost" id="rc">閉じる</button></div>`, (root) => {
      const ta = $('#reqTxt', root); ta.focus(); ta.select();
      $('#rc', root).onclick = () => closeSheet();
    });
  };
  $('#propSave').onclick = () => {
    const txt = $('#propIn').value.trim();
    if (!txt) { toast('提案を貼り付けてください'); $('#propIn').focus(); return; }
    const parsed = parseProposal(txt);
    const from = i.status;
    i.proposal = Object.assign(parsed, { proposed_at: new Date().toISOString(), by: 'まろ' });
    if (['memo', 'proposed'].includes(i.status)) i.status = 'proposed';
    Store.upsert('ideas', i, { silent: true });
    Store.addEvent({ ref_type: 'idea', ref_id: i.id, type: 'proposal', text: parsed.raw ? '提案を保存（見出しで分けられず全文1欄）' : '提案を保存（4欄に分けて保存）', from, to: i.status }, { silent: true });
    Store.save();
    toast(parsed.raw ? '見出しで分けられなかったので全文を保存しました' : '提案を4欄に分けて保存しました');
    refresh();
  };
  $('#del').onclick = async () => {
    if (await confirmBox({ title: `「${esc(i.title)}」を削除しますか`, body: 'アイデアと提案・履歴を消します。元に戻せません。<br>やめる場合は状態を「見送り」にできます。', ok: '削除する' })) {
      Store.remove('ideas', i.id); toast('削除しました'); go('#/ideas');
    }
  };
  return 'more';
});

/* データ（CRMから流用：書き出し／取り込みプレビュー／消去） */
let pendingImport = null;
route(/^#\/data$/, () => {
  topbar('データ');
  const m = Store.meta();
  const last = m.lastBackupAt;
  const days = last ? Math.floor((Date.now() - new Date(last)) / 864e5) : null;
  const empty = Store.isEmpty();
  const canShare = !!(navigator.canShare && window.File && (() => { try { return navigator.canShare({ files: [new File(['{}'], 'a.json', { type: 'application/json' })] }); } catch (e) { return false; } })());
  const cnt = {
    rooms: `${blockedRecs().length}室 使用不可（記録${Store.all('rooms').length}件）`,
    tasks: `${Store.all('tasks').filter((x) => x.status !== 'done').length}件 未完了（全${Store.all('tasks').length}件）`,
    handovers: `${Store.all('handovers').filter((x) => x.status === 'open').length}件 未完了（全${Store.all('handovers').length}件）`,
    ideas: `全${Store.all('ideas').length}件`,
  };
  setView(`${moreNav('data')}
    ${empty ? `<section class="panel accent"><h2 class="panel-h">初期データを入れる</h2>
      <p>まろが用意した初期データ（JSON）を下の「取り込み」から選んでください。iPhoneでは<b>ホーム画面に追加したアプリの中で</b>取り込みます（Safariのタブとホーム画面アプリは保存場所が別です）。</p></section>` : ''}
    <section class="panel"><h2 class="panel-h">取り込み（初期データ・復元・差分）</h2>
      <label class="btn ${empty ? 'primary' : 'ghost'} file-btn">JSONファイルを選ぶ<input type="file" id="fileIn" accept="application/json,.json"></label>
      <p class="muted small">取り込む前に件数のプレビューが出ます。同じ id のものは更新日時の新しい方を残すので、何度取り込んでも重複しません。</p>
      <div id="preview"></div>
    </section>
    <section class="panel"><h2 class="panel-h">書き出し（バックアップ）</h2>
      <p class="${!empty && (days === null || days >= 7) ? 'tx-warn' : ''}">最終の書き出し：${last ? `${fmtDateTime(last)}（${days}日前）` : 'まだありません'}${!empty && (days === null || days >= 7) ? ' — 書き出してください' : ''}</p>
      <div class="btn-col">
        ${canShare ? '<button type="button" class="btn primary" id="shareBtn">書き出して保存先を選ぶ（ファイル・AirDrop）</button>' : ''}
        <button type="button" class="btn ${canShare ? 'ghost' : 'primary'}" id="dlBtn" ${empty ? 'disabled' : ''}>JSONファイルをダウンロード</button>
      </div>
      <p class="muted small">書き出したファイルにはホテルの業務データ（お客様名・部屋番号・スタッフ名）が入っています。iCloud Drive の自分だけのフォルダに保存し、<b>LINEやメールで送らないでください</b>。</p>
    </section>
    <section class="panel"><h2 class="panel-h">件数</h2>
      <table class="sum"><tbody>${Store.NAMES.map((c) => `<tr><th>${esc(Store.COLS[c].label)}</th><td>${esc(cnt[c])}</td></tr>`).join('')}</tbody></table>
      <p class="muted small">履歴：${Store.exportData().events.length}件／使用量：約${Math.round(Store.usageBytes() / 1024)}KB${m.lastImportAt ? `／最終取り込み：${fmtDateTime(m.lastImportAt)}` : ''}</p>
      <p class="muted small" id="persist"></p>
    </section>
    <section class="panel"><h2 class="panel-h">この端末のデータを消す</h2>
      <p class="muted small">機種変更などで不要になったときだけ使います。先に書き出してください。</p>
      <button type="button" class="btn danger-ghost" id="wipeBtn" ${empty ? 'disabled' : ''}>すべて消す…</button></section>
    <p class="muted small center">業務・部屋管理 v1.0 — データはこの端末の中だけに保存されます</p>`);
  const blobOf = () => new Blob([JSON.stringify(Store.exportData(), null, 1)], { type: 'application/json' });
  const fname = () => { const d = new Date(); return `sundays-backup-${ymd(d).replace(/-/g, '')}-${pad(d.getHours())}${pad(d.getMinutes())}.json`; };
  const download = (blob, name) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const done = () => { Store.markBackup(); toast('書き出しました'); refresh(); };
  $('#dlBtn').onclick = () => { download(blobOf(), fname()); done(); };
  const sb = $('#shareBtn');
  if (sb) sb.onclick = async () => {
    try { await navigator.share({ files: [new File([blobOf()], fname(), { type: 'application/json' })], title: '業務・部屋 バックアップ' }); done(); }
    catch (e) { if (e.name !== 'AbortError') toast('共有できませんでした。ダウンロードを使ってください'); }
  };
  $('#fileIn').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try { showPreview(JSON.parse(await file.text()), file.name); }
    catch (err) { $('#preview').innerHTML = `<div class="alert danger">読み込めませんでした：JSONの形式ではありません（${esc(err.message)}）</div>`; }
    e.target.value = '';
  };
  $('#wipeBtn').onclick = async () => {
    if (!(await confirmBox({ title: 'この端末のデータをすべて消しますか', body: '赤部屋・タスク・引き継ぎ・アイデアと履歴をすべて消します。<b>元に戻せません。</b>書き出したファイルがあれば取り込みで戻せます。', ok: 'すべて消す' }))) return;
    Store.wipe(); toast('消しました'); refresh();
  };
  Store.persist().then((ok) => { const el = $('#persist'); if (el) el.textContent = ok ? '保存領域：消されにくい設定（persist）が有効です' : '保存領域：ブラウザ任せ（ホーム画面に追加して使うと消えにくくなります）'; });
  return 'more';
});
function showPreview(obj, name) {
  const r = Store.previewImport(obj);
  const box = $('#preview');
  if (r.error) { box.innerHTML = `<div class="alert danger">取り込めません：${esc(r.error)}</div>`; return; }
  pendingImport = obj;
  const empty = Store.isEmpty();
  const blockedIn = (obj.rooms || []).filter((x) => x && mapVal(x.status, T_ROOM, 'blocked') === 'blocked').length;
  const badRooms = (obj.rooms || []).filter((x) => x && x.room != null && !ROOM_SET.has(String(x.room).trim())).length;
  box.innerHTML = `<div class="preview">
    <p><b>${esc(name)}</b>（${esc(obj.kind === 'seed' ? '初期データ' : obj.kind === 'backup' ? 'バックアップ' : '種類不明')}${obj.exported_at ? '・' + esc(fmtDateTime(obj.exported_at)) : ''}）</p>
    <div class="table-scroll"><table class="sum imp"><thead><tr><th></th><th>件数</th><th>追加</th><th>更新</th><th>同じ</th><th>端末が新</th></tr></thead><tbody>
      ${Store.NAMES.map((c) => { const x = r.cols[c]; return `<tr${x.invalid.length ? ' class="bad"' : ''}><th>${esc(Store.COLS[c].label)}</th><td>${x.total}</td><td>${x.add}</td><td>${x.update}</td><td>${x.same}</td><td>${x.older}</td></tr>`; }).join('')}
    </tbody></table></div>
    <p class="muted small">赤部屋のうち使用不可 ${blockedIn}室／履歴 ${r.events}件</p>
    ${r.invalid ? `<div class="alert danger small">読めない行（id か必須項目がない）${r.invalid}件は取り込みません：${Store.NAMES.filter((c) => r.cols[c].invalid.length).map((c) => `${esc(Store.COLS[c].label)} ${r.cols[c].invalid.slice(0, 6).join('、')}件目${r.cols[c].invalid.length > 6 ? ' ほか' : ''}`).join('／')}</div>` : ''}
    ${badRooms ? `<div class="alert warn small">部屋マスタにない部屋番号が${badRooms}件あります（取り込みますが、フロア図には出ません）。</div>` : ''}
    <div class="btn-col">
      <button type="button" class="btn primary" id="impMerge">${empty ? '取り込む' : '統合して取り込む（新しい方を残す）'}</button>
      ${empty ? '' : '<button type="button" class="btn danger-ghost" id="impReplace">端末のデータを全部置き換える…</button>'}
      <button type="button" class="btn ghost" id="impCancel">やめる</button>
    </div></div>`;
  $('#impCancel').onclick = () => { pendingImport = null; box.innerHTML = ''; };
  const finish = (msg) => { normalizeAll(); toast(msg); pendingImport = null; go('#/today'); };
  $('#impMerge').onclick = () => { if (Store.importData(pendingImport, 'merge')) finish('取り込みました'); };
  const rep = $('#impReplace');
  if (rep) rep.onclick = async () => {
    if (await confirmBox({ title: '全部置き換えますか', body: '今の端末のデータを消して、ファイルの内容に置き換えます。<b>元に戻せません。</b>', ok: '置き換える' })) {
      if (Store.importData(pendingImport, 'replace')) finish('置き換えました');
    }
  };
}

/* ---------- ＋ボタン（タブに応じて／長押しで4択） ---------- */
function addChooser() {
  openSheet('追加する', `<div class="btn-col">
    <button type="button" class="btn" data-a="task">タスクを追加</button>
    <button type="button" class="btn" data-a="ho">引き継ぎを追加</button>
    <button type="button" class="btn" data-a="room">赤部屋を登録</button>
    <button type="button" class="btn" data-a="idea">アイデアを追加</button></div>`, (root) => {
    $$('[data-a]', root).forEach((b) => (b.onclick = () => addAction(b.dataset.a)));
  });
}
function addAction(a) {
  if (a === 'room') { registerRoomSheet(); return; }
  closeSheet(true);
  if (a === 'task') go('#/task-new' + (currentTab === 'tasks' && taskUI.kind !== 'all' ? `?kind=${taskUI.kind}` : ''));
  else if (a === 'ho') go('#/ho-new');
  else if (a === 'idea') go('#/idea-new');
}
(function bindFab() {
  const fab = $('#fab');
  let timer = null; let fired = false;
  fab.addEventListener('pointerdown', () => { fired = false; timer = setTimeout(() => { fired = true; if (navigator.vibrate) navigator.vibrate(15); addChooser(); }, 550); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => fab.addEventListener(ev, () => clearTimeout(timer)));
  fab.addEventListener('contextmenu', (e) => e.preventDefault());
  fab.addEventListener('click', () => {
    if (fired) { fired = false; return; }
    const h = location.hash;
    if (currentTab === 'rooms') addAction('room');
    else if (currentTab === 'tasks') addAction('task');
    else if (currentTab === 'handovers') addAction('ho');
    else if (h.startsWith('#/ideas')) addAction('idea');
    else addChooser();
  });
})();
function fabLabel() {
  const h = location.hash;
  const l = currentTab === 'rooms' ? '赤部屋を登録' : currentTab === 'tasks' ? 'タスクを追加' : currentTab === 'handovers' ? '引き継ぎを追加' : h.startsWith('#/ideas') ? 'アイデアを追加' : '追加（4択）';
  $('#fab').setAttribute('aria-label', l + '（長押しで4択）');
}
window.addEventListener('hashchange', fabLabel);

/* ---------- 起動 ---------- */
(function boot() {
  const r = Store.load();
  if (!r.ok) toast(r.error);
  normalizeAll();
  Store.persist();
  render();
  fabLabel();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
  }
})();
