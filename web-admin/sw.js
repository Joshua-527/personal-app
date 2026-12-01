const CACHE = 'shangan-web-v3';
const ASSETS = [
  './', './index.html', './app.js', './styles.css', './manifest.webmanifest',
  '../shared/vendor/vue.global.prod.js', '../shared/vendor/chart.umd.js',
  '../shared/db.js', '../shared/config.js', '../shared/ui.js', '../shared/theme.css',
  '../shared/sync.js', '../shared/notify.js', '../shared/pwa.js',
  '../shared/icons/icon-192.png', '../shared/icons/icon-512.png'
];
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())); });
/* 网络优先：在线时始终拿最新代码（方便随时改），离线时回退到缓存。 */
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(
    fetch(event.request).then(response => {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(event.request, copy));
      return response;
    }).catch(() => caches.match(event.request).then(cached => cached || caches.match('./index.html')))
  );
});
