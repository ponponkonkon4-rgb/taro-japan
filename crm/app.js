/* 太郎JAPAN 営業台帳 — 画面（S01〜S06） */
'use strict';

/* ---------- 定数 ---------- */
const STAGES = [
  { key: 'candidate', label: '候補', next: 'LINE導線の確認' },
  { key: 'checked', label: '確認済み', next: 'フォロー' },
  { key: 'followed', label: 'フォロー済み', next: '個別提案の準備（主人判断）' },
  { key: 'dm_sent', label: 'DM送付済み', next: '返信の確認', days: 7 },
  { key: 'negotiating', label: '商談', next: '打ち合わせ日を決める' },
  { key: 'trial', label: '無料1週間', next: '継続の確認', days: 7 },
  { key: 'won', label: '契約', next: '運用開始' },
  { key: 'lost', label: '見送り', next: '' },
  { key: 'excluded', label: '除外', next: '' },
];
const STAGE = Object.fromEntries(STAGES.map((s, i) => [s.key, Object.assign({ idx: i }, s)]));
const PIPE = STAGES.slice(0, 7).map((s) => s.key);
const ACTIVE = ['candidate', 'checked', 'followed', 'dm_sent', 'negotiating', 'trial'];
const INDUSTRIES = ['宿泊', '飲食・小売', '体験・観光', '美容・健康', '医療・リハビリ', 'その他'];
const AREAS = ['名瀬', '笠利', '龍郷', '瀬戸内', '住用', '宇検・大和', '喜界島', '徳之島', '沖永良部島', '与論島', '加計呂麻', 'その他'];
const LINE_ST = ['未確認', '導線なし', '公式LINEあり', '休眠', '要確認'];
const FOLLOW_ST = ['未フォロー', 'リクエスト済み', 'フォロー済み'];
const REPLIES = ['未返信', '1 不必要', '2 相談したい', '3 試してみたい', '番号以外の返信'];
const LOST_REASONS = ['手が回らない', '既に公式LINEあり', '繁忙期', '費用', '個人的事情', 'その他'];
const TEMPLATES = ['型1', '型2', 'その他'];
const ATTACH = ['画像付き', '文章のみ'];
const FILTER_KEY = 'tjcrm.ui.list';

/* ---------- 小道具 ---------- */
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
const dayOf = (iso) => (iso ? String(iso).slice(0, 10) : '');
const WD = ['日', '月', '火', '水', '木', '金', '土'];
function fmtDate(s) {
  if (!s) return '';
  const d = new Date(String(s).slice(0, 10) + 'T00:00:00');
  if (isNaN(d)) return esc(s);
  const y = d.getFullYear() !== new Date().getFullYear() ? `${d.getFullYear()}/` : '';
  return `${y}${d.getMonth() + 1}/${d.getDate()}（${WD[d.getDay()]}）`;
}
function fmtDateTime(s) {
  if (!s) return '';
  const t = String(s).slice(11, 16);
  return fmtDate(s) + (t && t !== '12:00' ? ' ' + t : '');
}
function relDays(s) {
  if (!s) return '';
  const n = Math.round((new Date(s + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 864e5);
  if (n === 0) return '今日';
  if (n === 1) return '明日';
  if (n === -1) return '昨日';
  return n < 0 ? `${-n}日超過` : `${n}日後`;
}
const opts = (list, cur) => list.map((v) => `<option${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
const igUrl = (h) => 'https://www.instagram.com/' + encodeURIComponent(String(h).replace(/^@/, '')) + '/';

/* action: { label, run } を渡すと、トーストにボタン（例：取り消す）が付き、長めに出る */
function toast(msg, action) {
  const t = $('#toast');
  clearTimeout(toast._t); clearTimeout(toast._c);
  t.textContent = '';
  const s = document.createElement('span'); s.className = 'toast-msg'; s.textContent = msg; t.appendChild(s);
  if (action) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'toast-act'; b.textContent = action.label;
    b.onclick = () => { hideToast(); action.run(); };
    t.appendChild(b);
  }
  t.classList.toggle('has-act', !!action);
  t.classList.add('show');
  toast._t = setTimeout(hideToast, action ? 8000 : 2600);
}
function hideToast() {
  const t = $('#toast');
  clearTimeout(toast._t);
  t.classList.remove('show');
  // 見えなくなったボタンを押せない・フォーカスできないように中身を片づける
  toast._c = setTimeout(() => { if (!t.classList.contains('show')) { t.textContent = ''; t.classList.remove('has-act'); } }, 250);
}

/* ---------- 元に戻す（段階変更・DM記録・一括設定の押し間違いの救済） ----------
   操作の前に undoPoint で店の控えを取り、操作の後に offerUndo でトーストに「取り消す」を出す。
   取り消すと、控えの状態に戻し、その操作で付いた履歴だけを消す（手で消せるのは従来どおりメモだけ）。
   操作の後にその店がまた変わっていたら（メモ追加・編集など）、その店は戻さない。 */
function undoPoint(ids) {
  const list = [].concat(ids);
  return {
    snaps: list.map((id) => Store.get(id)).filter(Boolean).map((p) => JSON.parse(JSON.stringify(p))),
    evIds: new Set(Store.exportData().events.map((e) => e.id)),
  };
}
function offerUndo(point, msg) {
  if (!point || !point.snaps.length) { toast(msg); return; }
  const ids = new Set(point.snaps.map((s) => s.id));
  const stamps = {};
  point.snaps.forEach((s) => { const cur = Store.get(s.id); stamps[s.id] = cur ? cur.updated_at : null; });
  const added = Store.exportData().events.filter((e) => !point.evIds.has(e.id) && ids.has(e.prospect_id));
  toast(msg, { label: '取り消す', run: () => {
    const okSnaps = point.snaps.filter((s) => { const cur = Store.get(s.id); return cur && cur.updated_at === stamps[s.id]; });
    if (!okSnaps.length) { toast('その後に変更があったため取り消せませんでした'); return; }
    const okIds = new Set(okSnaps.map((s) => s.id));
    Store.restore(okSnaps, added.filter((e) => okIds.has(e.prospect_id)).map((e) => e.id));
    const skipped = point.snaps.length - okSnaps.length;
    toast(skipped ? `${okSnaps.length}件を取り消しました（その後に変更があった${skipped}件はそのまま）` : '取り消しました');
    rerender();
  } });
}

/* ---------- 下から出るシート・確認ダイアログ ---------- */
let sheetCloseCb = null;
let lastFocus = null;
let sheetState = 'closed'; // 'closed' | 'open' | 'closing'
let sheetGen = 0;
const reducedMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
function openSheet(title, html, onMount, onClose) {
  const sh = $('#sheet');
  const bd = $('#sheetBackdrop');
  sheetGen++;
  lastFocus = document.activeElement;
  $('#sheetTitle').textContent = title;
  $('#sheetBody').innerHTML = html;
  sh.inert = false;
  sh.classList.remove('dragging');
  sh.style.transform = '';
  sh.scrollTop = 0;
  const wasClosing = sheetState === 'closing';
  sh.hidden = false;
  bd.hidden = false;
  sheetState = 'open';
  // 閉じかけのシートは、今いる位置からそのまま戻す（途中で止めて向きを変えられる）
  if (wasClosing) { sh.classList.add('open'); bd.classList.add('open'); }
  else requestAnimationFrame(() => { if (sheetState === 'open') { sh.classList.add('open'); bd.classList.add('open'); } });
  sheetCloseCb = onClose || null;
  if (onMount) onMount($('#sheetBody'));
  const f = $('#sheetBody [autofocus]') || $('#sheetBody button:not(:disabled), #sheetBody input, #sheetBody select');
  if (f) f.focus({ preventScroll: true });
}
function closeSheet() {
  if (sheetState !== 'open') return;
  const sh = $('#sheet');
  const bd = $('#sheetBackdrop');
  sheetState = 'closing';
  const gen = sheetGen;
  sh.classList.remove('dragging');
  sh.style.transform = ''; // 指で下げた位置から、そのまま下へ抜ける
  sh.classList.remove('open');
  bd.classList.remove('open');
  sh.inert = true;
  const cb = sheetCloseCb; sheetCloseCb = null;
  if (cb) cb();
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
  const fin = () => {
    if (gen !== sheetGen || sheetState !== 'closing') return; // 閉じる途中で別のシートが開いた
    sheetState = 'closed';
    sh.hidden = true; bd.hidden = true; sh.inert = false;
    $('#sheetBody').innerHTML = '';
  };
  if (reducedMotion()) fin(); else setTimeout(fin, 240);
}
$('#sheetBackdrop').addEventListener('click', closeSheet);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

/* シートのつまみ・見出しを下へ引いて閉じる（指に1:1で追従、離した勢いで判定） */
(function sheetDrag() {
  const sh = $('#sheet');
  const head = $('#sheetHead');
  let y0 = null; let hist = []; let h = 0; let pid = null;
  const rubber = (o, d, c = 0.55) => (o * d * c) / (d + c * Math.abs(o));
  head.addEventListener('pointerdown', (e) => {
    if (sheetState !== 'open' || (e.pointerType === 'mouse' && e.button !== 0)) return;
    y0 = e.clientY; h = sh.offsetHeight; hist = [[e.clientY, e.timeStamp]]; pid = e.pointerId;
    head.setPointerCapture(pid);
    sh.classList.add('dragging');
  });
  head.addEventListener('pointermove', (e) => {
    if (y0 === null || e.pointerId !== pid) return;
    const dy = e.clientY - y0;
    const y = dy >= 0 ? dy : -rubber(-dy, h); // 上には少しだけ（ゴムのように）
    sh.style.transform = `translateY(${y}px)`;
    hist.push([e.clientY, e.timeStamp]);
    if (hist.length > 6) hist.shift();
  });
  const end = (e) => {
    if (y0 === null || e.pointerId !== pid) return;
    const dy = Math.max(0, e.clientY - y0);
    const a = hist[0]; const b = hist[hist.length - 1];
    const v = b && a && b[1] > a[1] ? ((b[0] - a[0]) / (b[1] - a[1])) * 1000 : 0; // px/s
    const d = 0.998;
    const projected = dy + ((v / 1000) * d) / (1 - d);
    y0 = null; pid = null;
    sh.classList.remove('dragging');
    if (e.type !== 'pointercancel' && dy > 4 && projected > h * 0.5) closeSheet();
    else sh.style.transform = ''; // 元の位置へ戻る
  };
  head.addEventListener('pointerup', end);
  head.addEventListener('pointercancel', end);
})();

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

/* ---------- データ操作（履歴の自動記録） ---------- */
function newProspect(fields) {
  return Object.assign({
    id: Store.uid(), name: '', instagram: '', industry: 'その他', industry_raw: '', area: 'その他', area_raw: '',
    line_status: '未確認', line_checked: false, line_checked_at: null, follow_status: '未フォロー', follow_date: null,
    stage: 'candidate', dm_sent_at: null, dm_template: null, dm_attach: null, reply: '未返信', reply_at: null,
    lost_reason: null, next_action_at: null, next_action: STAGE.candidate.next, reapproach_at: null,
    owner_name: '', memo: '', source: 'アプリで登録', created_at: null, updated_at: null,
  }, fields);
}
function setStage(p, to, extra = {}) {
  const from = p.stage;
  if (from === to && !Object.keys(extra).length) return;
  p.stage = to;
  const s = STAGE[to];
  if (to === 'lost' || to === 'excluded') {
    p.next_action_at = null;
    p.next_action = to === 'lost' ? (extra.reapproach_at ? '再営業の目安日に検討' : '') : '';
  } else if (from !== to) {
    p.next_action = s.next;
    p.next_action_at = s.days ? addDays(today(), s.days) : (to === 'won' ? today() : p.next_action_at);
  }
  Object.assign(p, extra);
  Store.upsert(p);
  if (from !== to) {
    Store.addEvent({ prospect_id: p.id, type: 'stage_change', from, to,
      text: `${STAGE[from] ? STAGE[from].label : from} → ${s.label}${extra.lost_reason ? `（${extra.lost_reason}）` : ''}` });
  }
}
function isOverdue(p) { return ACTIVE.includes(p.stage) && p.next_action_at && p.next_action_at < today(); }
function dueClass(p) {
  if (!p.next_action_at) return ACTIVE.includes(p.stage) ? 'none' : '';
  if (p.next_action_at < today()) return 'over';
  if (p.next_action_at === today()) return 'today';
  return '';
}

/* ---------- ルーター ---------- */
const routes = [];
const route = (re, fn) => routes.push([re, fn]);
let currentTab = 'today';
function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
function render() {
  closeSheet();
  const h = location.hash || '#/today';
  for (const [re, fn] of routes) {
    const m = h.match(re);
    if (m) {
      const tab = fn(...m.slice(1));
      if (tab) currentTab = tab;
      $$('.tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.tab === currentTab));
      if (a11yFocus) { $('#view').focus({ preventScroll: true }); }
      a11yFocus = true;
      return;
    }
  }
  go('#/today');
}
let a11yFocus = false;
/* 同じ画面を描き直す（スクロール位置はそのまま。操作のたびに先頭へ飛ばさない） */
function rerender() {
  const y = window.scrollY;
  a11yFocus = false;
  render();
  window.scrollTo(0, y);
}
window.addEventListener('hashchange', render);
$('#fab').addEventListener('click', () => go('#/new'));

function topbar(title, { back = false, right = '' } = {}) {
  $('#topbar').innerHTML = `
    ${back ? '<button type="button" class="icon-btn" id="backBtn" aria-label="戻る">‹</button>' : '<span class="brand" aria-hidden="true"><b>太郎</b>JAPAN</span>'}
    <h1>${esc(title)}</h1>
    <div class="tb-right">${right}</div>`;
  if (back) $('#backBtn').onclick = () => (history.length > 1 ? history.back() : go('#/today'));
}
function setView(html, { fab = true } = {}) {
  $('#view').innerHTML = html;
  $('#fab').hidden = !fab;
  window.scrollTo(0, 0);
}

/* ---------- 共通部品 ---------- */
function badge(stage) {
  const s = STAGE[stage] || { label: stage };
  return `<span class="badge st-${esc(stage)}">${esc(s.label)}</span>`;
}
function row(p, { showStage = true, sub = '' } = {}) {
  const dc = dueClass(p);
  const due = p.next_action_at ? `<span class="due ${dc}">${fmtDate(p.next_action_at)}・${relDays(p.next_action_at)}</span>`
    : (dc === 'none' ? '<span class="due none">予定なし</span>' : '');
  return `<a class="row ${dc ? 'is-' + dc : ''}" href="#/p/${esc(p.id)}">
    <span class="row-main">
      <span class="row-name">${esc(p.name)}</span>
      <span class="row-sub">${showStage ? badge(p.stage) : ''}${sub || esc(p.next_action || '')}</span>
    </span>
    <span class="row-side">${due}<span class="chev" aria-hidden="true">›</span></span>
  </a>`;
}
function backupBanner() {
  const last = Store.meta().lastBackupAt;
  if (!Store.all().length) return '';
  const days = last ? Math.floor((Date.now() - new Date(last)) / 864e5) : null;
  if (days !== null && days < 7) return '';
  return `<a class="alert warn banner" href="#/data">${last ? `最後の書き出しから${days}日たっています。` : 'まだ一度も書き出していません。'}<b>データを書き出す ›</b></a>`;
}

/* ---------- S01 今日 ---------- */
const openSections = { none: false };
route(/^#\/today$/, () => {
  topbar('今日', { right: `<span class="tb-date">${fmtDate(today())}</span>` });
  const ps = Store.all();
  if (!ps.length) {
    setView(`<div class="empty big">
      <p class="empty-title">まだ店が入っていません</p>
      <p>「データ」画面で初期データ（JSON）を取り込むか、右下の＋で店を登録してください。</p>
      <a class="btn primary" href="#/data">データ画面を開く</a></div>`);
    return 'today';
  }
  const t = today();
  const act = ps.filter((p) => ACTIVE.includes(p.stage) || p.stage === 'won');
  const over = act.filter((p) => p.next_action_at && p.next_action_at < t).sort((a, b) => a.next_action_at.localeCompare(b.next_action_at));
  const tod = act.filter((p) => p.next_action_at === t);
  const soon = act.filter((p) => p.next_action_at > t && p.next_action_at <= addDays(t, 7)).sort((a, b) => a.next_action_at.localeCompare(b.next_action_at));
  const reap = ps.filter((p) => p.reapproach_at && p.reapproach_at <= t && (p.stage === 'lost' || p.stage === 'excluded'));
  const reapSoon = ps.filter((p) => p.reapproach_at && p.reapproach_at > t && p.stage === 'lost').sort((a, b) => a.reapproach_at.localeCompare(b.reapproach_at));
  const none = ps.filter((p) => ACTIVE.includes(p.stage) && !p.next_action_at);
  const noneByStage = ACTIVE.map((k) => [k, none.filter((p) => p.stage === k).length]).filter(([, n]) => n);
  const sec = (key, title, cls, list, opt = {}) => {
    const n = list.length;
    const collapsed = opt.collapsible && !openSections[key];
    const limit = opt.limit || 50;
    return `<section class="sec ${cls}">
      <h2 class="sec-h">${opt.collapsible ? `<button type="button" class="sec-toggle" data-sec="${key}" aria-expanded="${!collapsed}">` : ''}
        <span class="dot"></span>${esc(title)}<span class="count">${n}</span>${opt.collapsible ? `<span class="caret">${collapsed ? '▸' : '▾'}</span></button>` : ''}</h2>
      ${opt.note ? `<p class="sec-note">${opt.note}</p>` : ''}${opt.action || ''}
      ${collapsed ? '' : (n ? `<div class="rows">${list.slice(0, limit).map((p) => row(p, opt.rowOpt)).join('')}</div>
        ${n > limit ? `<a class="more" href="${opt.moreHref || '#/list'}">残り${n - limit}件を一覧で見る ›</a>` : ''}` : `<p class="sec-empty">${opt.empty || 'ありません'}</p>`)}
    </section>`;
  };
  const counts = PIPE.map((k) => [k, ps.filter((p) => p.stage === k).length]);
  setView(`${backupBanner()}
    ${sec('over', '期限切れ', 'c-over', over, { empty: '期限切れはありません' })}
    ${sec('today', '今日', 'c-today', tod, { empty: '今日の予定はありません' })}
    ${reap.length ? sec('reap', '再営業の目安が来た店', 'c-reap', reap, { rowOpt: { sub: '' }, note: '主人の了承を得てから営業する（再営業台帳ルール）' }) : ''}
    ${sec('soon', 'この先7日', 'c-soon', soon, { empty: '7日以内の予定はありません' })}
    ${sec('none', '予定なし', 'c-none', none, {
      collapsible: true, limit: 30, moreHref: '#/list?view=nodate',
      note: '進行中なのに次回アクション日が空の店：' + noneByStage.map(([k, n]) => `${esc(STAGE[k].label)} ${n}`).join('・'),
      action: none.length ? '<button type="button" class="btn small ghost sec-act" id="bulkBtn">日付を一括で入れる…</button>' : '' })}
    ${reapSoon.length ? sec('reapsoon', '再営業の目安（先の予定）', 'c-reap', reapSoon, { collapsible: true, rowOpt: { sub: '' } }) : ''}
    <section class="sec"><h2 class="sec-h"><span class="dot"></span>段階の件数</h2>
      <div class="stat-grid">${counts.map(([k, n]) => `<a class="stat" href="#/pipeline/${k}"><span class="stat-n">${n}</span><span class="stat-l">${esc(STAGE[k].label)}</span></a>`).join('')}
      <a class="stat muted" href="#/list?view=closed"><span class="stat-n">${ps.filter((p) => p.stage === 'lost' || p.stage === 'excluded').length}</span><span class="stat-l">見送り・除外</span></a></div>
    </section>`);
  const bb = $('#bulkBtn'); if (bb) bb.onclick = () => bulkSheet();
  $$('.sec-toggle').forEach((b) => (b.onclick = () => { openSections[b.dataset.sec] = !openSections[b.dataset.sec]; rerender(); const t = $(`.sec-toggle[data-sec="${b.dataset.sec}"]`); if (t) t.focus({ preventScroll: true }); }));
  return 'today';
});

/* ---------- 「予定なし」への次回アクション日の一括設定 ----------
   段階ごとに「何日後から・何日間に分けるか」を決め、早くフォロー／DMした店から順に期間内へ均等に割り振る。
   設定 → 内容の確認（日付ごとの件数・店ごとの割り当て）→ 実行。実行直後はトーストの「取り消す」で戻せる。 */
const BULK_DEFAULT = { candidate: [1, 14], checked: [1, 14], followed: [1, 14], dm_sent: [1, 7], negotiating: [1, 3], trial: [1, 3] };
const BULK_ORDER_NOTE = { followed: 'フォローした日が古い順', dm_sent: 'DMを送った日が古い順' };
let bulkCfg = null;
function bulkTargets() { return Store.all().filter((p) => ACTIVE.includes(p.stage) && !p.next_action_at); }
function bulkOrderKey(p) {
  const v = p.stage === 'dm_sent' ? p.dm_sent_at : p.stage === 'followed' ? p.follow_date : p.created_at;
  return v ? String(v).slice(0, 10) : '9999';
}
const clampInt = (v, lo, hi, def) => { const n = parseInt(v, 10); return isNaN(n) ? def : Math.max(lo, Math.min(hi, n)); };
/* 割り当て案を作る（保存はしない）。戻り値：[{ p, k, date }] */
function bulkPlan(cfg, targets) {
  const plan = [];
  ACTIVE.forEach((k) => {
    const c = cfg[k];
    if (!c || !c.on) return;
    const list = targets.filter((p) => p.stage === k)
      .map((p, i) => [p, i]).sort((a, b) => bulkOrderKey(a[0]).localeCompare(bulkOrderKey(b[0])) || a[1] - b[1]).map(([p]) => p);
    list.forEach((p, i) => plan.push({ p, k, date: addDays(today(), c.start + Math.floor((i * c.span) / list.length)) }));
  });
  return plan;
}
function bulkSheet() {
  const targets = bulkTargets();
  if (!targets.length) { toast('予定なしの店はありません'); return; }
  const stages = ACTIVE.filter((k) => targets.some((p) => p.stage === k));
  if (!bulkCfg) bulkCfg = {};
  stages.forEach((k) => { if (!bulkCfg[k]) bulkCfg[k] = { on: true, start: BULK_DEFAULT[k][0], span: BULK_DEFAULT[k][1] }; });
  const cnt = (k) => targets.filter((p) => p.stage === k).length;
  const range = (k) => {
    const c = bulkCfg[k];
    const n = cnt(k);
    const days = Math.min(c.span, n);
    return `${fmtDate(addDays(today(), c.start))}〜${fmtDate(addDays(today(), c.start + c.span - 1))}・1日あたり約${Math.ceil(n / days)}件`;
  };
  openSheet('次回アクション日を一括で入れる', `
    <p class="muted small">進行中なのに次回アクション日が空の店（${targets.length}件）に、段階ごとに日付を入れます。${stages.map((k) => BULK_ORDER_NOTE[k] ? `${esc(STAGE[k].label)}は${BULK_ORDER_NOTE[k]}` : '').filter(Boolean).join('、')}に、期間の中で均等に割り振ります。<b>次の画面で内容を確かめてから</b>入れます。</p>
    ${stages.map((k) => `<fieldset class="bulk-st" data-k="${k}">
      <label class="check"><input type="checkbox" class="bk-on" ${bulkCfg[k].on ? 'checked' : ''}><span>${esc(STAGE[k].label)}</span><span class="count">${cnt(k)}件</span></label>
      <div class="grid2">
        <label class="fld"><span>何日後から</span><input type="number" class="bk-start" min="0" max="365" inputmode="numeric" value="${bulkCfg[k].start}"></label>
        <label class="fld"><span>何日間に分ける</span><input type="number" class="bk-span" min="1" max="365" inputmode="numeric" value="${bulkCfg[k].span}"></label>
      </div>
      <p class="muted small bk-sum">${range(k)}</p></fieldset>`).join('')}
    <div class="btn-col"><button type="button" class="btn primary" id="bkNext"></button><button type="button" class="btn ghost" id="bkCn">やめる</button></div>`, (root) => {
    const update = () => {
      let total = 0;
      $$('.bulk-st', root).forEach((fs) => {
        const k = fs.dataset.k;
        const c = bulkCfg[k];
        c.on = $('.bk-on', fs).checked;
        c.start = clampInt($('.bk-start', fs).value, 0, 365, c.start);
        c.span = clampInt($('.bk-span', fs).value, 1, 365, c.span);
        fs.classList.toggle('off', !c.on);
        $('.bk-sum', fs).textContent = c.on ? range(k) : '入れない';
        if (c.on) total += cnt(k);
      });
      const nx = $('#bkNext', root);
      nx.textContent = `内容を確認する（${total}件）`;
      nx.disabled = !total;
    };
    update();
    root.addEventListener('input', update);
    root.addEventListener('change', update);
    $('#bkCn', root).onclick = closeSheet;
    $('#bkNext', root).onclick = () => { update(); bulkConfirm(); };
  });
}
function bulkConfirm() {
  const targets = bulkTargets();
  const plan = bulkPlan(bulkCfg, targets);
  if (!plan.length) { bulkSheet(); return; }
  const byDate = {};
  plan.forEach(({ date, k }) => { (byDate[date] = byDate[date] || {})[k] = (byDate[date][k] || 0) + 1; });
  const stages = ACTIVE.filter((k) => plan.some((x) => x.k === k));
  const fillNext = plan.filter((x) => !x.p.next_action).length;
  openSheet('内容の確認', `
    <div class="alert info"><b>${plan.length}件</b>の店に次回アクション日を入れます。${fillNext ? `「次にやること」が空の${fillNext}件には段階の既定（例：${esc(STAGE[stages[0]].next)}）も入れます。` : ''}履歴には残りません。入れた直後なら「取り消す」で戻せます。</div>
    <h3 class="sub-h">段階ごと</h3>
    <table class="sum"><tbody>${stages.map((k) => { const xs = plan.filter((x) => x.k === k); return `<tr><th>${esc(STAGE[k].label)}</th><td>${xs.length}件</td><td class="bk-rng">${fmtDate(xs[0].date)}〜${fmtDate(xs[xs.length - 1].date)}</td></tr>`; }).join('')}</tbody></table>
    <h3 class="sub-h">日付ごとの件数</h3>
    <table class="sum bk-days"><tbody>${Object.keys(byDate).sort().map((d) => { const o = byDate[d]; const n = Object.values(o).reduce((a, b) => a + b, 0);
      return `<tr><th>${fmtDate(d)}</th><td>${n}件</td><td class="muted small">${stages.filter((k) => o[k]).map((k) => `${esc(STAGE[k].label)} ${o[k]}`).join('・')}</td></tr>`; }).join('')}</tbody></table>
    <h3 class="sub-h">店ごとの割り当て</h3>
    ${stages.map((k) => { const xs = plan.filter((x) => x.k === k); return `<details class="bk-det"><summary>${esc(STAGE[k].label)}（${xs.length}件）を見る</summary>
      <ol class="bk-list">${xs.map((x) => `<li><span>${fmtDate(x.date)}</span>${esc(x.p.name)}</li>`).join('')}</ol></details>`; }).join('')}
    <div class="btn-col"><button type="button" class="btn primary" id="bkGo">この内容で入れる（${plan.length}件）</button>
      <button type="button" class="btn ghost" id="bkBack">設定に戻る</button><button type="button" class="btn ghost" id="bkCn">やめる</button></div>`, (root) => {
    $('#bkBack', root).onclick = () => bulkSheet();
    $('#bkCn', root).onclick = closeSheet;
    $('#bkGo', root).onclick = () => {
      const live = plan.filter((x) => { const cur = Store.get(x.p.id); return cur && cur.stage === x.k && !cur.next_action_at; });
      const u = undoPoint(live.map((x) => x.p.id));
      const list = live.map(({ p, k, date }) => { const cur = Store.get(p.id); cur.next_action_at = date; if (!cur.next_action) cur.next_action = STAGE[k].next; return cur; });
      const n = Store.upsertMany(list);
      closeSheet();
      if (n) offerUndo(u, `${n}件に次回アクション日を入れました`);
      rerender();
    };
  });
}

/* ---------- S02 パイプライン ---------- */
let pipeStage = 'followed';
route(/^#\/pipeline(?:\/(\w+))?$/, (st) => {
  if (st && PIPE.includes(st)) pipeStage = st;
  topbar('パイプライン');
  const ps = Store.all();
  const cols = PIPE.map((k) => {
    const list = ps.filter((p) => p.stage === k).sort((a, b) => (a.next_action_at || '9999').localeCompare(b.next_action_at || '9999') || a.name.localeCompare(b.name, 'ja'));
    return { k, list };
  });
  setView(`<div class="stage-tabs" role="tablist">${cols.map(({ k, list }) =>
    `<button type="button" role="tab" class="stab" data-k="${k}" aria-selected="${k === pipeStage}">${esc(STAGE[k].label)}<span class="count">${list.length}</span></button>`).join('')}</div>
    <div class="cols" id="cols">${cols.map(({ k, list }) => `<section class="col" data-k="${k}" aria-label="${esc(STAGE[k].label)}">
      ${list.length ? list.map((p) => card(p)).join('') : `<p class="empty">「${esc(STAGE[k].label)}」の店はありません</p>`}</section>`).join('')}</div>
    <p class="hint">左右にスワイプで段階を切り替え。カードを長押し、または「›」で段階を変更。見送り・除外は「一覧・検索」の絞り込みで見られます。</p>`);
  const colsEl = $('#cols');
  const idx = PIPE.indexOf(pipeStage);
  requestAnimationFrame(() => { colsEl.scrollLeft = idx * colsEl.clientWidth; });
  let raf;
  let settle;
  let settledStage = pipeStage;
  // 列を切り替えたら、その列の先頭から見せる（前の列で下までスクロールしていても途中から始まらない）
  const toTopIfChanged = () => {
    if (pipeStage !== settledStage) {
      settledStage = pipeStage;
      if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
    }
  };
  colsEl.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    clearTimeout(settle);
    settle = setTimeout(toTopIfChanged, 140);
    raf = requestAnimationFrame(() => {
      const i = Math.round(colsEl.scrollLeft / colsEl.clientWidth);
      const k = PIPE[Math.max(0, Math.min(PIPE.length - 1, i))];
      if (k !== pipeStage) {
        pipeStage = k;
        $$('.stab').forEach((b) => b.setAttribute('aria-selected', b.dataset.k === k));
        const tab = $(`.stab[data-k="${k}"]`);
        const tabs = $('.stage-tabs');
        // scrollIntoView は画面全体の縦スクロールまで動かして先頭戻しと競合するので、タブ列だけを横に動かす
        if (tab && tabs) tabs.scrollTo({ left: tab.offsetLeft - (tabs.clientWidth - tab.offsetWidth) / 2, behavior: reducedMotion() ? 'auto' : 'smooth' });
        history.replaceState(null, '', '#/pipeline/' + k);
      }
    });
  }, { passive: true });
  $$('.stab').forEach((b) => (b.onclick = () => {
    if (b.dataset.k === pipeStage) return;
    pipeStage = b.dataset.k;
    colsEl.scrollTo({ left: PIPE.indexOf(pipeStage) * colsEl.clientWidth, behavior: 'smooth' });
  }));
  $$('.card').forEach(bindCard);
  return 'pipeline';
});
function card(p) {
  const dc = dueClass(p);
  return `<div class="card ${dc ? 'is-' + dc : ''}" data-id="${esc(p.id)}">
    <a class="card-main" href="#/p/${esc(p.id)}">
      <span class="card-name">${esc(p.name)}</span>
      <span class="card-sub">${esc(p.industry)}・${esc(p.area)}${p.instagram ? ` ・${esc(p.instagram)}` : ''}</span>
      <span class="card-due ${dc}">${p.next_action_at ? `${fmtDate(p.next_action_at)} ${relDays(p.next_action_at)}` : '予定なし'}${p.next_action ? `｜${esc(p.next_action)}` : ''}</span>
    </a>
    <button type="button" class="card-more" aria-label="${esc(p.name)}の段階を変更">›</button>
  </div>`;
}
function bindCard(el) {
  const id = el.dataset.id;
  el.querySelector('.card-more').onclick = () => stageSheet(Store.get(id), rerender);
  let timer = null; let sx = 0; let sy = 0; let fired = false;
  const main = el.querySelector('.card-main');
  main.addEventListener('pointerdown', (e) => {
    fired = false; sx = e.clientX; sy = e.clientY;
    el.classList.add('pressing'); // 押した瞬間から沈み始める＝長押しの予告
    timer = setTimeout(() => { fired = true; el.classList.remove('pressing'); if (navigator.vibrate) navigator.vibrate(15); stageSheet(Store.get(id), rerender); }, 550);
  });
  const cancel = () => { clearTimeout(timer); el.classList.remove('pressing'); };
  main.addEventListener('pointermove', (e) => { if (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8) cancel(); });
  main.addEventListener('pointerup', cancel);
  main.addEventListener('pointercancel', cancel);
  main.addEventListener('contextmenu', (e) => e.preventDefault());
  main.addEventListener('click', (e) => { if (fired) { e.preventDefault(); fired = false; } });
}

/* 段階変更シート（終了＝見送り・除外は理由つき） */
function stageSheet(p, after) {
  if (!p) return;
  const cur = STAGE[p.stage];
  const nextKey = PIPE[Math.min(PIPE.indexOf(p.stage) + 1, PIPE.length - 1)];
  openSheet(`段階を変更：${p.name}`, `
    <p class="muted">今：${badge(p.stage)}</p>
    <div class="stage-pick">${PIPE.map((k) => `<button type="button" class="btn ${k === nextKey && k !== p.stage ? 'primary' : 'ghost'}" data-k="${k}" ${k === p.stage ? 'disabled' : ''}${k === nextKey && k !== p.stage ? ' autofocus' : ''}>
      ${STAGE[k].idx + 1}. ${esc(STAGE[k].label)}${k === nextKey && k !== p.stage ? '（次へ）' : ''}</button>`).join('')}</div>
    <h3 class="sub-h">終了にする</h3>
    <div class="btn-row">
      <button type="button" class="btn ghost" data-close="lost" ${p.stage === 'lost' ? 'disabled' : ''}>見送り…</button>
      <button type="button" class="btn ghost" data-close="excluded" ${p.stage === 'excluded' ? 'disabled' : ''}>除外…</button>
    </div>`, (root) => {
    $$('[data-k]', root).forEach((b) => (b.onclick = () => {
      const u = undoPoint(p.id);
      setStage(p, b.dataset.k);
      closeSheet(); offerUndo(u, `「${STAGE[b.dataset.k].label}」に移しました`); after && after();
    }));
    root.querySelector('[data-close=lost]').onclick = () => lostSheet(p, after);
    root.querySelector('[data-close=excluded]').onclick = () => excludeSheet(p, after);
  });
  void cur;
}
function lostSheet(p, after, preset = {}, undo = null) {
  openSheet(`見送りにする：${p.name}`, `
    <label class="fld"><span>見送り理由</span><select id="lr">${opts(LOST_REASONS, preset.lost_reason || p.lost_reason || '手が回らない')}</select></label>
    <p class="muted small" id="lrNote">個人的な事情の中身はメモに残さず、分類だけにします。</p>
    <label class="fld"><span>再営業の目安日（任意）</span><input type="date" id="ra" value="${esc(p.reapproach_at || '')}"></label>
    <div class="quick">${[['1か月後', 30], ['3か月後', 91], ['半年後', 182]].map(([l, n]) => `<button type="button" class="chip" data-d="${n}">${l}</button>`).join('')}<button type="button" class="chip" data-d="">なし</button></div>
    <div class="btn-col"><button type="button" class="btn primary" id="ok">見送りにする</button><button type="button" class="btn ghost" id="cn">やめる</button></div>`, (root) => {
    $$('.quick .chip', root).forEach((c) => (c.onclick = () => { $('#ra', root).value = c.dataset.d ? addDays(today(), +c.dataset.d) : ''; }));
    $('#cn', root).onclick = closeSheet;
    $('#ok', root).onclick = () => {
      const ra = $('#ra', root).value || null;
      const u = undo || undoPoint(p.id);
      setStage(p, 'lost', Object.assign({}, preset, { lost_reason: $('#lr', root).value, reapproach_at: ra }));
      closeSheet(); offerUndo(u, '見送りにしました'); after && after();
    };
  });
}
function excludeSheet(p, after) {
  const reasons = ['公式LINEあり', '閉店', '休眠', '対象外', 'その他'];
  openSheet(`除外にする：${p.name}`, `
    <label class="fld"><span>除外の理由</span><select id="xr">${opts(reasons, p.line_status === '公式LINEあり' ? '公式LINEあり' : '対象外')}</select></label>
    <div class="btn-col"><button type="button" class="btn primary" id="ok">除外にする</button><button type="button" class="btn ghost" id="cn">やめる</button></div>`, (root) => {
    $('#cn', root).onclick = closeSheet;
    $('#ok', root).onclick = () => {
      const r = $('#xr', root).value;
      const u = undoPoint(p.id);
      const extra = {};
      if (r === '公式LINEあり') { extra.line_status = '公式LINEあり'; extra.line_checked = true; extra.line_checked_at = p.line_checked_at || today(); }
      if (r === '休眠') extra.line_status = p.line_status === '未確認' ? '休眠' : p.line_status;
      setStage(p, 'excluded', extra);
      Store.addEvent({ prospect_id: p.id, type: 'memo', text: `除外理由：${r}` });
      closeSheet(); offerUndo(u, '除外にしました'); after && after();
    };
  });
}

/* ---------- S03 一覧・検索 ---------- */
const FILTERS = [
  { key: 'stage', label: '段階', options: STAGES.map((s) => [s.key, s.label]) },
  { key: 'industry', label: '業種', options: INDUSTRIES.map((v) => [v, v]) },
  { key: 'area', label: 'エリア', options: AREAS.map((v) => [v, v]) },
  { key: 'reply', label: '返信', options: REPLIES.map((v) => [v, v]) },
  { key: 'line_status', label: '公式LINE', options: LINE_ST.map((v) => [v, v]) },
  { key: 'follow_status', label: 'フォロー', options: FOLLOW_ST.map((v) => [v, v]) },
];
const VIEWS = [
  { key: 'all', label: 'すべて', f: {} },
  { key: 'active', label: '進行中', f: { stage: ACTIVE } },
  { key: 'nodate', label: '予定なし', f: { stage: ACTIVE }, extra: (p) => !p.next_action_at },
  { key: 'week', label: '今週やる', f: {}, extra: (p) => ACTIVE.includes(p.stage) && p.next_action_at && p.next_action_at <= addDays(today(), 7) },
  { key: 'replied', label: '返信あり', f: { reply: REPLIES.slice(1) } },
  { key: 'closed', label: '見送り・除外', f: { stage: ['lost', 'excluded'] } },
];
function loadListState() {
  try { return Object.assign({ q: '', f: {}, sort: 'next', view: 'all' }, JSON.parse(localStorage.getItem(FILTER_KEY) || '{}')); }
  catch (e) { return { q: '', f: {}, sort: 'next', view: 'all' }; }
}
let listState = loadListState();
const saveListState = () => { try { localStorage.setItem(FILTER_KEY, JSON.stringify(listState)); } catch (e) { /* 無視 */ } };

route(/^#\/list(?:\?view=(\w+))?$/, (view) => {
  if (view && VIEWS.find((v) => v.key === view)) {
    const v = VIEWS.find((x) => x.key === view);
    listState = { q: '', f: JSON.parse(JSON.stringify(v.f)), sort: listState.sort, view: v.key };
    saveListState();
    history.replaceState(null, '', '#/list');
  }
  topbar('一覧・検索');
  setView(`<div class="search-wrap">
      <input type="search" id="q" placeholder="店名・@ハンドル・メモで検索" value="${esc(listState.q)}" aria-label="検索" enterkeyhint="search" autocomplete="off">
      <div class="views" role="group" aria-label="ビュー">${VIEWS.map((v) => `<button type="button" class="chip view ${listState.view === v.key ? 'on' : ''}" data-v="${v.key}">${esc(v.label)}</button>`).join('')}</div>
      <div class="filters" id="filters"></div>
      <div class="list-meta"><span id="cnt" aria-live="polite"></span>
        <label class="sort">並べ替え <select id="sort">${[['next', '次回アクション日'], ['updated', '更新日'], ['name', '店名']].map(([k, l]) => `<option value="${k}"${listState.sort === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
    </div>
    <div class="rows" id="rows"></div>`);
  const q = $('#q');
  let t;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { listState.q = q.value; saveListState(); drawList(); }, 120); });
  $('#sort').onchange = (e) => { listState.sort = e.target.value; saveListState(); drawList(); };
  $$('.view').forEach((b) => (b.onclick = () => {
    const v = VIEWS.find((x) => x.key === b.dataset.v);
    listState.view = v.key; listState.f = JSON.parse(JSON.stringify(v.f)); saveListState();
    $$('.view').forEach((x) => x.classList.toggle('on', x === b));
    drawFilters(); drawList();
  }));
  drawFilters(); drawList();
  return 'list';
});
function drawFilters() {
  $('#filters').innerHTML = FILTERS.map((f) => {
    const sel = listState.f[f.key] || [];
    const lbl = sel.length ? `${f.label}：${sel.length === 1 ? (f.options.find((o) => o[0] === sel[0]) || [0, sel[0]])[1] : sel.length + '件'}` : f.label;
    return `<button type="button" class="chip ${sel.length ? 'on' : ''}" data-f="${f.key}">${esc(lbl)} ▾</button>`;
  }).join('') + (Object.values(listState.f).some((v) => v && v.length) ? '<button type="button" class="chip clear" id="clr">条件を消す</button>' : '');
  $$('#filters [data-f]').forEach((b) => (b.onclick = () => filterSheet(FILTERS.find((f) => f.key === b.dataset.f))));
  const clr = $('#clr');
  if (clr) clr.onclick = () => { listState.f = {}; listState.view = 'all'; saveListState(); $$('.view').forEach((x) => x.classList.toggle('on', x.dataset.v === 'all')); drawFilters(); drawList(); };
}
/* 絞り込みを変えたとき：「予定なし」「今週やる」のように追加条件を持つビューは条件ごと残す（黙って外さない） */
function afterFilterChange() {
  const v = VIEWS.find((x) => x.key === listState.view);
  if (!(v && v.extra)) listState.view = '';
  saveListState();
  $$('.view').forEach((x) => x.classList.toggle('on', x.dataset.v === listState.view));
  drawFilters(); drawList();
}
function filterSheet(f) {
  const sel = new Set(listState.f[f.key] || []);
  // 件数は「この項目以外の条件・検索」を当てた残りで数える（押す前に結果の件数が分かる）
  const base = filtered(f.key);
  const label = (n) => `この条件で見る（${n}件）`;
  openSheet(`${f.label}で絞り込み`, `<div class="checks">${f.options.map(([v, l]) => {
    const n = base.filter((p) => p[f.key] === v).length;
    return `<label class="check${n ? '' : ' zero'}"><input type="checkbox" value="${esc(v)}" ${sel.has(v) ? 'checked' : ''}><span>${esc(l)}</span><span class="count">${n}</span></label>`;
  }).join('')}</div>
  <div class="btn-col"><button type="button" class="btn primary" id="ok">${label(0)}</button><button type="button" class="btn ghost" id="none">${esc(f.label)}の条件を外す</button></div>`, (root) => {
    const ok = $('#ok', root);
    const update = () => {
      const on = new Set($$('input:checked', root).map((i) => i.value));
      ok.textContent = label(on.size ? base.filter((p) => on.has(p[f.key])).length : base.length);
    };
    update();
    root.addEventListener('change', update);
    ok.onclick = () => {
      listState.f[f.key] = $$('input:checked', root).map((i) => i.value);
      closeSheet(); afterFilterChange();
    };
    $('#none', root).onclick = () => { delete listState.f[f.key]; closeSheet(); afterFilterChange(); };
  });
}
function filtered(skipKey) {
  const q = listState.q.trim().toLowerCase().replace(/^@/, '');
  const v = VIEWS.find((x) => x.key === listState.view);
  const memoHit = new Set();
  if (q) {
    // 履歴メモも検索対象
    const evs = Store.exportData().events;
    evs.forEach((e) => { if (e.type === 'memo' && String(e.text).toLowerCase().includes(q)) memoHit.add(e.prospect_id); });
  }
  return Store.all().filter((p) => {
    for (const [k, vals] of Object.entries(listState.f)) if (k !== skipKey && vals && vals.length && !vals.includes(p[k])) return false;
    if (v && v.extra && !v.extra(p)) return false;
    if (!q) return true;
    return [p.name, p.instagram, p.memo, p.next_action, p.area_raw, p.owner_name].some((s) => String(s || '').toLowerCase().includes(q)) || memoHit.has(p.id);
  });
}
function drawList() {
  if (!$('#rows')) return; // 検索の遅延処理が画面移動後に走った場合
  const list = filtered();
  const s = listState.sort;
  list.sort((a, b) => {
    if (s === 'name') return a.name.localeCompare(b.name, 'ja');
    if (s === 'updated') return (b.updated_at || '').localeCompare(a.updated_at || '');
    return (a.next_action_at || '9999').localeCompare(b.next_action_at || '9999') || a.name.localeCompare(b.name, 'ja');
  });
  $('#cnt').textContent = `${list.length}件 / 全${Store.all().length}件`;
  const LIMIT = 200;
  $('#rows').innerHTML = list.length
    ? list.slice(0, LIMIT).map((p) => row(p, { sub: `${esc(p.industry)}・${esc(p.area)}${p.instagram ? '・' + esc(p.instagram) : ''}` })).join('') +
      (list.length > LIMIT ? `<button type="button" class="more" id="moreRows">残り${list.length - LIMIT}件を表示</button>` : '')
    : `<p class="empty">条件に合う店はありません。${listState.q ? '検索語を短くするか、' : ''}絞り込みを外してみてください。</p>`;
  const m = $('#moreRows');
  if (m) m.onclick = () => { $('#rows').innerHTML = list.map((p) => row(p, { sub: `${esc(p.industry)}・${esc(p.area)}${p.instagram ? '・' + esc(p.instagram) : ''}` })).join(''); };
}

/* ---------- S04 店の詳細 ---------- */
route(/^#\/p\/([\w-]+)$/, (id) => {
  const p = Store.get(id);
  if (!p) { topbar('見つかりません', { back: true }); setView('<p class="empty">この店は見つかりません（削除された可能性があります）。</p>'); return null; }
  topbar(p.name, { back: true, right: `<a class="icon-btn txt" href="#/edit/${esc(p.id)}">編集</a>` });
  const dmDone = !!p.dm_sent_at;
  const lineOn = p.line_status === '公式LINEあり';
  const closed = p.stage === 'lost' || p.stage === 'excluded' || p.stage === 'won';
  const nextKey = PIPE[PIPE.indexOf(p.stage) + 1];
  const evs = Store.eventsFor(p.id);
  const kv = (k, v) => `<div class="kv"><dt>${esc(k)}</dt><dd>${v === '' || v == null ? '<span class="muted">—</span>' : v}</dd></div>`;
  setView(`
    <section class="hero">
      <div class="hero-top">${badge(p.stage)}${p.instagram ? `<a class="ig" href="${esc(igUrl(p.instagram))}" target="_blank" rel="noopener noreferrer">${esc(p.instagram)} ↗</a>` : '<span class="muted">Instagram未登録</span>'}</div>
      <p class="hero-sub">${esc(p.industry)}・${esc(p.area)}${p.area_raw && p.area_raw !== p.area ? `（${esc(p.area_raw)}）` : ''}</p>
    </section>
    ${lineOn && p.stage !== 'excluded' ? `<div class="alert danger">公式LINEがある店です。営業の対象外なので「除外」に移すことをおすすめします。<button type="button" class="btn small" id="toExclude">除外に移す</button></div>` : ''}
    ${dmDone ? `<div class="alert info">DM送付済み（${fmtDateTime(p.dm_sent_at)}）。<b>再送停止ルール</b>：主人が解除するまで再送しません。</div>` : ''}
    ${p.stage === 'lost' && p.reapproach_at ? `<div class="alert info">再営業の目安：${fmtDate(p.reapproach_at)}（${relDays(p.reapproach_at)}）</div>` : ''}
    <div class="big-actions">
      <button type="button" class="btn primary big" id="advance">${closed ? '段階を変更' : (nextKey ? `段階を進める<small>→ ${esc(STAGE[nextKey].label)}</small>` : '段階を変更')}</button>
      <button type="button" class="btn big ${dmDone ? 'ghost' : ''}" id="dm" ${lineOn ? 'disabled aria-disabled="true"' : ''}>DM送付を記録${lineOn ? '<small>公式LINEありのため不可</small>' : (dmDone ? '<small>送付済み</small>' : '')}</button>
      <button type="button" class="btn big" id="reply">返信を記録${p.reply !== '未返信' ? `<small>${esc(p.reply)}</small>` : ''}</button>
    </div>
    <section class="panel next">
      <h2 class="panel-h">次回アクション</h2>
      <label class="fld"><span>次にやること</span><input type="text" id="na" value="${esc(p.next_action || '')}" placeholder="例：フォロー／返信の確認"></label>
      <label class="fld"><span>次回アクション日 <b class="due ${dueClass(p)}">${p.next_action_at ? relDays(p.next_action_at) : '未設定'}</b></span><input type="date" id="nad" value="${esc(p.next_action_at || '')}"></label>
      <div class="quick">${[['今日', 0], ['3日後', 3], ['1週間後', 7], ['2週間後', 14]].map(([l, n]) => `<button type="button" class="chip" data-d="${n}">${l}</button>`).join('')}<button type="button" class="chip" data-d="">消す</button></div>
    </section>
    <section class="panel"><h2 class="panel-h">基本</h2><dl>
      ${kv('店名', esc(p.name))}${kv('Instagram', esc(p.instagram))}${kv('業種', esc(p.industry) + (p.industry_raw && p.industry_raw !== p.industry ? ` <span class="muted small">（元：${esc(p.industry_raw)}）</span>` : ''))}
      ${kv('エリア', esc(p.area) + (p.area_raw ? ` <span class="muted small">（${esc(p.area_raw)}）</span>` : ''))}${kv('代表者名', esc(p.owner_name))}</dl></section>
    <section class="panel"><h2 class="panel-h">確認状況</h2><dl>
      ${kv('公式LINE', `<span class="${lineOn ? 'tx-danger' : ''}">${esc(p.line_status)}</span>${p.line_checked ? ` <span class="muted small">確認済み ${fmtDate(p.line_checked_at)}</span>` : ' <span class="muted small">未確認</span>'}`)}
      ${kv('フォロー', esc(p.follow_status) + (p.follow_date ? ` <span class="muted small">${fmtDate(p.follow_date)}</span>` : ''))}</dl>
      <div class="quick">${p.follow_status !== 'フォロー済み' ? '<button type="button" class="chip" id="markFollow">フォロー済みにする</button>' : ''}${!p.line_checked ? '<button type="button" class="chip" id="markNoLine">LINE導線なしを確認した</button>' : ''}</div></section>
    <section class="panel"><h2 class="panel-h">DM</h2><dl>
      ${kv('送付日', fmtDateTime(p.dm_sent_at))}${kv('定型', esc(p.dm_template || ''))}${kv('添付', esc(p.dm_attach || ''))}</dl></section>
    <section class="panel"><h2 class="panel-h">返信・商談</h2><dl>
      ${kv('返信', esc(p.reply) + (p.reply_at ? ` <span class="muted small">${fmtDateTime(p.reply_at)}</span>` : ''))}${kv('見送り理由', esc(p.lost_reason || ''))}${kv('再営業の目安', p.reapproach_at ? fmtDate(p.reapproach_at) : '')}</dl></section>
    ${p.memo ? `<section class="panel"><h2 class="panel-h">メモ</h2><p class="memo">${esc(p.memo)}</p></section>` : ''}
    <section class="panel"><h2 class="panel-h">履歴</h2>
      <form id="memoForm" class="memo-form"><label class="fld"><span>メモを追加</span><textarea id="memoIn" rows="2" placeholder="電話した／訪問した など。個人的な事情の中身は書かない"></textarea></label>
      <button type="submit" class="btn">メモを残す</button></form>
      <ol class="timeline">${evs.map((e) => `<li class="ev ev-${esc(e.type)}"><span class="ev-at">${fmtDateTime(e.at)}</span><span class="ev-t">${esc(evLabel(e))}</span>
        ${e.type === 'memo' ? `<button type="button" class="ev-del" data-ev="${esc(e.id)}" aria-label="このメモを消す">消す</button>` : ''}</li>`).join('') || '<li class="muted">履歴はまだありません</li>'}</ol>
      <p class="muted small">取り込み元：${esc(p.source || '')}</p>
    </section>`, { fab: false }); // 詳細では＋（店を追加）は使わず、日付チップに重なるので出さない
  const refresh = rerender;
  $('#advance').onclick = () => stageSheet(p, refresh);
  $('#dm').onclick = () => dmFlow(p, refresh);
  $('#reply').onclick = () => replySheet(p, refresh);
  const te = $('#toExclude'); if (te) te.onclick = () => excludeSheet(p, refresh);
  const saveNext = () => {
    p.next_action = $('#na').value.trim();
    p.next_action_at = $('#nad').value || null;
    Store.upsert(p);
    toast('次回アクションを保存しました');
    refresh();
  };
  $('#na').addEventListener('change', saveNext);
  $('#nad').addEventListener('change', saveNext);
  $$('.next .quick .chip').forEach((c) => (c.onclick = () => { $('#nad').value = c.dataset.d === '' ? '' : addDays(today(), +c.dataset.d); saveNext(); }));
  const mf = $('#markFollow');
  if (mf) mf.onclick = () => {
    const u = undoPoint(p.id);
    p.follow_status = 'フォロー済み'; p.follow_date = today();
    Store.addEvent({ prospect_id: p.id, type: 'memo', text: 'フォロー済みにした' });
    if (['candidate', 'checked'].includes(p.stage) && p.line_status !== '公式LINEあり') setStage(p, 'followed'); else Store.upsert(p);
    offerUndo(u, 'フォロー済みにしました'); refresh();
  };
  const ml = $('#markNoLine');
  if (ml) ml.onclick = () => {
    const u = undoPoint(p.id);
    p.line_status = '導線なし'; p.line_checked = true; p.line_checked_at = today();
    Store.addEvent({ prospect_id: p.id, type: 'memo', text: '公式LINE導線なしを確認' });
    if (p.stage === 'candidate') setStage(p, 'checked'); else Store.upsert(p);
    offerUndo(u, 'LINE導線なしを記録しました'); refresh();
  };
  $('#memoForm').onsubmit = (e) => {
    e.preventDefault();
    const v = $('#memoIn').value.trim();
    if (!v) { $('#memoIn').focus(); return; }
    Store.addEvent({ prospect_id: p.id, type: 'memo', text: v });
    Store.upsert(p);
    toast('メモを残しました'); refresh();
  };
  $$('.ev-del').forEach((b) => (b.onclick = async () => {
    if (await confirmBox({ title: 'メモを消しますか', body: '消したメモは元に戻せません。', ok: '消す', tone: 'danger' })) {
      Store.removeEvent(b.dataset.ev); refresh();
    }
  }));
  return null;
});
function evLabel(e) {
  const map = { stage_change: '段階', dm_sent: 'DM', reply: '返信', memo: 'メモ', import: '取り込み' };
  return `${map[e.type] || e.type}｜${e.text || ''}`;
}

/* DM送付の記録（再送禁止・フォロー必須・公式LINEあり） */
async function dmFlow(p, after) {
  if (p.line_status === '公式LINEあり') { toast('公式LINEありの店にはDMを送りません'); return; }
  if (p.dm_sent_at) {
    const go2 = await confirmBox({
      title: 'この店には送付済みです',
      body: `<b>再送停止ルール</b>：一度送った事業者には、主人が解除するまで送りません。<br>前回：${fmtDateTime(p.dm_sent_at)}<br>主人が解除した場合だけ「それでも記録する」を押してください。`,
      ok: 'それでも記録する', cancel: '中止する（おすすめ）', tone: 'danger',
    });
    if (!go2) return;
  }
  const noFollow = p.follow_status !== 'フォロー済み';
  openSheet(`DM送付を記録：${p.name}`, `
    ${noFollow ? '<div class="alert warn"><b>フォロー済みが確認できていません。</b>DMはフォロー済みを確認できた店にだけ送るルールです。</div>' : ''}
    <p class="muted small">送信はアプリの外（Instagram）で行い、ここでは記録だけします。</p>
    <label class="fld"><span>送付日</span><input type="date" id="dd" value="${today()}"></label>
    <label class="fld"><span>定型</span><select id="dt">${opts(TEMPLATES, p.dm_template || '型1')}</select></label>
    <label class="fld"><span>添付</span><select id="da">${opts(ATTACH, p.dm_attach || '画像付き')}</select></label>
    <p class="muted small">記録すると段階が「DM送付済み」になり、次回アクション日が7日後（返信の確認）に入ります。</p>
    <div class="btn-col"><button type="button" class="btn primary" id="ok">記録する</button><button type="button" class="btn ghost" id="cn">やめる</button></div>`, (root) => {
    $('#cn', root).onclick = closeSheet;
    $('#ok', root).onclick = () => {
      const d = $('#dd', root).value || today();
      const u = undoPoint(p.id);
      const now = new Date();
      const at = d === today() ? localISO(now) : `${d}T12:00:00${localISO(now).slice(19)}`;
      p.dm_sent_at = at; p.dm_template = $('#dt', root).value; p.dm_attach = $('#da', root).value;
      Store.addEvent({ prospect_id: p.id, type: 'dm_sent', at, text: `DM送付 ${p.dm_template} ${p.dm_attach}${noFollow ? '（フォロー未確認のまま）' : ''}` });
      if (p.stage !== 'dm_sent' && !['lost', 'excluded', 'won', 'negotiating', 'trial'].includes(p.stage)) setStage(p, 'dm_sent');
      p.next_action = '返信の確認'; p.next_action_at = addDays(d, 7);
      Store.upsert(p);
      closeSheet(); offerUndo(u, 'DM送付を記録しました'); after && after();
    };
  });
}

/* 返信の記録（botは記録しない） */
function replySheet(p, after) {
  openSheet(`返信を記録：${p.name}`, `
    <div class="reply-pick">
      ${REPLIES.slice(1).map((r) => `<button type="button" class="btn ghost" data-r="${esc(r)}">${esc(r)}</button>`).join('')}
      <button type="button" class="btn ghost dim" data-r="bot">bot・自動応答</button>
    </div>
    <label class="fld"><span>返信日</span><input type="date" id="rd" value="${today()}"></label>
    <p class="muted small">1→見送り、2・3→商談への移動を提案します。bot の自動応答は記録しません。</p>`, (root) => {
    $$('[data-r]', root).forEach((b) => (b.onclick = () => {
      const r = b.dataset.r;
      if (r === 'bot') { closeSheet(); toast('bot の自動応答は記録しません（ルール）'); return; }
      const d = $('#rd', root).value || today();
      const u = undoPoint(p.id); // 返信の記録から、続けて行う段階変更までをまとめて取り消せるようにする
      p.reply = r; p.reply_at = d === today() ? localISO() : `${d}T12:00:00${localISO().slice(19)}`;
      Store.upsert(p);
      Store.addEvent({ prospect_id: p.id, type: 'reply', at: p.reply_at, text: `返信：${r}` });
      closeSheet();
      if (r.startsWith('1')) {
        lostSheet(p, after, { lost_reason: p.lost_reason || '手が回らない' }, u);
      } else if (r.startsWith('2') || r.startsWith('3')) {
        suggestNegotiation(p, after, `「${r}」の返信です。`, u);
      } else {
        openSheet(`返信の中身は？：${p.name}`, `<p>番号以外の返信です。前向きなら商談へ、断りなら見送りへ移します。</p>
          <div class="btn-col"><button type="button" class="btn primary" id="pos">前向き → 商談へ</button><button type="button" class="btn ghost" id="neg">断り → 見送りへ</button><button type="button" class="btn ghost" id="keep">段階はそのまま</button></div>`, (r2) => {
          $('#pos', r2).onclick = () => { setStage(p, 'negotiating'); closeSheet(); offerUndo(u, '商談に移しました'); after && after(); };
          $('#neg', r2).onclick = () => lostSheet(p, after, {}, u);
          $('#keep', r2).onclick = () => { closeSheet(); offerUndo(u, '返信を記録しました'); after && after(); };
        });
      }
    }));
  });
}
function suggestNegotiation(p, after, lead, undo = null) {
  openSheet(`商談に進めますか：${p.name}`, `<p>${esc(lead)}段階を「商談」に移し、打ち合わせ日を次回アクション日にします。</p>
    <label class="fld"><span>打ち合わせ日（任意）</span><input type="date" id="md"></label>
    <div class="btn-col"><button type="button" class="btn primary" id="ok">商談に移す</button><button type="button" class="btn ghost" id="cn">段階はそのまま</button></div>`, (root) => {
    $('#cn', root).onclick = () => { closeSheet(); if (undo) offerUndo(undo, '返信を記録しました'); after && after(); };
    $('#ok', root).onclick = () => {
      const md = $('#md', root).value;
      const u = undo || undoPoint(p.id);
      setStage(p, 'negotiating', md ? { next_action_at: md, next_action: '打ち合わせ' } : {});
      closeSheet(); offerUndo(u, '商談に移しました'); after && after();
    };
  });
}

/* ---------- S05 追加・編集 ---------- */
route(/^#\/(new|edit)(?:\/([\w-]+))?$/, (mode, id) => {
  const isNew = mode === 'new';
  const p = isNew ? newProspect({}) : Store.get(id);
  if (!p) { go('#/today'); return null; }
  topbar(isNew ? '店を追加' : '編集', { back: true });
  const f = (label, inner, hint = '') => `<label class="fld"><span>${label}</span>${inner}${hint ? `<small class="muted">${hint}</small>` : ''}</label>`;
  setView(`<form id="pf" class="form" novalidate>
    ${f('店名 <b class="req">必須</b>', `<input type="text" name="name" required value="${esc(p.name)}" autocomplete="off">`)}
    ${f('Instagram <b class="req">必須</b>', `<input type="text" name="instagram" required value="${esc(p.instagram)}" placeholder="@handle" autocapitalize="none" autocorrect="off" spellcheck="false" inputmode="url">`)}
    <div id="dup" aria-live="polite"></div>
    <div class="grid2">
      ${f('業種', `<select name="industry">${opts(INDUSTRIES, p.industry)}</select>`)}
      ${f('エリア', `<select name="area">${opts(AREAS, p.area)}</select>`)}
    </div>
    ${f('エリア（元の表記・自由）', `<input type="text" name="area_raw" value="${esc(p.area_raw)}" placeholder="例：瀬戸内町・嘉鉄">`)}
    <fieldset class="group"><legend>確認状況</legend>
      <div class="grid2">
        ${f('公式LINE', `<select name="line_status">${opts(LINE_ST, p.line_status)}</select>`)}
        ${f('LINE確認日', `<input type="date" name="line_checked_at" value="${esc(p.line_checked_at || '')}">`, '日付を入れると「確認済み」')}
        ${f('フォロー', `<select name="follow_status">${opts(FOLLOW_ST, p.follow_status)}</select>`)}
        ${f('フォロー日', `<input type="date" name="follow_date" value="${esc(p.follow_date || '')}">`)}
      </div></fieldset>
    <fieldset class="group"><legend>段階・次回</legend>
      ${f('段階', `<select name="stage">${STAGES.map((s) => `<option value="${s.key}"${s.key === p.stage ? ' selected' : ''}>${esc(s.label)}</option>`).join('')}</select>`, '段階の変更は履歴に残ります')}
      <div class="grid2">
        ${f('次回アクション日', `<input type="date" name="next_action_at" value="${esc(p.next_action_at || '')}">`)}
        ${f('再営業の目安', `<input type="date" name="reapproach_at" value="${esc(p.reapproach_at || '')}">`)}
      </div>
      ${f('次にやること', `<input type="text" name="next_action" value="${esc(p.next_action || '')}">`)}
    </fieldset>
    <fieldset class="group"><legend>DM・返信</legend>
      <div class="grid2">
        ${f('DM送付日', `<input type="date" name="dm_date" value="${esc(dayOf(p.dm_sent_at))}">`, 'DMの記録は詳細画面のボタンから')}
        ${f('定型', `<select name="dm_template"><option value="">—</option>${opts(TEMPLATES, p.dm_template)}</select>`)}
        ${f('添付', `<select name="dm_attach"><option value="">—</option>${opts(ATTACH, p.dm_attach)}</select>`)}
        ${f('返信', `<select name="reply">${opts(REPLIES, p.reply)}</select>`)}
        ${f('見送り理由', `<select name="lost_reason"><option value="">—</option>${opts(LOST_REASONS, p.lost_reason)}</select>`)}
      </div></fieldset>
    ${f('代表者名（公開情報のみ）', `<input type="text" name="owner_name" value="${esc(p.owner_name)}" autocomplete="off">`)}
    ${f('メモ', `<textarea name="memo" rows="3">${esc(p.memo)}</textarea>`, '個人的な事情の中身は書かず、見送り理由の分類だけにします')}
    <p class="form-err" id="err" role="alert"></p>
    <div class="btn-col sticky-actions"><button type="submit" class="btn primary">${isNew ? '登録する' : '保存する'}</button>
      ${isNew ? '' : '<button type="button" class="btn danger-ghost" id="del">この店を削除…</button>'}</div>
  </form>`, { fab: false });
  const form = $('#pf');
  const dupBox = $('#dup');
  const checkDup = () => {
    const h = Store.normHandle(form.instagram.value);
    const hit = h && Store.byHandle(h);
    if (hit && hit.id !== p.id) {
      dupBox.innerHTML = `<div class="alert warn">${esc(h)} は登録済みです：<b>${esc(hit.name)}</b>（${esc(STAGE[hit.stage].label)}）<a class="btn small" href="#/p/${esc(hit.id)}">この店を開く</a></div>`;
      return hit;
    }
    dupBox.innerHTML = '';
    return null;
  };
  form.instagram.addEventListener('input', checkDup);
  form.instagram.addEventListener('blur', () => { const h = Store.normHandle(form.instagram.value); if (h) form.instagram.value = h; checkDup(); });
  form.onsubmit = (e) => {
    e.preventDefault();
    const err = $('#err');
    const name = form.name.value.trim();
    const ig = Store.normHandle(form.instagram.value);
    if (!name) { err.textContent = '店名を入れてください'; form.name.focus(); return; }
    if (!ig) { err.textContent = 'Instagram のハンドル（@から始まる英数字）を入れてください'; form.instagram.focus(); return; }
    if (checkDup()) { err.textContent = '同じInstagramの店が登録済みです。上の「この店を開く」から開いてください'; return; }
    const fromStage = p.stage;
    const v = (n) => form[n].value;
    Object.assign(p, {
      name, instagram: ig, industry: v('industry'), area: v('area'), area_raw: v('area_raw').trim(),
      line_status: v('line_status'), line_checked_at: v('line_checked_at') || null, line_checked: !!v('line_checked_at'),
      follow_status: v('follow_status'), follow_date: v('follow_date') || null,
      next_action_at: v('next_action_at') || null, reapproach_at: v('reapproach_at') || null, next_action: v('next_action').trim(),
      dm_template: v('dm_template') || null, dm_attach: v('dm_attach') || null, reply: v('reply'), lost_reason: v('lost_reason') || null,
      owner_name: v('owner_name').trim(), memo: v('memo').trim(),
    });
    const dd = v('dm_date');
    if (dd !== dayOf(p.dm_sent_at)) {
      p.dm_sent_at = dd ? `${dd}T12:00:00${localISO().slice(19)}` : null;
      Store.addEvent({ prospect_id: p.id, type: 'memo', text: dd ? `DM送付日を ${dd} に修正` : 'DM送付日を消去' });
    }
    if (p.reply !== '未返信' && !p.reply_at) p.reply_at = localISO();
    const toStage = v('stage');
    Store.upsert(p);
    if (isNew) Store.addEvent({ prospect_id: p.id, type: 'memo', text: '新規登録' });
    if (toStage !== fromStage) {
      const keep = { next_action_at: p.next_action_at, next_action: p.next_action };
      p.stage = fromStage;
      setStage(p, toStage, keep); // フォームに入れた次回アクションを優先
    }
    toast(isNew ? '登録しました' : '保存しました');
    if (isNew) location.replace('#/p/' + p.id); else history.back();
  };
  const del = $('#del');
  if (del) del.onclick = async () => {
    if (await confirmBox({ title: `「${p.name}」を削除しますか`, body: '店と履歴をすべて消します。元に戻せません。<br>営業を止めるだけなら「見送り」か「除外」にしてください。', ok: '削除する', tone: 'danger' })) {
      Store.removeProspect(p.id); toast('削除しました'); go('#/list');
    }
  };
  return null;
});

/* ---------- S06 データ ---------- */
const SEED_URL = '../seed/crm-seed.json';
let pendingImport = null;
route(/^#\/data$/, () => {
  topbar('データ');
  const ps = Store.all();
  const m = Store.meta();
  const last = m.lastBackupAt;
  const days = last ? Math.floor((Date.now() - new Date(last)) / 864e5) : null;
  const canShare = !!(navigator.canShare && window.File && (() => { try { return navigator.canShare({ files: [new File(['{}'], 'a.json', { type: 'application/json' })] }); } catch (e) { return false; } })());
  setView(`
    ${!ps.length ? `<section class="panel accent"><h2 class="panel-h">初期データを入れる</h2>
      <p>最初に、初期データ（crm-seed.json）を取り込んでください。iPhoneでは<b>ホーム画面に追加したアプリの中で</b>取り込みます（Safariのタブとホーム画面アプリは保存場所が別です）。</p>
      <button type="button" class="btn primary" id="seedBtn" hidden>同じフォルダの初期データを読み込む</button></section>` : ''}
    <section class="panel"><h2 class="panel-h">書き出し（バックアップ）</h2>
      <p class="${days === null || days >= 7 ? 'tx-warn' : ''}">最終の書き出し：${last ? `${fmtDateTime(localISO(new Date(last)))}（${days}日前）` : 'まだありません'}${days === null || days >= 7 ? ' — 書き出してください' : ''}</p>
      <div class="btn-col">
        ${canShare ? '<button type="button" class="btn primary" id="shareBtn">書き出して保存先を選ぶ（ファイル・AirDrop）</button>' : ''}
        <button type="button" class="btn ${canShare ? 'ghost' : 'primary'}" id="dlBtn">JSONファイルをダウンロード</button>
        <button type="button" class="btn ghost" id="csvBtn">CSVで書き出す（表計算用）</button>
      </div>
      <p class="muted small">書き出したファイルには営業データ（代表者名を含む）が入っています。iCloud Drive の自分だけのフォルダなど、人に見えない場所に保存してください。</p>
    </section>
    <section class="panel"><h2 class="panel-h">取り込み（復元・初期投入）</h2>
      <label class="btn ghost file-btn">JSONファイルを選ぶ<input type="file" id="fileIn" accept="application/json,.json"></label>
      <div id="preview"></div>
    </section>
    <section class="panel"><h2 class="panel-h">段階の件数</h2>
      <table class="sum"><tbody>${STAGES.map((s) => `<tr><th>${esc(s.label)}</th><td>${ps.filter((p) => p.stage === s.key).length}</td></tr>`).join('')}
      <tr class="total"><th>合計</th><td>${ps.length}</td></tr></tbody></table>
      <p class="muted small">DM送付日あり：${ps.filter((p) => p.dm_sent_at).length}件／履歴：${Store.exportData().events.length}件／使用量：約${Math.round(Store.usageBytes() / 1024)}KB</p>
      <p class="muted small" id="persist"></p>
    </section>
    <section class="panel"><h2 class="panel-h">この端末のデータを消す</h2>
      <p class="muted small">機種変更などで不要になったときだけ使います。先に書き出してください。</p>
      <button type="button" class="btn danger-ghost" id="wipeBtn" ${ps.length ? '' : 'disabled'}>すべて消す…</button></section>
    <p class="muted small center">太郎JAPAN 営業台帳 v1.2 —データはこの端末の中だけに保存されます</p>`);
  const blobOf = () => new Blob([JSON.stringify(Store.exportData(), null, 1)], { type: 'application/json' });
  const fname = (ext) => { const d = new Date(); return `tj-crm-backup-${ymd(d).replace(/-/g, '')}-${pad(d.getHours())}${pad(d.getMinutes())}.${ext}`; };
  const download = (blob, name) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const done = () => { Store.markBackup(); toast('書き出しました'); a11yFocus = false; render(); };
  $('#dlBtn').onclick = () => { download(blobOf(), fname('json')); done(); };
  const sb = $('#shareBtn');
  if (sb) sb.onclick = async () => {
    try { await navigator.share({ files: [new File([blobOf()], fname('json'), { type: 'application/json' })], title: '営業台帳バックアップ' }); done(); }
    catch (e) { if (e.name !== 'AbortError') toast('共有できませんでした。ダウンロードを使ってください'); }
  };
  $('#csvBtn').onclick = () => {
    const cols = ['name', 'instagram', 'stage', 'industry', 'area', 'area_raw', 'line_status', 'follow_status', 'follow_date', 'dm_sent_at', 'dm_template', 'dm_attach', 'reply', 'reply_at', 'lost_reason', 'next_action_at', 'next_action', 'reapproach_at', 'owner_name', 'memo', 'updated_at'];
    const q = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const lines = [cols.join(',')].concat(Store.all().map((p) => cols.map((c) => q(c === 'stage' ? STAGE[p.stage].label : p[c])).join(',')));
    download(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' }), fname('csv'));
    toast('CSVを書き出しました（バックアップにはJSONを使ってください）');
  };
  $('#fileIn').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try { showPreview(JSON.parse(await file.text()), file.name); }
    catch (err) { $('#preview').innerHTML = `<div class="alert danger">読み込めませんでした：JSONの形式ではありません（${esc(err.message)}）</div>`; }
    e.target.value = '';
  };
  const seedBtn = $('#seedBtn');
  if (seedBtn) {
    fetch(SEED_URL, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (d && d.prospects) { seedBtn.hidden = false; seedBtn.onclick = () => showPreview(d, 'crm-seed.json'); }
    }).catch(() => {});
  }
  $('#wipeBtn').onclick = async () => {
    if (!(await confirmBox({ title: 'この端末のデータをすべて消しますか', body: `店${ps.length}件と履歴をすべて消します。<b>元に戻せません。</b>書き出したファイルがあれば取り込みで戻せます。`, ok: 'すべて消す', tone: 'danger' }))) return;
    Store.wipe(); toast('消しました'); a11yFocus = false; render();
  };
  Store.persist().then((ok) => { const el = $('#persist'); if (el) el.textContent = ok ? '保存領域：消されにくい設定（persist）が有効です' : '保存領域：ブラウザ任せ（ホーム画面に追加して使うと消えにくくなります）'; });
  return 'data';
});
function showPreview(obj, name) {
  const r = Store.previewImport(obj);
  const box = $('#preview');
  if (r.error) { box.innerHTML = `<div class="alert danger">取り込めません：${esc(r.error)}</div>`; return; }
  pendingImport = obj;
  const empty = !Store.all().length;
  const st = {};
  obj.prospects.forEach((p) => { st[p.stage] = (st[p.stage] || 0) + 1; });
  box.innerHTML = `<div class="preview">
    <p><b>${esc(name)}</b>（${esc(obj.kind === 'seed' ? '初期データ' : 'バックアップ')}・${esc(fmtDateTime(obj.exported_at))}）</p>
    <table class="sum"><tbody>
      <tr><th>店の件数</th><td>${r.total}</td></tr><tr><th>新しく追加</th><td>${r.add}</td></tr>
      <tr><th>更新（ファイルの方が新しい）</th><td>${r.update}</td></tr><tr><th>変更なし</th><td>${r.same}</td></tr>
      <tr><th>端末の方が新しい（そのまま）</th><td>${r.older}</td></tr><tr><th>履歴</th><td>${r.events}</td></tr>
      ${r.invalid.length ? `<tr class="bad"><th>読めない行（取り込まない）</th><td>${r.invalid.length}（${r.invalid.slice(0, 8).join('、')}行目${r.invalid.length > 8 ? ' ほか' : ''}）</td></tr>` : ''}
    </tbody></table>
    <p class="muted small">段階：${STAGES.filter((s) => st[s.key]).map((s) => `${esc(s.label)} ${st[s.key]}`).join('・')}</p>
    <div class="btn-col">
      <button type="button" class="btn primary" id="impMerge">${empty ? '取り込む' : '統合して取り込む（新しい方を残す）'}</button>
      ${empty ? '' : '<button type="button" class="btn danger-ghost" id="impReplace">端末のデータを全部置き換える…</button>'}
      <button type="button" class="btn ghost" id="impCancel">やめる</button>
    </div></div>`;
  $('#impCancel').onclick = () => { pendingImport = null; box.innerHTML = ''; };
  $('#impMerge').onclick = () => {
    if (Store.importData(pendingImport, 'merge')) { toast('取り込みました'); pendingImport = null; go('#/today'); }
  };
  const rep = $('#impReplace');
  if (rep) rep.onclick = async () => {
    if (await confirmBox({ title: '全部置き換えますか', body: `今の端末のデータ（店${Store.all().length}件）を消して、ファイルの内容（${r.total}件）に置き換えます。<b>元に戻せません。</b>`, ok: '置き換える', tone: 'danger' })) {
      if (Store.importData(pendingImport, 'replace')) { toast('置き換えました'); pendingImport = null; go('#/today'); }
    }
  };
}

/* ---------- 起動 ---------- */
(function boot() {
  const r = Store.load();
  if (!r.ok) toast(r.error);
  Store.persist();
  render();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
  }
})();
