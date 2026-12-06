/* Offline-cache för Vem har nöten? — bumpa CACHE när något i listan ändras. */
var CACHE = 'kotten-vemharnoten-v1';
var ASSETS = [
  './',
  'index.html',
  'larare.html',
  'app.js',
  'kotten.js',
  'sma-ljud.js',
  'manifest.webmanifest',
  'icon-180.png',
  'icon-512.png',
  'delningsbild.png',
  'ljud/lines.js',
  'ljud/rosten.js',
  'ljud/vemharnoten-01.mp3',
  'ljud/vemharnoten-02.mp3',
  'ljud/vemharnoten-03.mp3',
  'ljud/vemharnoten-04.mp3',
  'ljud/vemharnoten-05.mp3',
  'ljud/vemharnoten-06.mp3',
  'ljud/vemharnoten-07.mp3',
  'ljud/vemharnoten-08.mp3',
  'ljud/vemharnoten-09.mp3',
  'ljud/vemharnoten-10.mp3',
  'ljud/vemharnoten-11.mp3',
  'ljud/vemharnoten-12.mp3',
  'ljud/vemharnoten-13.mp3'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (nycklar) {
    return Promise.all(nycklar.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(function (svar) {
      return svar || fetch(e.request).then(function (r) {
        if (r && r.ok && r.type === 'basic') {
          var kopia = r.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, kopia); });
        }
        return r;
      }).catch(function () { return caches.match('index.html'); });
    })
  );
});
