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
// G48 assembly (SOP 10 K1, K2, K4 to K7, K9 to K12): current.json -> one manifest; every layer is the approved pointer, not stale, hash-pinned; order; cache tolerance; pointer log.
const TOL = P('cache_joint_tol_m'), bad = [];
const cur = R('assembly_current', { shot: need(SHOT, '--shot') }); if (!fs.existsSync(cur)) closed(`assembly current.json missing for ${SHOT}`);
const cj = J(cur), v = cj.version; if (!/^v\d{3}$/.test(v || '')) closed(`current.json version "${v}" is not vNNN`);
const mp = R('assembly_manifest', { shot: SHOT, version: v }); if (!fs.existsSync(mp)) closed(`current.json points at ${v} but ${path.relative(FILM, mp)} is missing`);
const man = J(mp), layers = man.layers || [];
if (!layers.length) bad.push('manifest has no layers');
const norm = (s) => String(s || '').toLowerCase().replace(/[\s-]+/g, '_');
const order = layers.map((l) => l.character); if (JSON.stringify(order) !== JSON.stringify(man.order)) bad.push('layer order differs from manifest order');
try { const cl = J(path.join(LANE, 'cast-list', SHOT, fs.readdirSync(path.join(LANE, 'cast-list', SHOT)).sort().pop(), 'cast-list.json')); const want0 = [...cl.actors.map((a) => a.character), ...(cl.extras || []).map((e) => path.basename(e, '.json'))]; const want = want0.filter((x) => order.includes(x)); if (JSON.stringify(order) !== JSON.stringify(want)) bad.push(`order ${order} differs from cast-list ${want}`); } catch (e) { bad.push('cast-list unreadable for the order check'); }
if (CHAR && !order.includes(CHAR)) bad.push(`${CHAR} is not a layer of ${SHOT}`);
let hashOk = 0, apprOk = 0;
for (const l of layers) { const p = path.join(FILM, l.path || ''); const pc = parsePath(TREE, l.path || ''); if (!pc || pc.vars?.character !== l.character) bad.push(`layer ${l.character} path is another character's`);
  if (!fs.existsSync(p)) bad.push(`layer ${l.character} file missing`); else if (sha(p) !== l.sha256) bad.push(`layer ${l.character} sha256 differs`); else hashOk++;
  const sp = path.join(path.dirname(path.dirname(p)), 'status.json'); let s = null; try { s = J(sp); } catch (e) { /* none */ }
  if (!s) bad.push(`layer ${l.character} has no status.json`); else if (norm(s.status) !== 'approved' || s.version !== l.version) bad.push(`layer ${l.character} ${l.version} is not the approved pointer (status ${s.status} ${s.version})`); else apprOk++;
  if (norm(l.status) === 'stale' || norm(l.status) === 'wip') bad.push(`layer ${l.character} entry is ${l.status}`); }
const c = man.cache; if (!c || typeof c.joint_max_delta_m !== 'number') bad.push('manifest has no cache joint delta against the live rig'); else if (c.joint_max_delta_m > TOL) bad.push(`cache joint delta ${c.joint_max_delta_m} > ${TOL}`);
const lg = R('assembly_current_log', { shot: SHOT }); if (!fs.existsSync(lg)) bad.push('pointer log current-log.jsonl missing'); else { const ls = fs.readFileSync(lg, 'utf8').trim().split('\n').filter(Boolean); let last = null; try { last = JSON.parse(ls[ls.length - 1]); } catch (e) { /* bad */ } if (!last || last.version !== v) bad.push('last pointer log line is not current.json'); }
const line = `${SHOT} current ${v}: ${layers.length} layers, hash ${hashOk}/${layers.length}, approved ${apprOk}/${layers.length}, cache ${c ? c.joint_max_delta_m : 'n/a'} (tol ${TOL})`;
if (process.env.GATE_DEBUG) console.error(JSON.stringify({ bad }));
out(!bad.length, bad.length ? `${line}; ${bad.length} findings, first: ${bad[0]}` : line);
})(); } catch (e) { closed(`error ${e.message}`); }
