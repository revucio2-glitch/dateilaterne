const VERSION = '0.4.3';
const BUILD = '0.4.3-pages-pwa5';
const PREFIX = 'dateilaterne-pages:' + self.registration.scope + ':';
const CACHE = PREFIX + BUILD;
const BASE = new URL(self.registration.scope);
const INDEX_URL = new URL('./index.html', BASE).href;
const ASSETS = ['./index.html', './manifest.webmanifest?v=043-3', './icon-192.png', './icon-512.png'];
const URLS = new Set(ASSETS.map(path => new URL(path, BASE).href));

self.addEventListener('install', event => event.waitUntil((async () => {
  const indexURL = new URL('./index.html', BASE);
  const sourceURL = new URL(indexURL);
  sourceURL.searchParams.set('build', BUILD);
  const marker = `<meta name="dateilaterne-build" content="${BUILD}">`;
  const cache = await caches.open(CACHE);
  try {
    const [html] = await Promise.all([
      fetch(sourceURL, {cache:'reload'}),
      cache.addAll(ASSETS.slice(1).map(path => new Request(new URL(path, BASE), {cache:'reload'})))
    ]);
    if (!html.ok || !(await html.clone().text()).includes(marker)) throw new Error('Website build not available');
    await cache.put(indexURL, html);
    await self.skipWaiting();
  } catch (error) {
    await caches.delete(CACHE);
    throw error;
  }
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));

self.addEventListener('message', event => {
  const port = event.ports[0];
  if (event.data?.type !== 'offline-version' || !port || !event.source?.url.startsWith(BASE.href)) return;
  event.waitUntil((async () => {
    let ready = false;
    try {
      if (await caches.has(CACHE)) {
        const cache = await caches.open(CACHE);
        const stored = new Set((await cache.keys()).map(request => request.url));
        ready = [...URLS].every(url => stored.has(url));
      }
    } catch { /* Report not ready if storage is unavailable. */ }
    port.postMessage({type:'offline-version', version:VERSION, build:BUILD, ready});
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== BASE.origin) return;
  if (request.mode === 'navigate') url.search = '';
  if (url.href === BASE.href) url.href = INDEX_URL;
  if (url.href === new URL('./manifest.webmanifest', BASE).href) url.search = '?v=043-3';
  if (!URLS.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(url.href)) || fetch(request);
  })());
});
