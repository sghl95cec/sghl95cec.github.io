/* CEC Census / CEC Register phone app: keeps the app itself on the phone so it opens without internet.
   Patient data is never stored here; calls to the Google script always go straight to Google.
   Bruce 1.0 (08-12-2026, her words: "They basically should download the update in background. Once done ask user to install update or wait";
   07-12: on Jazz github.io is blocked and phones hung while the app waited for it): the app opens from its own saved copy AT ONCE, whatever
   the network. A new version is downloaded by the page itself in the background (from this site, Oracle or Google) and switched in only when
   the person taps Update now (or after 3 times Later). A copy saved by an older version (without the page's own updater) is refreshed here
   in the background, from this site or from Oracle. OLD switch: SW_V8_OLD = true works as before (newest from the network, saved copy when offline). */
var SW_V8_OLD = false;
var PFX = 'cec-register-', CACHE = PFX + 'b1-311';   // V6.3 (item 115): cec-census-* (CEC Census) or cec-register-* (CEC Register); the two apps share one web address
var SHELL_C = 'cecr-shell';                       // Bruce 1.0: the app page in use (written by the page on Update now)
var ORA_APP = 'https://cec-arm-vnic.tail2925e1.ts.net/app/register/index.html';
var REG_SW = true;
var STATIC = ['./manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
var SHELL = ['./', './index.html'].concat(STATIC);
self.addEventListener('install', function (e) {
  if (SW_V8_OLD) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); })); return; }
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(STATIC).catch(function () { }); }).then(function () { return self.skipWaiting(); }));   // small files only: no 2 MB download while staff work
});
function pageOk(t) { return typeof t === 'string' && t.length > 500000 && t.indexOf("var APP_VER = '") > 0 && t.indexOf('var APP_BUILD = true;') > 0 && t.indexOf('var REG_APP = ' + (REG_SW ? 'true' : 'false') + ';') > 0 && t.lastIndexOf('</html>') > t.length - 200; }
function pageRes(t) { return new Response(t, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }); }
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.open(SHELL_C).then(function (sc) {
    return sc.match('./index.html').then(function (have) {
      if (have || SW_V8_OLD) return;
      return caches.keys().then(function (ks) {   // the copy saved by the older version: kept, so the app still opens offline or on Jazz
        var olds = ks.filter(function (k) { return k !== CACHE && k.indexOf(PFX) === 0; });
        return olds.reduce(function (p, k) { return p.then(function (got) { if (got) return got; return caches.open(k).then(function (c) { return c.match('./index.html').then(function (r) { return r || c.match('./'); }); }); }); }, Promise.resolve(null))
          .then(function (r) { if (r) return r.text().then(function (t) { if (pageOk(t)) return sc.put('./index.html', pageRes(t)); }); });
      });
    });
  }).then(function () {
    return caches.keys().then(function (ks) {
      return Promise.all(ks.filter(function (k) { return k !== CACHE && k.indexOf(PFX) === 0; }).map(function (k) { return caches.delete(k); }));   // V6.3: only this app's old copies (not the other app's, not the sign-in for reminders)
    });
  }).then(function () { return self.clients.claim(); }));
});
function scopePath() { return new URL(self.registration.scope).pathname; }
/* an older page (no updater of its own) in the saved copy: get the newest from this site, else from Oracle, and keep it for the next opening */
function refreshOld(sc) {
  var bust = 'cecupd=' + Date.now();
  var get = function (u) { return fetch(u, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) { if (!pageOk(t)) throw new Error('bad'); return t; }); };
  return get(scopePath() + 'index.html?' + bust).then(null, function () { return SW_B21_OLD ? Promise.reject() : main21('?' + bust).then(function (t) { if (!t) throw new Error('bad'); return t; }); })
    .then(null, function () { return get(ORA_APP + '?' + bust); }).then(function (t) { return sc.put('./index.html', pageRes(t)); }, function () { });
}
/* Bruce 2.1 (B2): register/index.html is now a small loader that opens the main page as the Register. A Register page of 2.0 or before
   still downloads its update from ./index.html?cecupd=…: answered here with the main page marked as the Register (what the loader makes).
   OLD switch: SW_B21_OLD = true. */
var SW_B21_OLD = false;
function reg21sw(t) {
  var r0 = '  var REG_' + 'APP = false;', r1 = '  var REG_' + 'APP = true;', t0 = '<title>CEC Daily ' + 'Census, SGHL</title>', t1 = '<title>CEC Register, SGHL</title>';
  if (typeof t !== 'string' || t.indexOf(r0) < 0) return t;
  return t.replace(r0, r1).replace(t0, t1);
}
function main21(q) {   // the main page (one folder up), marked as the Register; '' when not a good page
  return fetch(new URL('../index.html' + (q || ''), self.registration.scope).href, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; })
    .then(function (t) { t = reg21sw(t); return pageOk(t) ? t : ''; }, function () { return ''; });
}
self.addEventListener('fetch', function (e) {
  if (SW_B21_OLD || e.request.method !== 'GET') return;
  var u = new URL(e.request.url);
  if (u.origin !== self.location.origin || u.pathname !== scopePath() + 'index.html' || !u.searchParams.has('cecupd')) return;
  e.stopImmediatePropagation();
  e.respondWith(main21(u.search).then(function (t) { return t ? pageRes(t) : fetch(e.request); }).catch(function () { return fetch(e.request); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (SW_V8_OLD) {
    e.respondWith(fetch(req).then(function (res) {                 // newest version when online
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () {                                          // saved copy when offline
      return caches.match(req).then(function (r) { return r || caches.match('./index.html'); });
    }));
    return;
  }
  if (url.searchParams.has('cecupd')) return;                       // the page downloading a new version: straight to the network
  var sp = scopePath(), isPage = req.mode === 'navigate' || url.pathname === sp || url.pathname === sp + 'index.html';
  if (isPage) {
    e.respondWith(caches.open(SHELL_C).then(function (sc) {
      return sc.match('./index.html').then(function (hit) {
        if (hit) {
          e.waitUntil(hit.clone().text().then(function (t) { if (t.indexOf('var CEC_UPD = 1;') < 0) return refreshOld(sc); }));
          return hit;                                                // the saved copy, at once
        }
        return fetch(req).then(function (res) {                     // first time: from the network, then saved
          if (res && res.ok && res.type === 'basic') { var c2 = res.clone(); c2.text().then(function (t) { if (pageOk(t)) sc.put('./index.html', pageRes(t)); }); }
          return res;
        });
      });
    }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {             // icons, settings: the saved copy at once, refreshed quietly
    var net = fetch(req).then(function (res) { if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); } return res; });
    if (hit) { e.waitUntil(net.then(null, function () { })); return hit; }
    return net;
  }));
});

/* 24-11-2026 (V3.3): notifications. The push carries nothing: the app asks the census (with this phone's sign-in) what to show. */
function cecCfg() { return caches.open('cecr-push').then(function (c) { return c.match('./push-cfg'); }).then(function (r) { return r ? r.json() : null; }).catch(function () { return null; }); }
self.addEventListener('push', function (e) {
  e.waitUntil(cecCfg().then(function (cfg) {
    if (!cfg || !cfg.url || !cfg.token) throw new Error('no sign-in');
    return fetch(cfg.url, { method: 'POST', body: JSON.stringify({ fn: 'apiNotices', args: [cfg.token] }), cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (o) {
      var list = o && o.ok ? (typeof o.result === 'string' ? JSON.parse(o.result) : o.result) : [];
      if ((list || []).some(function (n) { return /^wifi:/.test(n.key || ''); })) cecWifi(cfg);   // V4.0: the new Wi-Fi password is kept on the phone now
      if (!list || !list.length) return self.registration.showNotification('CEC census', { body: 'You have a new reminder. Open the census.', tag: 'cec', icon: './icon-192.png', badge: './icon-192.png' });
      return Promise.all(list.map(function (n) {
        return self.registration.showNotification(n.title || 'CEC census', { body: n.text || '', tag: n.key || n.id, renotify: true, icon: './icon-192.png', badge: './icon-192.png', data: { page: n.page || '' }, vibrate: [200, 100, 200] });
      }));
    });
  }).catch(function () { return self.registration.showNotification('CEC census', { body: 'You have a new reminder. Open the census.', tag: 'cec', icon: './icon-192.png' }); }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var page = (e.notification.data && e.notification.data.page) || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) { if ('focus' in cs[i]) { cs[i].postMessage({ cecPage: page }); return cs[i].focus(); } }
    return self.clients.openWindow('./' + (page ? '#page=' + page : ''));
  }));
});

/* V4.0 (item 11): the CEC Wi-Fi password kept on the phone without opening the app: fetched after the "password changed" notification, and by a
   quiet check about twice a day where Android allows it (Periodic Background Sync). The app reads it from here when it opens. */
function cecWifi(cfg) {
  return fetch(cfg.url, { method: 'POST', body: JSON.stringify({ fn: 'apiWifi', args: [cfg.token] }), cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (o) {
    var w = o && o.ok ? (typeof o.result === 'string' ? JSON.parse(o.result) : o.result) : null;
    if (!w || w.demo || !w.cur) return;
    return caches.open('cecr-push').then(function (c) { return c.put('./wifi-kept', new Response(JSON.stringify({ uid: cfg.uid || '', v: w.v, ssid: w.ssid || '', cur: w.cur, at: new Date().toISOString() }))); });
  }).catch(function () { });
}
self.addEventListener('periodicsync', function (e) {
  if (e.tag !== 'cec-wifi') return;
  e.waitUntil(cecCfg().then(function (cfg) { if (cfg && cfg.url && cfg.token) return cecWifi(cfg); }));
});

/* Bruce 2.1 (F4): B-Loop · PACS downloads that go on in the background (Chrome on Android). Each finished clip is kept where the page keeps
   its clips (cache "cec-bloop", /__bloop/<id>.f or .o); the open page is told, a closed one finds them when it opens. Nothing is kept on failure. */
self.addEventListener('backgroundfetchsuccess', function (e) {
  if (String(e.registration.id).indexOf('bl21-') !== 0) return;
  var t0 = parseInt(String(e.registration.id).split('-').pop(), 36) || 0;
  e.waitUntil(caches.open('cec-bgf21').then(function (m) { return m.match('/__stop').then(function (r) { return r ? r.text() : '0'; }); }, function () { return '0'; }).then(function (stop) {
    if (+stop >= t0) return 'skip';   // signed out after this download started: nothing is kept
    return caches.open('cec-bloop').then(function (c) {
    return e.registration.matchAll().then(function (recs) {
      return Promise.all(recs.map(function (rec) {
        return rec.responseReady.then(function (res) {
          if (!res || !res.ok || res.type === 'opaque') return;
          var u = new URL(rec.request.url), id = u.searchParams.get('v') || '', k = u.searchParams.get('k21') === 'f' ? '.f' : '.o', o = u.searchParams.get('o21') || self.location.origin;
          if (!/^[\w-]{6,80}$/.test(id) || o !== self.location.origin) return;
          return res.blob().then(function (b) { if (b.size) return c.put(o + '/__bloop/' + encodeURIComponent(id) + k, new Response(b, { headers: { 'Content-Type': b.type || 'video/mp4', 'Content-Length': String(b.size) } })); });
        }, function () { });
      }));
    });
    });
  }).then(function (sk) {
    if (sk === 'skip') return sk;
    return self.clients.matchAll({ includeUncontrolled: true }).then(function (L) { L.forEach(function (cl) { try { cl.postMessage({ bgf21: 1 }); } catch (x) { } }); });
  }).then(function (sk) { return e.updateUI({ title: sk === 'skip' ? 'B-Loop download not kept (signed out).' : 'B-Loops downloaded. Open the census to watch them.' }).then(null, function () { }); }));
});
self.addEventListener('backgroundfetchfail', function (e) { if (String(e.registration.id).indexOf('bl21-') === 0) e.waitUntil(e.updateUI({ title: 'The B-Loop download stopped. Open the census and tap the circle again.' }).then(null, function () { })); });
self.addEventListener('backgroundfetchclick', function (e) { e.waitUntil(self.clients.openWindow(self.registration.scope)); });
