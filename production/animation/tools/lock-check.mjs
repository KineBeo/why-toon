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
// G49 lock: the locked-file check of the film (121 files, byte for byte). Wraps FILM/tools/lock-check-core.sh; the locked file lock-check.mjs is never touched.
const { spawnSync } = await import('node:child_process');
const sh = path.join(FILM, 'tools/lock-check-core.sh'); if (!fs.existsSync(sh)) closed('tools/lock-check-core.sh missing in the film');
const r = spawnSync('sh', [sh], { encoding: 'utf8', timeout: 110000, cwd: FILM }), o = ((r.stdout || '') + (r.stderr || '')).trim().split('\n');
const last = o.filter((l) => /LOCK-CHECK/.test(l)).pop() || o.pop() || 'no output';
if (/^LOCK-CHECK PASS \(121 of 121 unchanged\)$/.test(last)) out(true, last); else out(false, `${last} (need LOCK-CHECK PASS (121 of 121 unchanged))`);
})(); } catch (e) { closed(`error ${e.message}`); }
