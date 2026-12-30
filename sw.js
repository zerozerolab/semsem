'use strict';
// semsem 오프라인용 캐시.
// 앱 파일을 고쳐 올릴 때마다 CACHE 숫자를 하나 올림. 새 숫자를 본 기기는 파일을 새로 받아 두고 옛 캐시를 지움.
// 파일을 더하거나 빼면 FILES도 같이 고침(빠지면 오프라인에서 안 열림. tests/ci_check.py가 확인).
// 같은 주소를 쓰는 다른 앱의 캐시는 건드리지 않음: semsem- 으로 시작하는 캐시만 정리.
var CACHE = 'semsem-v44';
var FILES = ['./', 'index.html', 'styles.css',
  'js/i18n.js', 'js/core.js', 'js/views.js', 'js/datepick.js', 'js/quarter.js', 'js/edit.js', 'js/print.js', 'js/manage.js', 'js/ics.js', 'js/calin.js', 'js/main.js', 'manifest.webmanifest', 'semsem-calendar.shortcut',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/maskable-512.png', 'icons/favicon-32.png',
  'fonts/PretendardVariable.woff2',
  'howto/ko-1.webp', 'howto/ko-2.webp', 'howto/ko-3.webp', 'howto/ko-4.webp',
  'howto/en-1.webp', 'howto/en-2.webp', 'howto/en-3.webp', 'howto/en-4.webp',
  'howto/ja-1.webp', 'howto/ja-2.webp', 'howto/ja-3.webp', 'howto/ja-4.webp'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf('semsem-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// 네트워크 우선: 인터넷이 되면 항상 최신 파일, 안 되면 저장해 둔 파일.
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.open(CACHE).then(function (c) {
        return c.match(req).then(function (hit) { return hit || c.match('index.html'); });
      });
    })
  );
});
