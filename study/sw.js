/* まろと宅建勉強 — オフライン用 Service Worker
   ページ本体・問題データを初回アクセス時にキャッシュし、完全オフライン動作にする。
   音声MP3とアイコンPNGは、リポジトリ都合で base64 テキスト（audio-data/・icons-data/）として
   置いてあるため、SWが受け取って復号し、本来のURL（audio/*.mp3・icons/*.png）で返す。 */
const CACHE = 'maro-study-v2';
const B64_FILES = [];
for (let i = 1; i <= 30; i++) {
  const n = String(i).padStart(2, '0');
  B64_FILES.push('./audio-data/q' + n + '.b64', './audio-data/e' + n + '.b64');
}
B64_FILES.push('./icons-data/icon-192.b64', './icons-data/icon-512.b64', './icons-data/icon-maskable-512.b64', './icons-data/apple-touch-icon.b64');
const SHELL = [
  './', './index.html', './app.css', './app.js', './manifest.webmanifest', './icons/icon.svg',
  './data/questions.json', './data/questions-ai-passport.json', './data/questions-student.json',
].concat(B64_FILES);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

function b64ToBytes(b64) {
  const bin = atob(b64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
async function serveDecoded(cache, b64Path, contentType) {
  let res = await cache.match(b64Path, { ignoreSearch: true });
  if (!res) {
    try { res = await fetch(b64Path); if (res.ok) cache.put(b64Path, res.clone()); } catch { return null; }
  }
  if (!res) return null;
  const text = await res.text();
  return new Response(b64ToBytes(text), { headers: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=31536000, immutable' } });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const scopePath = new URL(self.registration.scope).pathname;
  if (!url.pathname.startsWith(scopePath)) return;
  const rel = url.pathname.slice(scopePath.length);

  // 音声：audio/q01.mp3 → audio-data/q01.b64 を復号して返す
  const audioMatch = rel.match(/^audio\/([qe]\d{2})\.mp3$/);
  if (audioMatch) {
    e.respondWith(caches.open(CACHE).then((c) => serveDecoded(c, './audio-data/' + audioMatch[1] + '.b64', 'audio/mpeg')).then((r) => r || fetch(req)));
    return;
  }
  // アイコンPNG：icons/icon-192.png → icons-data/icon-192.b64 を復号して返す
  const iconMatch = rel.match(/^icons\/([a-z0-9-]+)\.png$/);
  if (iconMatch) {
    e.respondWith(caches.open(CACHE).then((c) => serveDecoded(c, './icons-data/' + iconMatch[1] + '.b64', 'image/png')).then((r) => r || fetch(req)));
    return;
  }
  // それ以外：先にキャッシュを返し、裏で新しい版を取りに行く
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('./index.html') : null);
    const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});
