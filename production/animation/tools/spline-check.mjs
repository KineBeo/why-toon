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
// G30 spline (SOP 04 K1, K4, K5, K6, K9; SOP 06 K5): breakdowns, pose drift, overshoot, second-derivative flips, settle, follow-through.
const BG = P('breakdown_gap_frames'), DRIFT = P('spline_pose_drift_max'), OVS = P('overshoot_key_share_max'), SET = P('settle_frames');
const FT = P('follow_through_min_ratio'), CORR = P('follow_shape_corr_max');
const cur = loadCurves(); const { ch, interp, kind, act } = channels(cur);
const names = Object.keys(ch); if (!names.length) closed('take has no channels');
const f0 = Math.min(...names.map((n) => ch[n][0][0])), f1 = Math.max(...names.map((n) => ch[n][ch[n].length - 1][0]));
const bad = [];
// 1 breakdowns: story pairs further apart than BG frames with a move between them need a breakdown key inside
let pairs = 0, noBd = 0;
const frames = [...new Set(names.flatMap((n) => ch[n].map((k) => k[0])))].sort((a, b) => a - b);
const story = act?.story?.length ? [...act.story].sort((a, b) => a - b) : frames;
const moveBetween = (a, b) => names.some((n) => Math.abs(evalKeys(ch[n], b, 'linear') - evalKeys(ch[n], a, 'linear')) > DRIFT);
const bdFrames = act?.breakdowns?.length ? act.breakdowns.filter((f) => frames.includes(f)) : frames;
for (let i = 0; i + 1 < story.length; i++) {
  const a = story[i], b = story[i + 1]; if (b - a <= BG || !moveBetween(a, b)) continue; pairs++;
  if (!bdFrames.some((f) => f > a && f < b)) { noBd++; bad.push(`no breakdown f${a}-f${b}`); }
}
// 2 pose drift against the stepped blocking pose (acts takes only; a take-v1 has no blocking sibling)
let drift = 0, driftN = 0, driftMax = 0, driftNote = '';
if (kind === 'acts') {
  const bl = stepDirs('02-blocking'); if (!bl.length) closed('no 02-blocking version to measure pose drift against');
  const bc = channels(loadCurves('02-blocking', bl[bl.length - 1])).ch;
  const storySet = new Set(act?.story || []);
  for (const n of names) if (bc[n]) for (const k of bc[n]) { if (storySet.size && !storySet.has(k[0])) continue; driftN++; const d = Math.abs(evalKeys(ch[n], k[0], interp) - k[1]); driftMax = Math.max(driftMax, d); if (d > DRIFT) { drift++; if (drift === 1) bad.push(`drift ${n} f${k[0]} ${d.toFixed(3)}`); } }
} else driftNote = ' drift n/a (take-v1 has no blocking sibling)';
// 3 overshoot outside neighbour keys, 5 second-derivative flips inside a segment
let osKeys = 0, allKeys = 0, outside = 0, flips = 0;
const flipsOf = (s) => { let n = 0, last = 0; for (let i = 1; i + 1 < s.length; i++) { const d2 = s[i - 1] - 2 * s[i] + s[i + 1]; if (Math.abs(d2) < 1e-9) continue; const sg = Math.sign(d2); if (last && sg !== last) n++; last = sg; } return n; };
for (const n of names) for (let i = 1; i < ch[n].length; i++) {
  const [fa, va] = ch[n][i - 1], [fb, vb, e] = ch[n][i]; allKeys++; if (e === 'os') osKeys++;
  const m = e || interp; if (m === 'step' || fb - fa < 2) continue;
  const s = series(ch[n], fa, fb, interp), lo = Math.min(va, vb) - 1e-9, hi = Math.max(va, vb) + 1e-9;
  if (m !== 'os' && s.some((v) => v < lo || v > hi)) { outside++; if (outside === 1) bad.push(`outside keys ${n} f${fa}-f${fb} (${e || interp})`); }
  const prof = []; for (let f = fa; f <= fb; f++) prof.push((EASE[m] || ((u) => u))((f - fa) / (fb - fa)));
  const allowed = m === 'spline' ? 9 : flipsOf(prof), got = flipsOf(s);
  if (Math.abs(vb - va) > 1e-9 && got > allowed) { flips++; if (flips === 1) bad.push(`d2 flips ${n} f${fa}-f${fb} ${got}>${allowed}`); }
}
// take-v1 keys carry no ease tags and the take is linear between keys, so overshoot and kinks are measured on the keys themselves:
// (a) a key outside its channel's own 2..98 percentile band by more than the band's own width (at least the pose drift limit) is an unmarked overshoot, (b) more than hold_reversals_max slope reversals (legs over 40x the channel's median key step, at least the drift limit) inside 10 frames is a d2 flip.
let keyOut = 0, keyKink = 0;
if (kind === 'take-v1') {
  const HR = P('hold_reversals_max');
  for (const n of names) { const k = ch[n]; if (k.length < 20) continue;
    const vs = k.map((x) => x[1]).sort((a, b) => a - b), lo = vs[Math.floor(0.02 * vs.length)], hi = vs[Math.ceil(0.98 * vs.length) - 1];
    const wd = Math.max(hi - lo, DRIFT); for (const [f, v] of k) if (v > hi + wd || v < lo - wd) { keyOut++; if (keyOut === 1) bad.push(`key outside channel band ${n} f${f} ${v.toFixed(3)} not in [${lo.toFixed(3)}, ${hi.toFixed(3)}]`); }
    const steps = k.slice(1).map((x, i) => Math.abs(x[1] - k[i][1])).sort((a, b) => a - b), leg = Math.max(DRIFT, 40 * steps[Math.floor(steps.length / 2)]);
    const rev = []; let last = 0;
    for (let i = 1; i < k.length; i++) { const d = k[i][1] - k[i - 1][1]; if (Math.abs(d) < leg) continue; const sg = Math.sign(d); if (last && sg !== last) rev.push(k[i - 1][0]); last = sg; }
    for (const f of rev) { const c = rev.filter((g) => g >= f && g < f + 10).length; if (c > HR) { keyKink++; if (keyKink === 1) bad.push(`kink ${n} f${f} ${c} reversals in 10 frames > ${HR}`); break; } } }
  outside += keyOut; flips += keyKink;
}
const share = osKeys / (allKeys || 1);
if (share > OVS) bad.push(`overshoot keys ${osKeys}/${allKeys} > ${OVS}`);
// 4 settle: frames from the peak of an overshoot segment until the value is back inside DRIFT of its key
let settleN = 0, settleBad = 0, settleList = [];
for (const n of names) for (let i = 1; i < ch[n].length; i++) { const [fa, va] = ch[n][i - 1], [fb, vb, e] = ch[n][i]; if (e !== 'os' || Math.abs(vb - va) < 1e-9) continue;
  const s = series(ch[n], fa, fb, interp).map((v) => Math.abs(v - vb)); let pk = 0; s.forEach((d, j) => { if (d > s[pk] && (s[j] > 0)) pk = j; });
  const over = series(ch[n], fa, fb, interp); let pj = -1, mx = 0; over.forEach((v, j) => { const d = (v - vb) * Math.sign(vb - va); if (d > mx) { mx = d; pj = j; } });
  if (pj < 0 || mx <= 0) continue; let k = pj; while (k < over.length && Math.abs(over[k] - vb) > DRIFT * Math.abs(vb - va)) k++; const fr = k - pj; settleN++; settleList.push(fr);
  if (fr < SET[0] || fr > SET[1]) { settleBad++; if (settleBad === 1) bad.push(`settle ${n} f${fa}-f${fb} ${fr} frames`); } }
// 6 follow-through: child amplitude against the parent and shape correlation at the best lag
const PAIRS = kind === 'acts' ? [['chest', 'head_pitch'], ['twist', 'head_yaw'], ['roll', 'head_roll'], ['lean', 'head_pitch']] : [['body.4', 'head.1'], ['body.2', 'head.0'], ['body.3', 'head.2'], ['body.1', 'head.1']];
let ftN = 0, ftBad = 0, ftMin = 9, corrMax = -9;
for (const [p, c] of PAIRS) { if (!ch[p] || !ch[c]) continue; const sp = series(ch[p], f0, f1, interp), sc = series(ch[c], f0, f1, interp), ap = Math.max(...sp) - Math.min(...sp), ac = Math.max(...sc) - Math.min(...sc);
  if (ap < DRIFT) continue; ftN++; const ratio = ac / ap; let best = -9; for (let lag = 0; lag <= SET[1]; lag++) best = Math.max(best, pearson(sp.slice(0, sp.length - lag), sc.slice(lag)));
  ftMin = Math.min(ftMin, ratio); corrMax = Math.max(corrMax, best); if (ratio < FT || best > CORR) { ftBad++; bad.push(`follow ${p}->${c} ratio ${ratio.toFixed(2)} corr ${best.toFixed(2)}`); } }
if (!ftN) bad.push('no parent/child pair with motion to measure follow-through');
if (process.env.GATE_DEBUG) console.error(JSON.stringify({ bad }));
const line = `${path.relative(FILM, takeDir())} ${kind}: breakdown pairs ${pairs} missing ${noBd}; drift max ${driftMax.toFixed(3)} (${drift}/${driftN} over ${DRIFT})${driftNote}; outside keys ${outside}; d2 flips ${flips}; overshoot keys ${osKeys}/${allKeys} (${share.toFixed(2)}); settle ${settleN} measured ${settleBad} bad [${settleList.slice(0, 6)}]; follow ${ftN} pairs min ratio ${ftN ? ftMin.toFixed(2) : 'n/a'} max corr ${ftN ? corrMax.toFixed(2) : 'n/a'}`;
out(!bad.length, bad.length ? `${line}; first: ${bad[0]}` : line);
})(); } catch (e) { closed(`error ${e.message}`); }
