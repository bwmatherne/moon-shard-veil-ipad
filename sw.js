const scope = new URL(self.registration.scope);
const prefix = `moon-shard-veil:${scope.pathname}:`;
const version = `${prefix}1.0.0`;
const shell = new URL('index.html', scope);
const assets = [
  'index.html', 'style.css', 'game.js', 'pwa.js', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
].map(path => new URL(path, scope).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(version);
    await cache.addAll(assets.map(url => new Request(url, { cache: 'reload' })));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== version) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'APPLY_UPDATE') event.waitUntil(self.skipWaiting());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const isGamePage = request.mode === 'navigate' && url.origin === scope.origin &&
    (url.pathname === scope.pathname || url.pathname === shell.pathname);
  if (!isGamePage && !assets.includes(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(version);
    return await cache.match(isGamePage ? shell.href : request) || fetch(request);
  })());
});
