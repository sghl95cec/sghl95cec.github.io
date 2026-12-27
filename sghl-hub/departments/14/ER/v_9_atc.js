/* ATC, the Advanced Trauma Centre, inside this app (his decision of 20-12-2026, 23:56: "Inbuild atc inside the code"). Its page is in this same file (made by atc/build.js), so there is no second app,
   no second sign-in and no second address. It runs in a frame that fills the screen and gets everything from here: who is signed in, the server (this one, or ATC's own if the admin linked one),
   the storage of the phone, the Back button, printing, sharing and saving files. */
var ATC = { f: null, want: '' };
function atcOpen(v) { return go('atc', v || ''); }
VIEWS.atc = function (root, arg) {
  if (ATC.f) return; root.innerHTML = header('ATC') + '<main><div class="empty">Opening…</div></main>'; wireHeader();
  call('atc', { a: 'boot', d: {} }, { area: 'ER' }).then(function (r) {
    if (S.view !== 'atc') return; if (!r.ok) return errBox($('main'), r.err); atcHost(r, arg);
    var f = ATC.f = document.createElement('iframe'); f.id = 'atcf'; f.title = 'ATC, Advanced Trauma Centre'; f.setAttribute('allow', 'camera; clipboard-read; clipboard-write; web-share'); ATC.want = arg === 'reg' ? 'triage' : '';
    f.onload = function () { try { if (ATC.want && f.contentWindow.SGHL_GO) f.contentWindow.SGHL_GO(ATC.want); ATC.want = ''; } catch (e) { if (ATC.want) f.contentWindow.postMessage({ atcwant: ATC.want }, '*'); ATC.want = ''; } };
    f.name = 'atc:' + JSON.stringify({ me: r.me, reg: arg === 'reg', noPrint: !!window.SGHL_FRAME, dark: document.documentElement.classList.contains('dark') });   // for a locked viewer, where the frame cannot reach this page
    f.srcdoc = atcPage(); document.body.appendChild(f); document.body.classList.add('atc-on');
  });
};
function atcPage() { var s = atob($('#atcpg').textContent), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new TextDecoder().decode(a).split('__LOGO__').join(SINDH); }
/* leaving it (Home, Back, sign out): the frame goes; what was typed in a form stays on the phone as ATC's own draft */
function atcGone() { if (!ATC.f) return; try { ATC.f.contentWindow.dispatchEvent(new Event('pagehide')); } catch (e) { } ATC.f.remove(); ATC.f = null; document.body.classList.remove('atc-on', 'atcprint'); var p = $('#atcp'); if (p) p.remove(); p = $('#atcps'); if (p) p.remove(); }
/* Back inside ATC: one list of steps for the whole app; the steps of the frame carry its own mark (f) */
function atcBack(st) { var w = ATC.f && ATC.f.contentWindow; if (!w) return false; w.dispatchEvent(new w.PopStateEvent('popstate', { state: st.f || null })); return true; }
/* ATC's own little storage on this phone, apart from the rest */
var ATCM = {}, ATCS = { getItem: function (k) { try { return localStorage.getItem('atc:' + k); } catch (e) { return k in ATCM ? ATCM[k] : null; } }, setItem: function (k, v) { ATCM[k] = String(v); try { localStorage.setItem('atc:' + k, v); } catch (e) { } }, removeItem: function (k) { delete ATCM[k]; try { localStorage.removeItem('atc:' + k); } catch (e) { } } };
/* a locked viewer: the ATC frame asks by messages (atc/host.js, atcFar) */
window.addEventListener('message', function (e) {
  var d = e.data, A = window.SGHL_ATC; if (!d || !A || !ATC.f || e.source !== ATC.f.contentWindow) return;
  if (d.atcq) A.ask(d.q).then(function (x) { e.source.postMessage({ atca: d.atcq, r: x }, '*'); }, function (er) { e.source.postMessage({ atca: d.atcq, err: String(er && er.message || er) }, '*'); });
  if (d.atcgo === 'home') A.home(); if (d.atcgo === 'out') A.out(); if (d.atcrep) A.report(d.atcrep); if (d.atcblood) A.blood(d.atcblood); if (d.atcprint) A.print(d.atcprint[0], d.atcprint[1], d.atcprint[2]); if (d.atcsave) A.save(d.atcsave[0], d.atcsave[1]);
});
/* the Blood Bank's own sheets for a patient of the ATC: the same form and the same checks as in a ward, with the Visit instead of an admission */
function atcBlood(o) { var a = { id: '', er: o.visitId, canOrder: !!o.doc, status: 'ADMITTED', patient: o.p }; if (!o.fresh) return wardBlood(a); call('bbWard', { visitId: o.visitId }).then(function (r) { if (!r.ok) return toast(r.err, true); bloodAsk(a, null, r, null); }); }
/* when the last sheet over the ATC is closed, its page reads the patient again */
function atcSheet() { clearInterval(ATC.w); var n = 0, seen = false; ATC.w = setInterval(function () { if (!ATC.f) return clearInterval(ATC.w); if ($('.veil')) { seen = true; n = 0; return; } if (++n < (seen ? 3 : 15)) return; clearInterval(ATC.w); try { ATC.f.contentWindow.SGHL_BACK(); } catch (e) { ATC.f.contentWindow.postMessage({ atcback: 1 }, '*'); } }, 200); }
function atcHost(r, arg) {
  var at = function (st) { return { v: 'atc', a: arg, f: st }; }, H = { pushState: function (s) { history.pushState(at(s), ''); }, replaceState: function (s) { history.replaceState(at(s), ''); }, go: function (n) { history.go(n); }, back: function () { history.back(); }, forward: function () { history.forward(); } };
  Object.defineProperty(H, 'state', { get: function () { var s = history.state; return s && s.v === 'atc' ? s.f || null : null; } }); Object.defineProperty(H, 'length', { get: function () { return history.length; } });
  window.SGHL_ATC = {
    me: r.me, reg: arg === 'reg', store: ATCS, history: H, noPrint: !!window.SGHL_FRAME, dark: function () { return document.documentElement.classList.contains('dark'); },
    ask: function (q) { return call('atc', { a: q.a, d: q.d }, { quiet: true, save: !!q.c, cid: q.c || undefined, area: 'ER' }).then(function (x) { if (x.offline || x.queued) throw new Error(x.err); return x; }); },
    home: function () { go('home'); }, out: function () { if (S.tok) signOutLocal(); },
    report: function (o) { if (o.rep) reportView(o.rep, ''); else labOpen(o.id); atcSheet(); },                       // the paper of a desk, over the ATC's page
    blood: function (o) { atcBlood(o); atcSheet(); },
    canShare: function (d) { return !!(navigator.canShare && navigator.canShare(d)); }, share: function (d) { return navigator.share(d); },
    save: function (href, name) { var a = document.createElement('a'); a.href = href; a.download = name || ''; a.click(); },
    /* its papers are printed from this page, with ATC's own styles and nothing else: the Android app prints the page, not a frame */
    print: function (html, page, css) {
      var p = $('#atcp'); if (p) p.remove(); p = document.createElement('div'); p.id = 'atcp'; document.body.appendChild(p); p.attachShadow({ mode: 'open' }).innerHTML = '<style>' + css + '\n#printArea{display:block!important}</style><div id="printArea">' + html + '</div>';
      var s = $('#atcps'); if (s) s.remove(); s = document.createElement('style'); s.id = 'atcps'; s.textContent = page || ''; document.head.appendChild(s); document.body.classList.add('atcprint'); setTimeout(function () { window.print(); }, 60);
    }
  };
}
