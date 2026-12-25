/* SGHL Register: keeps the page itself on the device, so it opens at once and without internet. No patient is stored here (the page keeps them in IndexedDB).
   Takes the place of the CEC Register's sw.js at the same address. The old app's caches and stores are left alone. */
var SHELL = 'sghl-desk-shell', ORA_APP = 'https://cec-arm-vnic.tail2925e1.ts.net/app/register/index.html';
function ok(t) { return typeof t === 'string' && t.indexOf('var DESK_PAGE = 1;') > 0 && /<\/html>\s*$/.test(t); }
function res(t) { return new Response(t, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }); }
function from(u) { return fetch(u, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) { if (!ok(t)) throw new Error('not the page'); return t; }); }
function get() { var q = '?deskupd=' + Date.now(); return from(self.registration.scope + 'index.html' + q).then(null, function () { return from(ORA_APP + q); }); }
function keep() { return get().then(function (t) { return caches.open(SHELL).then(function (c) { return c.put('./index.html', res(t)); }).then(function () { return t; }); }); }
self.addEventListener('install', function (e) { e.waitUntil(keep().then(function () { return self.skipWaiting(); })); });   // the page is kept before the old app is replaced
self.addEventListener('activate', function (e) {
  e.waitUntil(self.clients.claim().then(function () { return self.registration.pushManager ? self.registration.pushManager.getSubscription().then(function (s) { if (s) return s.unsubscribe(); }) : null; }).then(null, function () { }));   // reminders belong to the Hub
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url), p = new URL(self.registration.scope).pathname;
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || u.searchParams.has('deskupd') || u.searchParams.has('cecupd')) return;
  if (e.request.mode !== 'navigate' && u.pathname !== p && u.pathname !== p + 'index.html') return;
  e.respondWith(caches.open(SHELL).then(function (c) { return c.match('./index.html'); }).then(function (hit) {
    if (hit) { e.waitUntil(keep().then(null, function () { })); return hit; }
    return keep().then(res, function () { return fetch(e.request); });
  }));
});
