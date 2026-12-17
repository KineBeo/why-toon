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
// G42 dailies (SOP 08 K1, K2, K4, K6 to K8, K10, K11): folder name, explicit versions in the playlist, notes with frames, 0 open notes on a version up for approval, reviewer differs from builder, partner takes unchanged.
const root = path.join(LANE, 'dailies'); if (!fs.existsSync(root)) closed('dailies folder missing');
const bad = [], NAME = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*$/;
const dirs = fs.readdirSync(root).filter((d) => fs.statSync(path.join(root, d)).isDirectory());
for (const d of dirs) if (!NAME.test(d)) bad.push(`dailies folder name ${d}`);
const mine = []; let items = 0;
for (const d of dirs) { const pp = path.join(root, d, 'playlist.json'); if (!fs.existsSync(pp)) { bad.push(`${d}: no playlist.json`); continue; } const pl = J(pp);
  for (const it of pl.items || []) { items++; if (!/^v\d{3}$/.test(it.version || '')) bad.push(`${d}: playlist entry ${it.step || '?'} version "${it.version}"`); if (it.shot === SHOT && it.character === CHAR && it.step === STEP && it.version === VER) mine.push(d); } }
if (!mine.length) bad.push(`no dailies playlist entry for ${SHOT}/${CHAR}/${STEP}/${VER}`);
let notes = 0, noFrame = 0, open = 0, rev = null, bld = null;
for (const d of mine) { const np = path.join(root, d, 'notes.json'); if (!fs.existsSync(np)) { bad.push(`${d}: notes.json missing`); continue; } const nj = J(np);
  for (const n of nj.notes || []) { notes++; if (!(Number.isInteger(n.frame) || (Array.isArray(n.frames) && n.frames.length === 2))) { noFrame++; bad.push(`note ${n.id || '?'} has no frame or range`); } if (!n.id) bad.push('note without id'); if (/^open$/i.test(n.status || '')) open++; }
  rev = nj.reviewer; bld = nj.builder; if (!rev || !bld) bad.push(`${d}: notes.json lacks reviewer or builder id`); else if (rev === bld) bad.push(`reviewer ${rev} equals builder ${bld}`);
  if (Array.isArray(nj.brief_builder_notes) && nj.brief_builder_notes.length) bad.push(`brief holds ${nj.brief_builder_notes.length} builder notes`); }
let st = null; try { st = J(path.join(path.dirname(takeDir()), 'status.json')); } catch (e) { /* none */ }
if (open && st && /^(review|pending[_ ]?director|approved)$/i.test(st.status || '') && st.version === VER) bad.push(`${open} open notes on ${VER} proposed for approval`);
let partners = 0; try { const deps = J(path.join(takeDir(), 'deps.json')); for (const [k, v] of Object.entries(deps)) if (/^partner/.test(k) && v.path) { partners++; const p = path.join(FILM, v.path); if (!fs.existsSync(p) || sha(p) !== v.sha256) bad.push(`other character's take moved (${k})`); } } catch (e) { bad.push('deps.json unreadable'); }
const line = `${dirs.length} dailies folders, ${items} playlist items, ${mine.length} for this version, ${notes} notes (${noFrame} without frame, ${open} open), partner takes ${partners} checked`;
if (process.env.GATE_DEBUG) console.error(JSON.stringify({ bad }));
out(!bad.length, bad.length ? `${line}; ${bad.length} findings, first: ${bad[0]}` : line);
})(); } catch (e) { closed(`error ${e.message}`); }
