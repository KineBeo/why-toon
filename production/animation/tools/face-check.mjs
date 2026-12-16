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
// G33 face sync (SOP 05 K2 to K6, K8 to K10): chart size, unmapped codes, lead against the voice word times, mouth rate, 1-frame pops, blink gaps. Sub-checks the take has no channel for FAIL closed.
const CHART = P('viseme_chart_min'), LEAD = P('face_lead_frames'), RATE = P('mouth_rate_max_hz'), MBP = P('mbp_hold_min_frames'), BG = P('blink_gap_s'), CV = P('blink_gap_cv_min'), DPS = P('dart_per_s'), DMIN = P('dart_min_deg');
const cur = loadCurves(); const dir = takeDir(); const FPS = cur.frame_rate || 30;
const manifestP = path.join(CORE, 'characters/faces/manifest.json'); if (!fs.existsSync(manifestP)) closed('face chart characters/faces/manifest.json missing in core');
const codes = new Set(J(manifestP).items.map((i) => i.code));
const faces = (cur.faces || []).map((x) => ({ f: x[0], code: x[1], flag: x[2] })).sort((a, b) => a.f - b.f);
if (!faces.length) closed('take has no faces track');
const bad = [], notes = [], closedWhy = [];
const unmapped = [...new Set(faces.map((x) => x.code).filter((c) => !codes.has(c)))];
if (codes.size < CHART) bad.push(`chart ${codes.size} < ${CHART}`); if (unmapped.length) bad.push(`unmapped codes ${unmapped.join(',')}`);
// lead: scene frame = voice time x fps; a face change counts when a word starts within 6 frames after it
let words = []; try { const dp = path.join(dir, 'deps.json'); const vw = J(dp).voice_words; if (vw?.path) for (const l of J(path.join(FILM, vw.path)).lines) for (const w of l.words) words.push(Math.round(w.t0 * FPS)); } catch (e) { closedWhy.push('voice word times unreadable'); }
if (!words.length && !closedWhy.length) closedWhy.push('deps.json has no voice_words');
const leads = []; for (const x of faces.slice(1)) { const w = words.filter((t) => t >= x.f - 1 && t <= x.f + 6); if (w.length) leads.push(w[0] - x.f); }
let leadMed = NaN; if (leads.length >= 3) { leadMed = [...leads].sort((a, b) => a - b)[leads.length >> 1]; if (leadMed < LEAD[0] || leadMed > LEAD[1]) bad.push(`lead median ${leadMed} outside ${LEAD}`); } else if (!closedWhy.length) closedWhy.push(`only ${leads.length} face changes at a word onset (need 3 to measure the lead)`);
// rate and pops
let rateMax = 0; for (const x of faces) rateMax = Math.max(rateMax, faces.filter((y) => y.f >= x.f && y.f < x.f + FPS).length);
if (rateMax > RATE) bad.push(`mouth/face changes ${rateMax} in 1 s > ${RATE}`);
const pops = faces.slice(1).filter((x, i) => x.f - faces[i].f < 2 && faces[i].flag !== 'snap'); if (pops.length) bad.push(`1-frame pop at f${pops[0].f}`);
// blinks
let starts = []; if (Array.isArray(cur.blinks)) starts = cur.blinks.map((b) => b[0]); else { let prev = 0; for (const x of faces) { if (x.flag === 1 && !prev) starts.push(x.f); prev = x.flag; } }
const gaps = starts.slice(1).map((s, i) => (s - starts[i]) / FPS); const gm = mean(gaps), gcv = gaps.length ? Math.sqrt(mean(gaps.map((g) => (g - gm) ** 2))) / gm : 0;
if (gaps.length < 3) closedWhy.push(`only ${starts.length} blinks to measure gaps`); else { if (gaps.some((g) => g < BG[0] || g > BG[1])) bad.push(`blink gap ${gaps.find((g) => g < BG[0] || g > BG[1]).toFixed(2)} s outside ${BG}`); if (gcv < CV) bad.push(`blink gap cv ${gcv.toFixed(2)} < ${CV}`); }
// channels this take format does not carry
if (!cur.mouth && !cur.visemes && !cur.tracks?.mouth) closedWhy.push(`no mouth-shape track, so M/B/P hold >= ${MBP} frames is not measurable`);
if (!cur.tracks?.eye && !cur.tracks?.eyes && !cur.darts) closedWhy.push(`no eye track, so darts >= ${DPS} per s at >= ${DMIN} deg are not measurable`);
const line = `${path.relative(FILM, dir)}: chart ${codes.size}/${CHART}, unmapped ${unmapped.length}, lead ${leads.length} samples median ${Number.isNaN(leadMed) ? 'n/a' : leadMed} (need ${LEAD}), max ${rateMax} changes per s (<= ${RATE}), pops ${pops.length}, blinks ${starts.length} gaps ${gaps.length ? Math.min(...gaps).toFixed(1) + '-' + Math.max(...gaps).toFixed(1) : 'n/a'} s cv ${gcv.toFixed(2)}`;
if (process.env.GATE_DEBUG) console.error(JSON.stringify({ bad, closedWhy }));
if (bad.length) out(false, `${line}; first: ${bad[0]}`);
if (closedWhy.length) closed(`${line}; not measurable: ${closedWhy.join('; ')}`);
out(true, line);
})(); } catch (e) { closed(`error ${e.message}`); }
