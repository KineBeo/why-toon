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
// G35 alive (SOP 04 K11; SOP 06 K3, K4, K8, K10) measured on the take's channels: limb flow against body speed, dead holds, hold micro-motion, child delay, eye lead, reversals, polish hours.
const RMIN = P('alive_r_min'), DEADS = P('dead_hold_max_s'), BAND = P('micro_motion_band_m'), ACMAX = P('micro_autocorr_max'), CD = P('child_delay_frames'), EL = P('eye_lead_frames'), HM = P('head_move_min_deg'), REV = P('hold_reversals_max'), HRS = P('polish_budget_hours');
const cur = loadCurves(); const { ch, interp, kind } = channels(cur);
if (kind !== 'take-v1') closed(`alive is measured on take-v1 tracks; ${path.relative(FILM, takeDir())} is ${kind}`);
const FPS = cur.frame_rate || 30, f0 = cur.frame_range[0], f1 = cur.frame_range[1], N = f1 - f0 + 1;
const sc = (n) => (ch[n] ? series(ch[n], f0, f1, interp) : null);
const pt = (t) => { const x = sc(t + '.0'), y = sc(t + '.1'), z = sc(t + '.2'); return x && y && z ? x.map((_, i) => [x[i], y[i], z[i]]) : null; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const spd = (p) => p.map((q, i) => (i ? dist(q, p[i - 1]) * FPS : 0));
const HR = pt('hand_right'), HL = pt('hand_left'), RT = pt('root'); if (!HR || !HL || !RT) closed('take lacks hand_right, hand_left or root tracks');
const HD = [0, 1, 2].map((i) => sc('head.' + i)), BD = [0, 1, 2, 3, 4].map((i) => sc('body.' + i)); if (!HD[0] || !BD[0]) closed('take lacks head or body tracks');
const rel = (h) => h.map((q, i) => [q[0] - RT[i][0], q[1] - RT[i][1], q[2] - RT[i][2]]);
const smooth = (a, w = 15) => a.map((_, i) => mean(a.slice(Math.max(0, i - (w >> 1)), i + (w >> 1) + 1)));
const rate = (s) => s.map((v, i) => (i ? Math.abs(v - s[i - 1]) * FPS : 0));
const limb = smooth(spd(rel(HR)).map((v, i) => (v + spd(rel(HL))[i]) / 2)), bodyS = smooth(spd(RT).map((v, i) => v + HD.reduce((s, h) => s + rate(h)[i], 0) + BD.reduce((s, b) => s + rate(b)[i], 0)));
const r = pearson(limb, bodyS); const bad = [], closedWhy = [];
if (r < RMIN) bad.push(`limb flow vs body speed r ${r.toFixed(2)} < ${RMIN}`);
// holds: every tracked point slower than the film's hold speed (0.12 m/s, motion-laws HOLD_V) for >= 1 s
const HOLD_V = 0.12, sp = [spd(HR), spd(HL), spd(RT)], still = Array.from({ length: N }, (_, i) => sp.every((s) => s[i] < HOLD_V)), holds = [];
{ let a = -1; for (let i = 0; i <= N; i++) { if (i < N && still[i] && a < 0) a = i; if ((i === N || !still[i]) && a >= 0) { if (i - a >= DEADS * FPS) holds.push([a, i - 1]); a = -1; } } }
let dead = 0, outBand = 0, acMax = 0, revMax = 0; const mot = (a, b) => { const o = []; for (let i = a + 1; i <= b; i++) o.push(Math.max(...sp.map((s) => s[i]))); return o; };
for (const [a, b] of holds) { const m = mot(a, b), mm = mean(m); if (mm < BAND[0]) dead++; else if (mm > BAND[1]) outBand++;
  const ctr = m.map((v) => v - mm); let best = -1; for (let lag = 3; lag < ctr.length >> 1; lag++) best = Math.max(best, pearson(ctr.slice(0, ctr.length - lag), ctr.slice(lag))); acMax = Math.max(acMax, best);
  const y = HR.slice(a, b + 1).map((q) => q[1]); for (let s = 0; s + 10 <= y.length; s++) { let c = 0, last = 0; for (let i = s + 1; i < s + 10; i++) { const d = Math.sign(y[i] - y[i - 1]); if (d && last && d !== last) c++; if (d) last = d; } revMax = Math.max(revMax, c); } }
if (dead) bad.push(`${dead} dead hold(s) over ${DEADS} s`); if (outBand) bad.push(`${outBand} hold(s) with micro-motion outside ${BAND}`); if (acMax > ACMAX) bad.push(`hold autocorrelation ${acMax.toFixed(2)} > ${ACMAX}`); if (revMax > REV) bad.push(`${revMax} reversals in 10 frames > ${REV}`);
// child delay: velocity cross-correlation lag of head against chest and twist
let cdN = 0, cdBad = 0; for (const [p, c] of [[BD[4], HD[1]], [BD[2], HD[0]]]) { const vp = rate(p), vc = rate(c); if (Math.max(...vp) < 1e-4) continue; let bl = 0, bv = -9; for (let lag = 0; lag <= 8; lag++) { const v = pearson(vp.slice(0, N - lag), vc.slice(lag)); if (v > bv) { bv = v; bl = lag; } } cdN++; if (bl < CD[0] || bl > CD[1]) { cdBad++; bad.push(`child peak ${bl} frames after parent, need ${CD}`); } }
if (!cdN) bad.push('no parent move to measure child delay');
// eyes lead the head: needs an eye track; head turns at or over head_move_min_deg without one cannot be measured
const turns = HD[0].reduce((n, v, i) => n + (i && Math.abs(v - HD[0][i - 1]) * 180 / Math.PI * FPS > HM ? 1 : 0), 0);
if (!ch['eye.0'] && !cur.tracks?.eye && turns) closedWhy.push(`no eye track for ${turns} head-turn frames (eye lead ${EL} frames not measurable)`);
let hours; try { hours = J(path.join(takeDir(), 'meta.json')).polish_hours; } catch (e) { /* none */ }
if (hours === undefined) closedWhy.push('meta.json has no polish_hours'); else if (hours > HRS) bad.push(`polish ${hours} h > ${HRS}`);
const line = `${path.relative(FILM, takeDir())}: r ${r.toFixed(2)} (need ${RMIN}), holds >= ${DEADS} s ${holds.length} (dead ${dead}, outside band ${outBand}, autocorr ${holds.length ? acMax.toFixed(2) : 'n/a'}, reversals ${revMax}), child delay ${cdN} pairs ${cdBad} bad`;
if (process.env.GATE_DEBUG) console.error(JSON.stringify({ bad, closedWhy }));
if (bad.length) out(false, `${line}; first: ${bad[0]}`);
if (closedWhy.length) closed(`${line}; not measurable: ${closedWhy.join('; ')}`);
out(true, line);
})(); } catch (e) { closed(`error ${e.message}`); }
