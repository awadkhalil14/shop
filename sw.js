/* برنامج المحل — service worker (offline) */
var CACHE = 'shop-1.5.1';

var PRECACHE = [
  './',
  'index.html',
  'manifest.json',
  'app.css',
  'native-web.js',
  'biz.js',
  'boot.js',
  'buys.js',
  'cashier.js',
  'db.js',
  'extra.js',
  'invoices.js',
  'more.js',
  'receipt.js',
  'rep.js',
  'reports.js',
  'reset.js',
  'seed.js',
  'stock.js',
  'ui.js',
  'icon-192.png',
  'icon-512.png',
  'maskable-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return c.addAll(PRECACHE).catch(function () {
        return Promise.all(PRECACHE.map(function (u) { return c.add(u).catch(function () { }); }));
      });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== CACHE) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  /* صفحات: الشبكة الأول (عشان التحديث يوصل) وبعدين الكاش */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put('index.html', copy); });
        return res;
      }).catch(function () {
        return caches.match('index.html').then(function (r) { return r || caches.match('./'); });
      })
    );
    return;
  }

  /* ملفات: الكاش الأول وبعدين الشبكة */
  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.status === 200 && res.type === 'basic') {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return caches.match('index.html'); });
    })
  );
});
