'use strict';
/* まろと宅建勉強 — Webアプリ版（taro-japan.com/study/ が正） */
const PAYMENT_LINK_URL = 'https://buy.stripe.com/test_00wfZa3ua6Et3P397DbfO00';
const STORE_KEY = 'maroStudyV1';
const GOALS = { '宅建': 120, 'AIパスポート': 60 }; // 分/日（AIパスポート＝AI勉強）

/* ---------- 保存 ---------- */
function loadStore() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    return { records: s.records || {}, member: s.member || { active: false, since: null }, wrong: s.wrong || {} };
  } catch { return { records: {}, member: { active: false, since: null }, wrong: {} }; }
}
let store = loadStore();
function saveStore() { localStorage.setItem(STORE_KEY, JSON.stringify(store)); }

/* ---------- ユーティリティ ---------- */
const $view = document.getElementById('view');
const $crumb = document.getElementById('breadcrumb');
const todayKey = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2400); }
function fmtMin(sec) { const m = Math.round(sec / 60); if (m < 60) return m + '分'; return Math.floor(m / 60) + '時間' + (m % 60 ? (m % 60) + '分' : ''); }
function shuffle(a) { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; }

/* ---------- 学習時間の計測 ---------- */
let session = null; // {subject, start}
function startSession(subject) {
  endSession();
  session = { subject, start: Date.now() };
}
function endSession() {
  if (!session) return;
  const sec = Math.floor((Date.now() - session.start) / 1000);
  if (sec >= 10) {
    const k = todayKey();
    store.records[k] = store.records[k] || {};
    store.records[k][session.subject] = (store.records[k][session.subject] || 0) + sec;
    saveStore();
  }
  session = null;
}
window.addEventListener('beforeunload', endSession);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') endSession(); });

/* ---------- 問題データ ---------- */
let DATA = null; // {takken:[], ai:[], student:[]}
async function loadData() {
  const [t, a, s] = await Promise.all([
    fetch('data/questions.json').then(r => r.json()),
    fetch('data/questions-ai-passport.json').then(r => r.json()),
    fetch('data/questions-student.json').then(r => r.json()),
  ]);
  DATA = { takken: t, ai: a, student: s };
}
const TAKKEN_FIELDS = ['宅建業法', '権利関係', '法令上の制限', '税・その他'];
const STUDENT_SUBJECTS = ['英語', '数学', '国語', '理科', '社会'];

/* ---------- 画面遷移 ---------- */
let currentTab = 'learn';
function setTab(tab) {
  if (tab !== 'listen') stopAudio(false);
  if (tab !== currentTab) endSession();
  currentTab = tab;
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  if (tab === 'learn') renderLearn();
  else if (tab === 'listen') renderListen();
  else renderCalendar();
  window.scrollTo(0, 0);
}
document.querySelectorAll('.tabbar button').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));

/* ---------- パンくず ---------- */
function setCrumb(items) { // items: [{label, level}] 最後が現在地
  if (!items) { $crumb.className = 'breadcrumb'; $crumb.innerHTML = ''; return; }
  $crumb.className = 'breadcrumb show';
  $crumb.innerHTML = items.map((it, i) =>
    (i ? '<span class="sep">›</span>' : '') +
    `<button type="button" class="${i === items.length - 1 ? 'current' : ''}" data-crumb="${it.level}">${esc(it.label)}</button>`
  ).join('');
  $crumb.querySelectorAll('button').forEach(b => b.addEventListener('click', () => gotoLevel(b.dataset.crumb)));
}
function gotoLevel(level) {
  if (learn.level === 'quiz' && level !== 'quiz') endSession();
  if (level === 'cat') learn.level = 'cat';
  else if (level === 'subject') learn.level = 'subject';
  else if (level === 'field') learn.level = 'field';
  renderLearn();
}

/* ---------- 学ぶ？ ---------- */
let learn = { level: 'cat', cat: null, subject: null, field: null };
let quiz = null; // {key, subjectLabel, queue:[{q, idx}], pos, answered, correct, streak, bestStreak}

function crumbForLearn() {
  const items = [{ label: '学ぶ', level: 'cat' }];
  if (learn.cat) items.push({ label: learn.cat, level: 'subject' });
  if (learn.subject && learn.level !== 'subject') items.push({ label: learn.subject, level: learn.subject === '宅建' ? 'field' : 'quiz' });
  if (learn.level === 'quiz' && learn.subject === '宅建' && learn.field) items.push({ label: learn.field, level: 'quiz' });
  else if (learn.level === 'quiz') items.push({ label: '問題', level: 'quiz' });
  return items;
}

function renderLearn() {
  setCrumb(crumbForLearn());
  if (learn.level === 'cat') {
    $view.innerHTML = `
      <h1 class="page-title">だれが学ぶ？</h1>
      <p class="page-sub">カテゴリを選んでね</p>
      <button class="big-btn" data-cat="大人">大人<small>資格の勉強（宅建・AIパスポート）</small></button>
      <button class="big-btn" data-cat="学生">学生<small>学校のテスト勉強（英語・数学・国語・理科・社会）</small></button>`;
    $view.querySelectorAll('[data-cat]').forEach(b => b.addEventListener('click', () => {
      learn.cat = b.dataset.cat; learn.subject = null; learn.field = null; learn.level = 'subject'; renderLearn();
    }));
  } else if (learn.level === 'subject') {
    const subs = learn.cat === '大人'
      ? [{ name: '宅建', note: '全30問・分野別に学べます' }, { name: 'AIパスポート', note: '生成AIパスポート・全20問' }]
      : STUDENT_SUBJECTS.map(s => ({ name: s, note: '基礎・全6問' }));
    $view.innerHTML = `
      <h1 class="page-title">科目を選んでね</h1>
      <p class="page-sub">${esc(learn.cat)}の科目</p>
      ${subs.map(s => `<button class="big-btn" data-sub="${esc(s.name)}">${esc(s.name)}<small>${esc(s.note)}</small></button>`).join('')}`;
    $view.querySelectorAll('[data-sub]').forEach(b => b.addEventListener('click', () => {
      learn.subject = b.dataset.sub;
      if (learn.subject === '宅建') { learn.level = 'field'; renderLearn(); }
      else startQuizFor(learn.subject);
    }));
  } else if (learn.level === 'field') {
    $view.innerHTML = `
      <h1 class="page-title">宅建の分野を選んでね</h1>
      <p class="page-sub">分野ごとに集中して学べます</p>
      ${TAKKEN_FIELDS.map(f => {
        const n = DATA.takken.filter(q => q.tag === f).length;
        return `<button class="big-btn" data-field="${esc(f)}">${esc(f)}<small>全${n}問</small></button>`;
      }).join('')}
      <button class="big-btn primary" data-field="__all">全分野ミックス<small>全30問から出題</small></button>`;
    $view.querySelectorAll('[data-field]').forEach(b => b.addEventListener('click', () => {
      learn.field = b.dataset.field === '__all' ? '全分野ミックス' : b.dataset.field;
      startQuizFor('宅建', learn.field);
    }));
  } else if (learn.level === 'quiz') {
    renderQuiz();
  }
}

function buildQueue(key, items) {
  const wrongSet = new Set(store.wrong[key] || []);
  const wrongIdx = shuffle(items.map((q, i) => i).filter(i => wrongSet.has(i)));
  const restIdx = shuffle(items.map((q, i) => i).filter(i => !wrongSet.has(i)));
  return wrongIdx.concat(restIdx).map(i => ({ q: items[i], idx: i }));
}

function startQuizFor(subject, field) {
  let items, key;
  if (subject === '宅建') {
    items = field && field !== '全分野ミックス' ? DATA.takken.filter(q => q.tag === field) : DATA.takken;
    key = '宅建:' + (field || '全分野ミックス');
    // 宅建の分野フィルタ時は元のindexを保持するため、全体配列から引く
    if (field && field !== '全分野ミックス') {
      const all = DATA.takken;
      const idxs = shuffle(all.map((q, i) => i).filter(i => all[i].tag === field));
      const wrongSet = new Set(store.wrong['宅建:all'] || []);
      idxs.sort((a, b) => (wrongSet.has(b) ? 1 : 0) - (wrongSet.has(a) ? 1 : 0));
      quiz = { key: '宅建:all', subjectLabel: '宅建', queue: idxs.map(i => ({ q: all[i], idx: i })), pos: 0, answered: 0, correct: 0, streak: 0, picked: null };
      learn.level = 'quiz'; startSession('宅建'); renderLearn(); return;
    }
    key = '宅建:all';
    quiz = { key, subjectLabel: '宅建', queue: buildQueue(key, DATA.takken), pos: 0, answered: 0, correct: 0, streak: 0, picked: null };
  } else if (subject === 'AIパスポート') {
    key = 'AIパスポート';
    quiz = { key, subjectLabel: 'AIパスポート', queue: buildQueue(key, DATA.ai), pos: 0, answered: 0, correct: 0, streak: 0, picked: null };
  } else {
    key = '学生:' + subject;
    const items = DATA.student.filter(q => q.subject === subject);
    const base = DATA.student;
    const idxs = base.map((q, i) => i).filter(i => base[i].subject === subject);
    const wrongSet = new Set(store.wrong[key] || []);
    const w = shuffle(idxs.filter(i => wrongSet.has(i)));
    const r = shuffle(idxs.filter(i => !wrongSet.has(i)));
    quiz = { key, subjectLabel: subject, queue: w.concat(r).map(i => ({ q: base[i], idx: i })), pos: 0, answered: 0, correct: 0, streak: 0, picked: null };
    void items;
  }
  learn.level = 'quiz';
  startSession(subject === 'AIパスポート' ? 'AIパスポート' : subject);
  renderLearn();
}

function renderQuiz() {
  if (!quiz || quiz.pos >= quiz.queue.length) {
    $view.innerHTML = `
      <div class="card" style="text-align:center; padding:30px 18px;">
        <div style="font-size:44px;">🌸</div>
        <h1 class="page-title">おつかれさま！</h1>
        <p class="page-sub">${quiz ? quiz.queue.length : 0}問ぜんぶ解きました</p>
        <p>正解 ${quiz ? quiz.correct : 0} / ${quiz ? quiz.answered : 0}問</p>
        <button class="big-btn primary" id="againBtn">もう一度<small>間違えた問題から優先で出ます</small></button>
        <button class="big-btn" id="backBtn">科目を選びなおす</button>
      </div>`;
    endSession();
    document.getElementById('againBtn').addEventListener('click', () => startQuizFor(quiz.subjectLabel, learn.subject === '宅建' ? learn.field : undefined));
    document.getElementById('backBtn').addEventListener('click', () => { learn.level = 'subject'; renderLearn(); });
    return;
  }
  const cur = quiz.queue[quiz.pos];
  const q = cur.q;
  const rate = quiz.answered ? Math.round(quiz.correct / quiz.answered * 100) : 100;
  const picked = quiz.picked;
  $view.innerHTML = `
    <div class="stats-bar">
      <div class="stat"><b>${rate}%</b><span>正答率</span></div>
      <div class="stat"><b>${quiz.answered}</b><span>解いた数</span></div>
      <div class="stat"><b>${quiz.streak}</b><span>連続正解</span></div>
    </div>
    <div class="card">
      <p class="page-sub" style="margin-bottom:6px;">${esc(quiz.subjectLabel)} ・ ${quiz.pos + 1} / ${quiz.queue.length}問目</p>
      <p class="q-text">${esc(q.q)}</p>
      <div id="choices">
        ${q.c.map((c, i) => {
          let cls = 'choice-btn';
          if (picked !== null && picked !== undefined) {
            if (i === q.a) cls += ' correct';
            else if (i === picked) cls += ' wrong';
          }
          return `<button type="button" class="${cls}" data-choice="${i}" ${picked !== null && picked !== undefined ? 'disabled' : ''}>${esc(c)}</button>`;
        }).join('')}
      </div>
      <div id="explainBox"></div>
    </div>
    <button class="big-btn" id="quitBtn">ここまでにする<small>学習時間が記録されます</small></button>`;
  document.getElementById('quitBtn').addEventListener('click', () => { endSession(); learn.level = learn.subject === '宅建' ? 'field' : 'subject'; renderLearn(); });
  if (picked === null || picked === undefined) {
    $view.querySelectorAll('[data-choice]').forEach(b => b.addEventListener('click', () => answer(Number(b.dataset.choice))));
  } else {
    showExplain(q, picked);
  }
}

function answer(i) {
  const cur = quiz.queue[quiz.pos];
  const q = cur.q;
  quiz.picked = i;
  quiz.answered++;
  const isOk = i === q.a;
  const wrongArr = store.wrong[quiz.key] || [];
  if (isOk) {
    quiz.correct++; quiz.streak++;
    store.wrong[quiz.key] = wrongArr.filter(x => x !== cur.idx);
  } else {
    quiz.streak = 0;
    if (!wrongArr.includes(cur.idx)) wrongArr.push(cur.idx);
    store.wrong[quiz.key] = wrongArr;
  }
  saveStore();
  renderQuiz();
}

function showExplain(q, picked) {
  const box = document.getElementById('explainBox');
  if (!box) return;
  const isOk = picked === q.a;
  box.innerHTML = `
    <div class="explain">
      <div class="verdict ${isOk ? 'ok' : 'ng'}">${isOk ? '正解！' : 'ざんねん… 正解は「' + esc(q.c[q.a]) + '」'}</div>
      <div>${esc(q.e)}</div>
    </div>
    <button class="big-btn primary" id="nextBtn" style="margin-top:14px;">${quiz.pos + 1 >= quiz.queue.length ? '結果を見る' : '次の問題へ'}</button>`;
  document.getElementById('nextBtn').addEventListener('click', () => { quiz.pos++; quiz.picked = null; renderQuiz(); });
}

/* ---------- 移動中（音声） ---------- */
const audioEl = new Audio();
audioEl.preload = 'auto';
let listen = { idx: 0, playing: false, phase: 'idle', timer: null };
function pad2(n) { return String(n).padStart(2, '0'); }
function renderListen() {
  setCrumb(null);
  $view.innerHTML = `
    <h1 class="page-title">移動中</h1>
    <p class="page-sub">宅建30問を、まろの声で聞き流し（問題 → 3秒 → 答え・解説）</p>
    <div class="card audio-hero">
      <div class="now" id="listenNow">問題 ${listen.idx + 1} / 30</div>
      <div class="phase" id="listenPhase">${listen.playing ? (listen.phase === 'q' ? '問題を再生中…' : listen.phase === 'wait' ? '考えてみてね…' : '答え・解説を再生中…') : '再生ボタンを押してね'}</div>
      <button class="play-btn" id="playBtn" aria-label="再生">${listen.playing ? '❚❚' : '▶'}</button>
      <button class="stop-btn" id="stopBtn">■ 止める</button>
      <p class="progress-note">聞いている間、学習時間（宅建）が自動で記録されます</p>
    </div>`;
  document.getElementById('playBtn').addEventListener('click', () => { listen.playing ? pauseAudio() : playCurrent(); });
  document.getElementById('stopBtn').addEventListener('click', () => stopAudio(true));
}
function updateListenUI() {
  const now = document.getElementById('listenNow');
  const ph = document.getElementById('listenPhase');
  const pb = document.getElementById('playBtn');
  if (!now) return;
  now.textContent = `問題 ${listen.idx + 1} / 30`;
  ph.textContent = listen.playing ? (listen.phase === 'q' ? '問題を再生中…' : listen.phase === 'wait' ? '考えてみてね…' : '答え・解説を再生中…') : '一時停止中';
  pb.textContent = listen.playing ? '❚❚' : '▶';
}
function playCurrent() {
  if (!session) startSession('宅建');
  listen.playing = true; listen.phase = 'q';
  audioEl.src = `audio/q${pad2(listen.idx + 1)}.mp3`;
  audioEl.play().catch(() => {});
  updateListenUI();
}
function pauseAudio() {
  listen.playing = false;
  audioEl.pause();
  if (listen.timer) { clearTimeout(listen.timer); listen.timer = null; }
  updateListenUI();
}
function stopAudio(record) {
  listen.playing = false; listen.phase = 'idle';
  audioEl.pause(); audioEl.currentTime = 0;
  if (listen.timer) { clearTimeout(listen.timer); listen.timer = null; }
  if (record) { endSession(); toast('学習時間を記録しました'); }
  if (currentTab === 'listen') updateListenUI();
}
audioEl.addEventListener('ended', () => {
  if (!listen.playing) return;
  if (listen.phase === 'q') {
    listen.phase = 'wait'; updateListenUI();
    listen.timer = setTimeout(() => {
      if (!listen.playing) return;
      listen.phase = 'e';
      audioEl.src = `audio/e${pad2(listen.idx + 1)}.mp3`;
      audioEl.play().catch(() => {});
      updateListenUI();
    }, 3000);
  } else if (listen.phase === 'e') {
    listen.idx = (listen.idx + 1) % 30;
    listen.timer = setTimeout(() => { if (listen.playing) playCurrent(); }, 700);
    updateListenUI();
  }
});
if ('mediaSession' in navigator) {
  try { navigator.mediaSession.metadata = new MediaMetadata({ title: 'まろと宅建勉強・聞き流し', artist: 'まろ（Enishi）', album: '宅建 一問一答' }); } catch {}
}

/* ---------- カレンダー ---------- */
let calCursor = (() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; })();
let calSelected = todayKey();
function renderCalendar() {
  setCrumb(null);
  const { y, m } = calCursor;
  const first = new Date(y, m, 1);
  const startDow = first.getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const tk = todayKey();
  let cells = '';
  ['日', '月', '火', '水', '木', '金', '土'].forEach(d => { cells += `<div class="dow">${d}</div>`; });
  for (let i = 0; i < startDow; i++) cells += '<div class="cal-cell empty"></div>';
  for (let d = 1; d <= days; d++) {
    const k = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    const rec = store.records[k] || {};
    const total = Object.values(rec).reduce((a, b) => a + b, 0);
    cells += `<button type="button" class="cal-cell ${k === tk ? 'today' : ''} ${k === calSelected ? 'selected' : ''}" data-day="${k}"><span class="d">${d}</span>${total ? `<span class="m">${fmtMin(total)}</span>` : ''}</button>`;
  }
  const todayRec = store.records[tk] || {};
  const goalsHtml = Object.entries(GOALS).map(([sub, goal]) => {
    const done = Math.floor((todayRec[sub] || 0) / 60);
    const pct = Math.min(100, Math.round(done / goal * 100));
    const label = sub === 'AIパスポート' ? 'AI勉強（AIパスポート）' : sub;
    return `<div class="goal"><div class="goal-row"><span>${esc(label)}</span><span>${done} / ${goal}分</span></div><div class="bar"><i style="width:${pct}%"></i></div></div>`;
  }).join('');
  const selRec = store.records[calSelected] || {};
  const selRows = Object.entries(selRec).filter(([, v]) => v > 0)
    .map(([s, v]) => `<div class="row"><span>${esc(s)}</span><b>${fmtMin(v)}</b></div>`).join('');
  const badge = store.member.active ? `<div style="margin-bottom:12px;"><span class="member-badge">${badgeInfo().emoji} ${esc(badgeInfo().name)}メンバー</span></div>` : '';
  $view.innerHTML = `
    <h1 class="page-title">カレンダー</h1>
    ${badge}
    <div class="card">
      <h2 style="font-size:16px; margin:0 0 10px;">今日の目標</h2>
      ${goalsHtml}
    </div>
    <div class="card">
      <div class="cal-head">
        <button class="cal-nav" id="calPrev" aria-label="前の月">‹</button>
        <h2>${y}年${m + 1}月</h2>
        <button class="cal-nav" id="calNext" aria-label="次の月">›</button>
      </div>
      <div class="cal-grid">${cells}</div>
    </div>
    <div class="card day-detail">
      <h2 style="font-size:16px; margin:0 0 8px;">${esc(calSelected)} の記録</h2>
      ${selRows || '<p class="page-sub" style="margin:0;">この日の記録はまだありません</p>'}
    </div>`;
  document.getElementById('calPrev').addEventListener('click', () => { calCursor = m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 }; renderCalendar(); });
  document.getElementById('calNext').addEventListener('click', () => { calCursor = m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 }; renderCalendar(); });
  $view.querySelectorAll('[data-day]').forEach(b => b.addEventListener('click', () => { calSelected = b.dataset.day; renderCalendar(); }));
}

/* ---------- メンバー・バッジ ---------- */
const BADGES = [
  { months: 0, name: 'たね', emoji: '🌱' },
  { months: 1, name: 'わかば', emoji: '🌿' },
  { months: 2, name: 'つぼみ', emoji: '🌷' },
  { months: 6, name: 'はな', emoji: '🌸' },
  { months: 12, name: 'まんかい', emoji: '💐' },
  { months: 24, name: 'にじのはな', emoji: '🌈' },
];
function memberMonths() {
  if (!store.member.active || !store.member.since) return 0;
  const s = new Date(store.member.since + 'T00:00:00');
  const n = new Date();
  return Math.max(0, (n.getFullYear() - s.getFullYear()) * 12 + (n.getMonth() - s.getMonth()) - (n.getDate() < s.getDate() ? 1 : 0));
}
function badgeInfo() {
  const mo = memberMonths();
  let cur = BADGES[0], next = null;
  for (const b of BADGES) { if (mo >= b.months) cur = b; }
  for (const b of BADGES) { if (b.months > mo) { next = b; break; } }
  return { ...cur, months: mo, next };
}

/* ---------- ハンバーガードロワー ---------- */
const $drawer = document.getElementById('drawer');
const $overlay = document.getElementById('drawerOverlay');
function openDrawer() { renderDrawer(); $drawer.hidden = false; $overlay.hidden = false; document.getElementById('hamburgerBtn').setAttribute('aria-expanded', 'true'); }
function closeDrawer() { $drawer.hidden = true; $overlay.hidden = true; document.getElementById('hamburgerBtn').setAttribute('aria-expanded', 'false'); }
document.getElementById('hamburgerBtn').addEventListener('click', openDrawer);
document.getElementById('drawerClose').addEventListener('click', closeDrawer);
$overlay.addEventListener('click', closeDrawer);

function renderDrawer() {
  const bi = badgeInfo();
  const memberHtml = store.member.active
    ? `<span class="member-badge">${bi.emoji} ${esc(bi.name)}</span><small style="display:block; margin-top:6px; color:var(--ink-soft);">${bi.months}か月目 ・ ${esc(store.member.since)} から</small>`
    : '<small style="color:var(--ink-soft);">まだメンバーではありません</small>';
  document.getElementById('drawerBody').innerHTML = `
    <h3>画面移動</h3>
    <button class="menu-btn" data-goto="learn">✎ 学ぶ？</button>
    <button class="menu-btn" data-goto="listen">♪ 移動中</button>
    <button class="menu-btn" data-goto="calendar">▦ カレンダー</button>
    <h3>メンバー</h3>
    <div style="margin-bottom:10px;">${memberHtml}</div>
    <button class="menu-btn" id="drawerPayBtn">${store.member.active ? 'メンバー情報を見る' : 'まろ応援メンバーになる'}<small>月額480円（税込）・花バッジが育ちます</small></button>
    <h3>記録のバックアップ</h3>
    <button class="menu-btn" id="exportBtn">書き出し<small>学習記録とメンバー情報をJSONで保存</small></button>
    <button class="menu-btn" id="importBtn">読み込み<small>書き出したJSONを復元します</small></button>
    <input type="file" id="importFile" accept="application/json,.json" hidden>`;
  $drawer.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => { closeDrawer(); setTab(b.dataset.goto); }));
  document.getElementById('drawerPayBtn').addEventListener('click', () => { closeDrawer(); openPaymentModal(); });
  document.getElementById('exportBtn').addEventListener('click', exportData);
  const file = document.getElementById('importFile');
  document.getElementById('importBtn').addEventListener('click', () => file.click());
  file.addEventListener('change', () => { if (file.files[0]) importData(file.files[0]); });
}
function exportData() {
  const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'maro-study-backup-' + todayKey() + '.json';
  a.click();
  URL.revokeObjectURL(a.href);
  toast('書き出しました');
}
function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data || typeof data !== 'object' || !('records' in data)) throw new Error('bad');
      store = { records: data.records || {}, member: data.member || { active: false, since: null }, wrong: data.wrong || {} };
      saveStore();
      toast('読み込みました');
      closeDrawer();
      setTab(currentTab);
    } catch { toast('読み込めませんでした。ファイルを確認してね'); }
  };
  reader.readAsText(file);
}

/* ---------- 決済モーダル ---------- */
const $payModal = document.getElementById('paymentModal');
function openPaymentModal() { renderPay(); $payModal.hidden = false; }
function closePaymentModal() { $payModal.hidden = true; }
document.getElementById('payClose').addEventListener('click', closePaymentModal);
$payModal.addEventListener('click', (e) => { if (e.target === $payModal) closePaymentModal(); });

function renderPay() {
  const bi = badgeInfo();
  const road = BADGES.map(b => {
    const reached = store.member.active && bi.months >= b.months;
    const now = store.member.active && bi.name === b.name;
    return `<div class="badge-step ${reached ? 'reached' : ''} ${now ? 'now' : ''}"><div class="dot">${b.emoji}</div>${esc(b.name)}<br>${b.months}か月</div>`;
  }).join('');
  let body = '';
  if (store.member.active) {
    body = `
      <div style="text-align:center; margin:8px 0;">
        <span class="member-badge" style="font-size:17px; padding:9px 18px;">${bi.emoji} ${esc(bi.name)}</span>
        <p class="page-sub" style="margin-top:10px;">メンバー ${bi.months}か月目（${esc(store.member.since)} から）<br>${bi.next ? `次のバッジ「${esc(bi.next.name)}」まで あと${bi.next.months - bi.months}か月` : 'いちばん上のバッジです。ありがとう！'}</p>
      </div>
      <div class="badge-road">${road}</div>
      <button class="big-btn" id="leaveBtn">メンバーをやめる<small>この端末の表示を消します</small></button>
      <p class="pay-note">※端末の表示を消しても、Stripe側の定期支払いは止まりません。解約はStripeから届くメール／決済ページの案内から手続きしてください。</p>`;
  } else {
    body = `
      <p style="text-align:center; font-size:15px; line-height:1.7;">勉強をがんばる人を、まろと一緒に<br>応援してくれるメンバーです。</p>
      <div class="price-big">¥480<small> / 月（税込）</small></div>
      <p class="page-sub" style="text-align:center;">継続すると花のバッジが育ちます</p>
      <div class="badge-road">${road}</div>
      <a class="big-btn primary" href="${PAYMENT_LINK_URL}" target="_blank" rel="noopener" style="text-decoration:none;">Stripeでメンバー登録する<small>テスト決済ページが開きます（本物のお金は動きません）</small></a>
      <button class="big-btn" id="activateBtn">メンバーになりました<small>支払いが終わったら押してね（自己申告）</small></button>
      <p class="pay-note">※メンバーでなくても、学習機能は全部そのまま使えます。バッジと応援が特典です。<br>※現在はテスト用の決済リンクです。本番公開時に差し替えます。</p>`;
  }
  document.getElementById('payBody').innerHTML = body;
  const act = document.getElementById('activateBtn');
  if (act) act.addEventListener('click', () => {
    store.member = { active: true, since: todayKey() };
    saveStore();
    toast('メンバーになりました！🌱');
    renderPay();
  });
  const leave = document.getElementById('leaveBtn');
  if (leave) leave.addEventListener('click', () => {
    store.member = { active: false, since: null };
    saveStore();
    toast('この端末のメンバー表示を消しました');
    renderPay();
  });
}

/* ---------- 起動 ---------- */
(async function init() {
  $view.innerHTML = '<div class="loading">よみこみ中…</div>';
  setCrumb(null);
  try {
    await loadData();
  } catch {
    $view.innerHTML = '<div class="card"><p>問題データの読み込みに失敗しました。通信環境のよい場所で開き直してください。</p></div>';
    return;
  }
  renderLearn();
})();
