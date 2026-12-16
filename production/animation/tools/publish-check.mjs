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
// G37 publish (SOP 07 K1 to K6, K8 to K11): tree path, read-only, sha256 of every file, meta fields, version sequence, deps pins that recompute equal, publish tree hash in status.json.
const dir = takeDir(), rel = path.relative(FILM, dir), bad = [];
if (!fs.existsSync(dir)) closed(`${rel} missing`);
if (!/^v\d{3}$/.test(VER)) bad.push(`version ${VER} is not vNNN`);
const stepDir = path.dirname(dir), vers = fs.readdirSync(stepDir).filter((x) => x !== 'status.json' && x !== '.DS_Store');
const nums = vers.map((v) => (/^v\d{3}$/.test(v) ? +v.slice(1) : -1)).sort((a, b) => a - b);
if (nums.includes(-1)) bad.push(`folder name outside vNNN: ${vers[nums.indexOf(-1)]}`);
nums.filter((n) => n > 0).forEach((n, i, a) => { if (i && n !== a[i - 1] + 1) bad.push(`version gap before v${String(n).padStart(3, '0')}`); });
const charDir = path.dirname(stepDir); for (const x of fs.readdirSync(charDir)) if (x !== '.DS_Store' && !TREE.variables.step.includes(x)) bad.push(`folder ${x} under the character has no step key`);
const files = fs.readdirSync(dir).filter((f) => f !== '.DS_Store').sort();
for (const f of files) { const fr = path.relative(FILM, path.join(dir, f)); if (fs.statSync(path.join(dir, f)).isDirectory()) { bad.push(`file outside tree: ${fr} is a folder`); continue; } if (!parsePath(TREE, fr)) bad.push(`file outside tree: ${fr}`); if (fs.statSync(path.join(dir, f)).mode & 0o222) bad.push(`writable: ${f}`); }
let meta; try { meta = J(path.join(dir, 'meta.json')); } catch (e) { closed(`${rel}/meta.json missing or unreadable (a vNNN with no meta)`); }
const listed = new Map((meta.files || []).map((x) => [x.file, x.sha256]));
for (const [f, h] of listed) { const p = path.join(dir, f); if (!fs.existsSync(p)) bad.push(`meta lists missing ${f}`); else if (sha(p) !== h) bad.push(`sha256 differs: ${f}`); }
for (const f of files) if (f !== 'meta.json' && !listed.has(f)) bad.push(`file not in meta: ${f}`);
const fr = meta.frame_range; if (!(Array.isArray(fr) && fr.length === 2 && Number.isInteger(fr[0]) && Number.isInteger(fr[1]) && fr[1] >= fr[0])) bad.push('meta frame_range');
if (meta.frame_rate !== 30) bad.push(`meta frame_rate ${meta.frame_rate}`); if (!(Array.isArray(meta.size) && meta.size[0] === 480 && meta.size[1] === 854)) bad.push('meta size not 480x854');
const pc = meta.parent_commit; if (!(pc && /^[0-9a-f]{40}$/.test(pc.lane || '') && /^[0-9a-f]{40}$/.test(pc.core || ''))) bad.push('meta parent_commit lane/core');
for (const k of ['shot', 'character', 'step', 'version']) if (meta[k] !== { shot: SHOT, character: CHAR, step: STEP, version: VER }[k]) bad.push(`meta ${k} ${meta[k]} != path`);
let pins = 0, pinBad = 0;
const dp = path.join(dir, 'deps.json'); if (!fs.existsSync(dp)) bad.push('deps.json missing'); else { const deps = J(dp);
  for (const [k, v] of Object.entries(deps)) { if (!v || typeof v !== 'object' || !v.path) continue; pins++;
    if (/latest/i.test(JSON.stringify(v)) || /(^|\/)work\//.test(v.path)) { bad.push(`dep ${k} on latest or a work path`); pinBad++; continue; }
    const p = path.join(v.side === 'core' ? CORE : FILM, v.path); if (!v.sha256) { bad.push(`dep ${k} has no sha256`); pinBad++; } else if (!fs.existsSync(p)) { bad.push(`dep ${k} file missing ${v.path}`); pinBad++; } else if (sha(p) !== v.sha256) { bad.push(`dep ${k} sha256 differs`); pinBad++; } } }
const tree = crypto.createHash('sha256').update(files.filter((f) => fs.statSync(path.join(dir, f)).isFile()).map((f) => `${f} ${sha(path.join(dir, f))}`).join('\n')).digest('hex');
const sp = path.join(stepDir, 'status.json'); let rec = null; try { const st = J(sp); rec = (st.history || [st]).filter((h) => h.version === VER && h.tree_sha256).pop()?.tree_sha256; } catch (e) { /* none */ }
if (!rec) bad.push('status.json has no publish tree sha256 for this version'); else if (rec !== tree) bad.push('publish tree sha256 differs from status.json');
const line = `${rel}: ${files.length} files, meta sha256 ${[...listed].length}/${files.length - 1}, deps ${pins} pins (${pinBad} bad), versions ${nums.length}, tree ${tree.slice(0, 10)}`;
if (process.env.GATE_DEBUG) console.error(JSON.stringify({ bad }));
out(!bad.length, bad.length ? `${line}; ${bad.length} findings, first: ${bad[0]}` : line);
})(); } catch (e) { closed(`error ${e.message}`); }
