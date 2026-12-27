'use strict';
/* Runs on GitHub, in the repository of the web page. Takes a release from the hospital's server, checks the hospital's signature and every file itself, and only then changes the page.
   node apply.js install SEQ | back SEQ        env BASE = https://.../update */
const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const HERE = __dirname, ROOT = path.join(HERE, '..', '..'), STATE = path.join(HERE, 'state.json');
const SITE = /^(index\.html|sw\.js|register\/(index\.html|sw\.js)|sghl-hub\/[a-z0-9][a-z0-9-]*\.(html|js|json|txt|sig|png|webmanifest)|sghl-hub\/departments\/[1-9]\d{0,5}\/(all\.txt|[A-Z]{2,8}\/(part\.txt|part\.sig|[A-Za-z0-9_]+\.(html|js|gs))))$/;
const sha = b => crypto.createHash('sha256').update(b).digest('hex'), git = (...a) => cp.execFileSync('git', a, { cwd: ROOT, maxBuffer: 1e8 });
const [what, n] = process.argv.slice(2), seq = Number(n), stop = m => { console.error('STOP: ' + m); process.exit(1); };
const st = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : { seq: 0, top: 0, retired: [], before: null };
/* all.txt says which departments have an update and its number. It is written here from the signed lists that are really in the folder, so one department's package can never take another one's away. "NONE": phones that took an update go back. */
const lists = files => { for (const b of new Set(files.map(f => (f.match(/^sghl-hub\/departments\/(\d+)\//) || [])[1]).filter(Boolean))) {
  const d = path.join(ROOT, 'sghl-hub/departments', b), L = fs.readdirSync(d).sort().map(x => { try { const h = fs.readFileSync(path.join(d, x, 'part.txt'), 'utf8').split('\n')[0].split(' '); return h[0] === 'SGHL-DEPARTMENT' && h[1] === x && h[3] === b && /^[1-9]\d*$/.test(h[2]) ? x + ' ' + h[2] : ''; } catch (e) { return ''; } }).filter(Boolean);
  fs.writeFileSync(path.join(d, 'all.txt'), (L.length ? L.join('\n') : 'NONE') + '\n'); } };
const get = async u => { const r = await fetch(process.env.BASE + u, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(u + ' answers ' + r.status); return Buffer.from(await r.arrayBuffer()); };
(async () => {
  if (!Number.isSafeInteger(seq) || seq < 1) stop('no number');
  if (what === 'back') {      // only one step, to exactly what was there before the last release
    if (st.seq !== seq || !st.before) { console.log('Nothing to put back.'); return; }
    for (const [f, had] of Object.entries(st.before.files)) { if (!SITE.test(f)) stop('odd name'); const to = path.join(ROOT, f); if (had) fs.writeFileSync(to, git('show', st.before.commit + ':' + f)); else fs.rmSync(to, { force: true }); }
    lists(Object.keys(st.before.files)); st.seq = st.before.seq; st.before = null; fs.writeFileSync(STATE, JSON.stringify(st, null, 1)); console.log('The page before is back.'); return;
  }
  if (what !== 'install') stop('not understood'); if (st.seq === seq) { console.log('It is here already.'); return; } if (seq <= st.top) stop('older than the release before');
  const list = await get('/site/' + seq + '/list'), sig = await get('/site/' + seq + '/sig'); let by = '';
  for (const f of ['release.pub', 'spare.pub']) { const k = crypto.createPublicKey(fs.readFileSync(path.join(HERE, f))), id = sha(k.export({ type: 'spki', format: 'der' })).slice(0, 16); if (!st.retired.includes(id) && crypto.verify('sha256', list, { key: k, padding: crypto.constants.RSA_PKCS1_PADDING }, sig)) by = id; }
  if (!by) stop('this release is not signed with the hospital\'s release key');
  const r = JSON.parse(list.toString('utf8')); if (r.sghl !== 1 || r.seq !== seq) stop('another release'); const files = Object.keys(r.files).filter(f => f.startsWith('site/')).map(f => f.slice(5)); if (!files.length) stop('nothing for the page');
  const got = {}; for (const f of files) { if (!SITE.test(f)) stop('may not replace ' + f); got[f] = await get('/site/' + seq + '/' + f); if (sha(got[f]) !== r.files['site/' + f].sha) stop('damaged: ' + f); }
  const before = { seq: st.seq, commit: git('rev-parse', 'HEAD').toString().trim(), files: {} };
  for (const f of files) { const to = path.join(ROOT, f); before.files[f] = fs.existsSync(to); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, got[f]); }
  lists(files); Object.assign(st, { seq, top: seq, before }); if (r.retire && r.retire !== by && !st.retired.includes(r.retire)) st.retired.push(r.retire); fs.writeFileSync(STATE, JSON.stringify(st, null, 1)); console.log('Checked and put in place: ' + files.join(', '));
})().catch(e => stop(e.message));
