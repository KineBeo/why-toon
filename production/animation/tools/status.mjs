// gate tool (animation lane). Read only; thresholds come only from the lane params.json (a missing key is FAIL closed).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { loadTree, resolve as resolvePath, parse as parsePath } from './paths.mjs';

const argv = process.argv;
const word = argv[2] || '';
const A = (n) => { const i = argv.indexOf('--' + n); return i > 0 ? argv[i + 1] : undefined; };
const G = A('gate'), FILM = A('film'), CORE = A('core'), LANE = A('lane'), SHOT = A('shot'), CHAR = A('character'), STEP = A('step'), VER = A('version');
const HEAD = `G${G} ${word.toUpperCase().replace(/-/g, ' ')}`;
const out = (ok, msg) => { console.log(`${HEAD} ${ok ? 'PASS' : 'FAIL'} ${msg}`); process.exit(ok ? 0 : 1); };
const closed = (why) => { console.log(`${HEAD} FAIL closed: ${why}`); process.exit(1); };
if (!G || !FILM || !CORE || !LANE) closed('needs <word> --gate --film --core --lane');
const J = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
let PARAMS; try { PARAMS = J(path.join(LANE, 'params.json')).lane; } catch (e) { closed('params.json unreadable'); }
const P = (k) => { const v = PARAMS?.[k]?.value; if (v === undefined) closed(`params key lane.${k} missing`); return v; };
const TREE = loadTree(FILM);
const R = (key, vars) => path.join(FILM, resolvePath(TREE, key, vars));
const need = (v, what) => { if (v === undefined || v === null || v === '') closed(`${what} missing (give --shot --character --step --version)`); return v; };
const takeDir = (step = STEP, ver = VER) => path.dirname(R('acting_meta', { shot: need(SHOT, '--shot'), character: need(CHAR, '--character'), step: need(step, 'step'), version: need(ver, 'version') }));
const stepDirs = (step) => { const d = path.dirname(takeDir(step, 'v001')); return fs.existsSync(d) ? fs.readdirSync(d).filter((x) => /^v\d{3}$/.test(x)).sort() : []; };
const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const pearson = (x, y) => { const n = Math.min(x.length, y.length), mx = mean(x), my = mean(y); let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { a += (x[i] - mx) * (y[i] - my); b += (x[i] - mx) ** 2; c += (y[i] - my) ** 2; } return b > 1e-18 && c > 1e-18 ? a / Math.sqrt(b * c) : 0; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
const TP = await import(pathToFileURL(path.join(CORE, 'production/animation/tools/take-player.js')).href);
const { evalKeys, EASE } = TP;

// A take (take-v1 tracks, or an older curves.json with acts.<name>.keys) as scalar channels: name -> [[frame, value, ease?], ...]
function channels(c) {
  const ch = {}; const add = (name, f, v, e) => { (ch[name] ||= []).push(e ? [f, v, e] : [f, v]); };
  let interp = 'linear', kind = 'take-v1';
  if (c.tracks) {
    interp = c.interp || 'linear';
    for (const [t, keys] of Object.entries(c.tracks)) for (const k of keys) {
      const v = k[1]; if (typeof v === 'number') add(t, k[0], v, k[2]); else if (Array.isArray(v)) v.forEach((x, i) => { if (typeof x === 'number') add(`${t}.${i}`, k[0], x, k[2]); });
    }
  } else if (c.acts) {
    kind = 'acts'; interp = 'step';
    const act = Object.values(c.acts)[0];
    for (const [t, keys] of Object.entries(act.keys || {})) for (const k of keys) {
      const v = k[1]; if (typeof v === 'number') add(t, k[0], v, k[2]); else if (Array.isArray(v)) v.forEach((x, i) => { if (typeof x === 'number') add(`${t}.${i}`, k[0], x, k[2]); });
    }
  } else closed('curves.json has neither tracks nor acts');
  for (const k of Object.keys(ch)) ch[k].sort((a, b) => a[0] - b[0]);
  return { ch, interp, kind, act: c.acts ? Object.values(c.acts)[0] : null };
}
const series = (keys, f0, f1, interp) => { const s = []; for (let f = f0; f <= f1; f++) s.push(evalKeys(keys, f, interp)); return s; };
const loadCurves = (step = STEP, ver = VER) => { const p = path.join(takeDir(step, ver), 'curves.json'); if (!fs.existsSync(p)) closed(`curves.json missing at ${path.relative(FILM, p)}`); return J(p); };
try { await (async () => {
// status.mjs: G6 ids, G44 status-chain, G45 approve. status.json per (shot, character, step), one file outside the version folders.
// Shape: top level { status, version, by, at, note, approval_ref? } (the Creator writes these and may add fields) plus, from this tool's writer:
//   seq, prev_sha, history: [{ status, version, by, at, note, seq, prev_sha, approval_ref?, checks?: [{path, sha256}], sha256?, tree_sha256? }], ids: { builder, tester, approver }, waivers?: [].
// prev_sha of entry n = sha256 of the JSON of entry n-1 (key order as written); the first entry has prev_sha null; the top level repeats the last entry.
const STEPS = TREE.variables.step, SIGN = process.env.SIGNOFFS || path.join(os.homedir(), 'lemo-signoffs', path.basename(path.dirname(fs.realpathSync(path.join(FILM, 'pipeline')))) + '.jsonl');
const norm = (s) => String(s || '').toLowerCase().replace(/[\s-]+/g, '_');
const LEGAL = new Set(['wip>review', 'review>approved', 'approved>superseded', 'stale>wip', 'approved>retake', 'on_hold>wip', 'wip>on_hold']);
const stPath = (step) => path.join(path.dirname(takeDir(step, 'v001')), 'status.json');
const load = (step) => { const p = stPath(step); if (!fs.existsSync(p)) return null; return J(p); };
const entries = (st) => (Array.isArray(st.history) && st.history.length ? st.history : [st]);
const stepName = need(STEP, '--step');
const st = load(stepName); if (!st) closed(`status.json missing at ${path.relative(FILM, stPath(stepName))}`);
const H = entries(st), bad = [];
if (word === 'ids') {
  const ids = st.ids; if (!ids || !ids.builder || !ids.tester || !ids.approver) closed('status.json has no ids {builder, tester, approver} from the orchestrator');
  const v = [ids.builder, ids.tester, ids.approver]; if (new Set(v).size !== 3) bad.push(`two ids equal (${v.join(', ')})`);
  for (const h of H) if (h.by && h.by !== 'kai' && ![ids.builder, ids.tester, ids.approver].includes(h.by)) bad.push(`by ${h.by} is not a set id`);
  const cl = (() => { try { return J(path.join(LANE, 'cast-list', SHOT, fs.readdirSync(path.join(LANE, 'cast-list', SHOT)).sort().pop(), 'cast-list.json')); } catch (e) { return null; } })();
  const tiers = cl?.tiers, pinned = (() => { try { return J(path.join(LANE, 'pins.json')).tiers?.[SHOT]; } catch (e) { return undefined; } })();
  if (tiers && pinned && JSON.stringify(tiers) !== JSON.stringify(pinned)) bad.push('shot tier list differs from the pinned {TIERS}'); else if (!tiers || !pinned) bad.push('tier list or {TIERS} pin missing: cannot show 0 characters moved');
  out(!bad.length, `ids ${v.join('/')} distinct ${new Set(v).size === 3}${bad.length ? `; first: ${bad[0]}` : ''}`);
}
if (word === 'status-chain') {
  if (!Array.isArray(st.history) || !st.history.length) closed('status.json has no seq/prev_sha history (not written by status.mjs)');
  let prev = null; H.forEach((h, i) => { if (h.seq !== i + 1) bad.push(`seq ${h.seq} at entry ${i + 1}`); const want = prev ? crypto.createHash('sha256').update(JSON.stringify(prev)).digest('hex') : null; if ((h.prev_sha ?? null) !== want) bad.push(`prev_sha break at seq ${h.seq}`); prev = h; });
  const last = H[H.length - 1]; for (const k of ['status', 'version', 'by', 'at']) if (st[k] !== last[k]) bad.push(`top level ${k} differs from the last entry (hand edit)`);
  if (st.seq !== undefined && st.seq !== last.seq) bad.push('top level seq differs from the last entry');
  if (!H.every((h) => h.by && h.at)) bad.push('entry without writer or time');
  out(!bad.length, `${H.length} entries, chain ${bad.length ? 'broken' : 'verifies'}${bad.length ? `; first: ${bad[0]}` : ''} (git history not read: the film folder is not in git)`);
}
if (word === 'approve') {
  const sig = fs.existsSync(SIGN) ? fs.readFileSync(SIGN, 'utf8') : '';
  if (H.length === 1 && norm(H[0].status) !== 'wip') bad.push(`first state ${H[0].status} is not wip (no transition into it)`);
  for (let i = 1; i < H.length; i++) { const a = norm(H[i - 1].status), b = norm(H[i].status); if (!(LEGAL.has(`${a}>${b}`) || b === 'stale')) bad.push(`illegal ${a} to ${b} at seq ${H[i].seq ?? i + 1}`);
    if (a === 'wip' && b === 'review') { const c = H[i].checks; if (!Array.isArray(c) || !c.length) bad.push(`review at seq ${H[i].seq ?? i + 1} without green tester logs`); else for (const x of c) { const p = path.join(FILM, x.path); if (!fs.existsSync(p) || sha(p) !== x.sha256) bad.push(`tester log ${x.path} missing or changed`); } }
    if (a === 'review' && b === 'approved') { const ref = H[i].approval_ref; if (!ref || !sig.includes(ref)) bad.push(`approval at seq ${H[i].seq ?? i + 1} has no sign-off entry hash found in ${path.basename(SIGN)}`); }
    if (a === 'approved' && b === 'retake' && !H[i].note_id) bad.push('retake without a note id'); }
  const cur = H[H.length - 1], here = norm(cur.status);
  if (here === 'approved' && H.length === 1) bad.push('approved with no review before it');
  const idx = STEPS.indexOf(stepName); if (here === 'review' && idx > 0 && STEPS[idx - 1] !== '01-reference') { const prevSt = load(STEPS[idx - 1]); if (idx >= 2 && !(prevSt && norm(prevSt.status) === 'approved')) bad.push(`${stepName} in review while ${STEPS[idx - 1]} is not approved`); }
  const appr = new Map(); for (const h of H) { if (norm(h.status) === 'approved') appr.set(h.version, h); if (norm(h.status) === 'superseded') appr.delete(h.version); } if (appr.size > 1) bad.push(`${appr.size} approved pointers`);
  for (const [v, h] of appr) if (h.sha256) { const p = path.join(takeDir(stepName, v), 'curves.json'); if (!fs.existsSync(p) || sha(p) !== h.sha256) bad.push(`approved ${v} hash changed`); }
  const nPolish = stepName === '06-polish' ? stepDirs('06-polish').length : 0; const PM = P('polish_max_versions'); if (nPolish > PM && here !== 'approved') bad.push(`${nPolish} polish versions > ${PM} before Kai's review`);
  out(!bad.length, `${H.length} entries, state ${here}, approved pointers ${appr.size}${bad.length ? `; ${bad.length} findings, first: ${bad[0]}` : ''}`);
}
closed(`status.mjs does not serve the word ${word}`);
})(); } catch (e) { closed(`error ${e.message}`); }
