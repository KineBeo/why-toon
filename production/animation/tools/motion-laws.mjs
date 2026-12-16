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
// G31 laws (SOP 02 K6, K11; SOP 04 K7, K8, K10): the 9 motion laws as numbers on the take's channels (take-v1 tracks), each with at least lane.law_min_samples samples.
// Law thresholds are the estimates of FILM/production/layout/v001/motion-laws.mjs (read only, same names); only sample count and waiver limits are lane params.
const MINS = P('law_min_samples'), WAIV = P('waivers_max_per_shot');
const T = { SEG_V: 0.15, SEG_MIN: 6, SLOW_MAX: 0.85, ACT_V: 0.12, TWIN_CORR: 0.9, TWIN_MAX: 0.25, HOLD_V: 0.12, HOLD_MIN: 5, HOLD_SHARE: 0.10, SNAP_MIN: 1.4, DEAD_AMP: 0.0005, BAD_HOLD_SHARE: 0.34, DEAD_FR: 30, LOA_MIN: 8, LOA_VAR: 3, SQ_MIN: 0.03, PRE: 8, POST: 10, BIG_ARM: 0.25, ANT_MIN: 0.04, OVS_MIN: 0.02, AO_SHARE: 0.5, ARC_MIN: 0.06, ARC_CHORD: 0.15, NOODLE: 0.15 };
const cur = loadCurves(); const { ch, interp, kind } = channels(cur);
if (kind !== 'take-v1') closed(`laws are measured on take-v1 tracks; ${path.relative(FILM, takeDir())} is ${kind} (convert it to take-v1 first)`);
const f0 = cur.frame_range[0], f1 = cur.frame_range[1], N = f1 - f0 + 1;
const sc = (n) => (ch[n] ? series(ch[n], f0, f1, interp) : null);
const pt = (t) => { const x = sc(t + '.0'), y = sc(t + '.1'), z = sc(t + '.2'); return x && y && z ? x.map((_, i) => [x[i], y[i], z[i]]) : null; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const spd = (p) => p.map((q, i) => (i ? dist(q, p[i - 1]) * 30 : 0));
const HR = pt('hand_right'), HL = pt('hand_left'), RT = pt('root'), ER = pt('elbow_right'), EL = pt('elbow_left');
const HD = [0, 1, 2].map((i) => sc('head.' + i)), BD = [0, 1, 2, 3, 4, 5, 6].map((i) => sc('body.' + i));
if (!HR || !HL || !RT || !HD[0] || !BD[0]) closed('take lacks hand_right, hand_left, root, head or body tracks');
const segsOf = (v) => { const r = []; let a = -1; for (let i = 0; i <= v.length; i++) { const on = i < v.length && v[i] > T.SEG_V; if (on && a < 0) a = i; if (!on && a >= 0) { if (i - a >= T.SEG_MIN) r.push([a, i - 1]); a = -1; } } return r; };
const med = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
const SP = { R: spd(HR), L: spd(HL) }, PT = { R: HR, L: HL }, SG = { R: segsOf(SP.R), L: segsOf(SP.L) };
const laws = {};
const put = (id, name, ok, val, n) => { laws[id] = { name, ok, val, n }; };
{ const ratios = []; for (const s of ['R', 'L']) for (const [a, b] of SG[s]) { const L = b - a + 1, k = Math.max(1, Math.round(L * 0.2)), ends = mean([...SP[s].slice(a, a + k), ...SP[s].slice(b - k + 1, b + 1)]), mid = mean(SP[s].slice(a + Math.round(L * 0.3), b - Math.round(L * 0.3) + 1)); if (mid > 0) ratios.push(ends / mid); }
  const v = med(ratios); put('LAW-1', 'SLOW-IN/OUT', v < T.SLOW_MAX, v.toFixed(2), ratios.length); }
{ const wins = []; for (let a = 0; a + 30 <= N; a += 30) { const r = SP.R.slice(a, a + 30), l = SP.L.slice(a, a + 30); if (Math.sqrt(mean(r.map((x) => x * x))) < T.ACT_V || Math.sqrt(mean(l.map((x) => x * x))) < T.ACT_V) continue;
    wins.push(pearson(r, l) > T.TWIN_CORR && pearson(HR.slice(a, a + 30).map((p) => p[1]), HL.slice(a, a + 30).map((p) => p[1])) > T.TWIN_CORR); }
  const share = wins.filter(Boolean).length / (wins.length || 1); put('LAW-2', 'NO-TWINNING', share <= T.TWIN_MAX, share.toFixed(2), wins.length); }
const all = [SP.R, SP.L, spd(RT), spd(HD.map((_, i) => 0).length ? HD[0].map((_, i) => [HD[0][i], HD[1][i], HD[2][i]]) : [])].map((s) => s);
const still = []; for (let i = 0; i < N; i++) still.push(all.every((s) => (s[i] || 0) < T.HOLD_V)); const holds = [];
{ let a = -1; for (let i = 0; i <= N; i++) { if (i < N && still[i] && a < 0) a = i; if ((i === N || !still[i]) && a >= 0) { if (i - a >= T.HOLD_MIN) holds.push([a, i - 1]); a = -1; } } }
const amp = (h) => { const [a, b] = h; let m = 0; for (const p of [HR, HL, RT]) { const seg = p.slice(a, b + 1); const c = [0, 1, 2].map((k) => mean(seg.map((q) => q[k]))); m = Math.max(m, Math.sqrt(mean(seg.map((q) => ((q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2))))); } return m; };
{ const share = holds.reduce((s, h) => s + h[1] - h[0] + 1, 0) / N; const mv = [...SG.R, ...SG.L].map(([a, b], i) => { const s = (i < SG.R.length ? SP.R : SP.L).slice(a, b + 1); return Math.max(...s) / mean(s); }); const snap = mean(mv);
  const bigH = holds.filter((h) => h[1] - h[0] >= 9), dead = bigH.filter((h) => amp(h) < T.DEAD_AMP).length, bad = bigH.length ? dead / bigH.length : 0;
  put('LAW-3', 'SNAPPY-HOLDS', share >= T.HOLD_SHARE && snap >= T.SNAP_MIN && bad <= T.BAD_HOLD_SHARE, `hold ${(share * 100).toFixed(0)}% snap ${snap.toFixed(2)} dead ${dead}/${bigH.length}`, holds.length);
  const long = holds.filter((h) => h[1] - h[0] + 1 >= T.DEAD_FR); put('ANTI-2', 'DEAD-PAUSE', !long.some((h) => amp(h) < T.DEAD_AMP), `${long.filter((h) => amp(h) < T.DEAD_AMP).length} dead of ${long.length} holds >= 1 s`, long.length); }
{ const bend = HD[0].map((_, i) => Math.abs(BD[1][i] + BD[4][i]) * 180 / Math.PI), p90 = pct(bend, 0.9), vr = p90 - pct(bend, 0.1); let ex = 0; for (let i = 1; i + 1 < N; i++) if ((bend[i] - bend[i - 1]) * (bend[i + 1] - bend[i]) < 0 && Math.abs(bend[i] - bend[i - 1]) > 0.1) ex++;
  put('LAW-4', 'LINE-OF-ACTION', p90 >= T.LOA_MIN && vr >= T.LOA_VAR, `bend p90 ${p90.toFixed(1)} deg, spread ${vr.toFixed(1)} deg`, ex); }
{ const dev = BD[5].map((v) => Math.abs(v - 1)), a = pct(dev, 0.95); let runs = 0, on = false; for (const d of dev) { if (d > a * 0.5 && !on) { runs++; on = true; } if (d <= a * 0.5) on = false; }
  put('LAW-5', 'SQUASH-STRETCH', a >= T.SQ_MIN, `stretch p95 ${(a * 100).toFixed(1)}%`, runs); }
{ let moves = 0, ant = 0, ovs = 0, arcs = []; for (const s of ['R', 'L']) for (const [a, b] of SG[s]) { const p = PT[s], chord = dist(p[a], p[b]); if (chord < T.ARC_CHORD) continue; const u = [0, 1, 2].map((k) => (p[b][k] - p[a][k]) / chord), prj = (q, o) => (q[0] - o[0]) * u[0] + (q[1] - o[1]) * u[1] + (q[2] - o[2]) * u[2];
    let dv = 0; for (let i = a; i <= b; i++) { const w = [0, 1, 2].map((k) => p[i][k] - p[a][k]), t = prj(p[i], p[a]); dv = Math.max(dv, Math.hypot(w[0] - t * u[0], w[1] - t * u[1], w[2] - t * u[2])); } arcs.push(dv / chord);
    if (chord < T.BIG_ARM) continue; moves++; let mn = 0, mx = 0; for (let i = Math.max(0, a - T.PRE); i < a; i++) mn = Math.min(mn, prj(p[i], p[a])); for (let i = b; i <= Math.min(N - 1, b + T.POST); i++) mx = Math.max(mx, prj(p[i], p[b]));
    if (-mn >= T.ANT_MIN * chord) ant++; if (mx >= T.OVS_MIN * chord) ovs++; }
  put('LAW-6', 'ANTICIPATION-OVERSHOOT', moves > 0 && ant / moves >= T.AO_SHARE && ovs / moves >= T.AO_SHARE, `anticipation ${ant}/${moves} overshoot ${ovs}/${moves}`, moves);
  put('LAW-7', 'ARCS', arcs.length > 0 && med(arcs) >= T.ARC_MIN, `median deviation ${med(arcs).toFixed(3)}`, arcs.length); }
{ if (!ER || !EL) put('ANTI-1', 'NOODLE-ARMS', false, 'no elbow tracks', 0); else { let cvM = 0; for (const [h, e] of [[HR, ER], [HL, EL]]) { const d = h.map((q, i) => dist(q, e[i])), m = mean(d); cvM = Math.max(cvM, Math.sqrt(mean(d.map((x) => (x - m) ** 2))) / m); } put('ANTI-1', 'NOODLE-ARMS', cvM <= T.NOODLE, `forearm length cv max ${cvM.toFixed(3)}`, N); } }
// waivers: only a status.json entry with gate, frame range and sign-off hash counts; free text never does
let waived = 0; const sp = path.join(path.dirname(takeDir()), 'status.json');
if (fs.existsSync(sp)) { const st = J(sp), w = st.waivers || []; for (const x of w) if (x && x.gate && Array.isArray(x.frames) && x.signoff_hash) waived++; else closed('waiver entry without gate, frames and signoff_hash'); if (waived > WAIV) closed(`${waived} waivers over lane.waivers_max_per_shot ${WAIV}`); }
const ids = ['LAW-1', 'LAW-2', 'LAW-3', 'LAW-4', 'LAW-5', 'LAW-6', 'LAW-7', 'ANTI-1', 'ANTI-2'];
const rows = ids.map((id) => ({ id, ...laws[id], low: laws[id].n < MINS })), fails = rows.filter((r) => !r.ok || r.low);
const pass = rows.length - fails.length + Math.min(waived, fails.length);
const line = `${rows.filter((r) => r.ok && !r.low).length}/9 laws PASS${waived ? `, ${waived} signed waiver` : ''} (samples ${rows.map((r) => r.n).join(',')} need >= ${MINS})`;
if (process.env.GATE_DEBUG) console.error(JSON.stringify(rows));
out(pass >= 9, fails.length ? `${line}; first: ${fails[0].id} ${fails[0].name} ${fails[0].low ? `only ${fails[0].n} samples` : fails[0].val}` : line);
})(); } catch (e) { closed(`error ${e.message}`); }
