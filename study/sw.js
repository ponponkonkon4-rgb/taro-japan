/* まろと宅建勉強 — オフライン用 Service Worker
   ページ本体・問題データ・音声60ファイルを初回アクセス時にキャッシュし、完全オフライン動作にする */
const CACHE = 'maro-study-v1';
const AUDIO = [];
for (let i = 1; i <= 30; i++) {
  const n = String(i).padStart(2, '0');
  AUDIO.push('./audio/q' + n + '.mp3', './audio/e' + n + '.mp3');
}
const SHELL = [
  './', './index.html', './app.css', './app.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
  './data/questions.json', './data/questions-ai-passport.json', './data/questions-student.json',
].concat(AUDIO);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  // 先にキャッシュを返し、裏で新しい版を取りに行く（音声など大物はキャッシュ優先のまま更新）
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('./index.html') : null);
    const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});
