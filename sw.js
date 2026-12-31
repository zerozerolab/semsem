'use strict';
// semsem 오프라인용 캐시.
// 앱 파일을 고쳐 올릴 때마다 CACHE 숫자를 하나 올림. 새 숫자를 본 기기는 파일을 새로 받아 두고 옛 캐시를 지움.
// 파일을 더하거나 빼면 FILES도 같이 고침(빠지면 오프라인에서 안 열림. tests/ci_check.py가 확인).
// 같은 주소를 쓰는 다른 앱의 캐시는 건드리지 않음: semsem- 으로 시작하는 캐시만 정리.
var CACHE = 'semsem-v68';
var FILES = ['./', 'index.html', 'styles.css',
  'js/i18n.js', 'js/core.js', 'js/views.js', 'js/datepick.js', 'js/quarter.js', 'js/edit.js', 'js/print.js', 'js/fortune.js', 'js/manage.js', 'js/ics.js', 'js/calin.js', 'js/main.js', 'manifest.webmanifest', 'semsem-calendar.shortcut',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/maskable-512.png', 'icons/favicon-32.png',
  'fonts/PretendardVariable.woff2',
  'howto/ko-1.webp', 'howto/ko-2.webp', 'howto/ko-3.webp', 'howto/ko-4.webp',
  'howto/en-1.webp', 'howto/en-2.webp', 'howto/en-3.webp', 'howto/en-4.webp',
  'howto/ja-1.webp', 'howto/ja-2.webp', 'howto/ja-3.webp', 'howto/ja-4.webp'];

self.addEventListener('install', function (e) {
  // 'reload': 브라우저가 잠깐(깃허브 페이지는 10분) 들고 있는 옛 파일 말고 새로 받음
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf('semsem-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// 네트워크 우선: 인터넷이 되면 항상 최신 파일, 안 되면 설치할 때 한꺼번에 저장해 둔 파일.
// 'no-cache': 브라우저가 들고 있는 파일이 최신인지 서버에 물어보고 씀. 안 그러면 올린 직후 10분 동안 새 파일과 옛 파일이 섞여 화면이 깨짐.
// 저장은 설치할 때만 함: 받은 파일을 하나씩 바꿔 넣으면 오프라인에서 새것과 옛것이 섞일 수 있음.
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).catch(function () {
      return caches.open(CACHE).then(function (c) {
        return c.match(req.url, { ignoreSearch: true }).then(function (hit) { return hit || c.match('index.html'); });
      });
    })
  );
});
