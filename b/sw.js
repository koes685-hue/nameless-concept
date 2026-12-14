/* 물빛동(/b/) 설치형 앱 캐시.
   화면(index.html)은 네트워크가 4초 안에 답하면 새것을 열어서 고친 판이 바로 보이고, 안 되면 저장해 둔 판을 열어.
   그림·글꼴·라이브러리는 저장해 둔 것을 먼저 쓰고 뒤에서 새로 받아 둬. 영상(mp4)과 반 연결은 저장하지 않아. */
var VERSION = "mulbit-202612142137";
var CORE = ["./", "index.html", "muldong.js", "manifest.webmanifest", "../icon-180.png", "../icon-192.png", "../icon-512.png",
  "../vendor/fonts/fonts.css", "../vendor/html2canvas.min.js", "../vendor/jspdf.umd.min.js", "../vendor/peerjs.min.js", "../vendor/qrcode.js", "fonts/PretendardVariable.woff2"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return Promise.all(CORE.map(function (u) { return c.add(u).catch(function () { /* 없는 파일은 건너뜀 */ }); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("mulbit-") === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
function put(req, res) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); return res; }
self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") { return; }
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) { return; }
  if (/\.mp4$/i.test(url.pathname) || req.headers.get("range")) { return; }
  var page = req.mode === "navigate" || /\/b\/(index\.html)?$/.test(url.pathname);
  if (page) {
    e.respondWith(new Promise(function (resolve) {
      var done = false, home = new URL("index.html", self.registration.scope).href;
      var timer = setTimeout(function () { caches.match(home).then(function (r) { if (r && !done) { done = true; resolve(r); } }); }, 4000);
      fetch(req).then(function (res) {
        clearTimeout(timer);
        if (res.ok) { put(home, res.clone()); }
        if (!done) { done = true; resolve(res); }
      }).catch(function () {
        clearTimeout(timer);
        caches.match(home).then(function (r) { if (!done) { done = true; resolve(r || Response.error()); } });
      });
    }));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (hit) {
    var net = fetch(req).then(function (res) { if (res.ok) { put(req, res.clone()); } return res; });
    if (hit) { net.catch(function () {}); return hit; }
    return net;
  }));
});
