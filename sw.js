// Keeps a copy of the grapher so it opens without a connection.
// Online, the newest version is used; the saved copy is the fallback.
const CACHE = 'mssm-grapher-v2';
const FILES = ['./', 'manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'];
const HOME = new URL('./', self.location).href;

// iOS before 16.4 gets no offline copy: this worker removes itself there.
const UA = self.navigator.userAgent;
const VER = /OS (\d+)_(\d+)/.exec(UA);
const OLD = /iPhone|iPad|iPod/.test(UA) && VER && +VER[1] + VER[2] / 100 < 16.04;

self.addEventListener('install', e => {
  if (OLD) { self.skipWaiting(); return; }
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('mssm-grapher-') && (OLD || k !== CACHE)).map(k => caches.delete(k))))
    .then(() => OLD ? self.registration.unregister() : self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (OLD) return;
  const url = e.request.url.split(/[?#]/)[0];
  if (e.request.method !== 'GET' || !url.startsWith(HOME)) return;
  const key = url === HOME + 'index.html' ? HOME : url;
  const saved = () => caches.match(key);
  // Save a copy in the background; never make the page wait for the save.
  let stored;
  const save = new Promise(done => { stored = done; });
  const fresh = fetch(key, {cache: 'no-cache'}).then(r => {
    if (r.ok) {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(key, copy)).then(stored, stored);
    } else stored();
    return r;
  });
  fresh.catch(stored);
  e.waitUntil(save);
  // On a very slow connection, show the saved copy after 3 seconds.
  const slow = new Promise(done => setTimeout(done, 3000)).then(saved).then(r => r || fresh);
  e.respondWith(Promise.race([fresh, slow]).catch(async () => (await saved()) || Response.error()));
});
