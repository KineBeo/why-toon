// G8 MOTION: % of pixels changed per second in the post reel, subtitle band masked (G8_MASK_Y0..Y1), per shot of the beat sheet.
// A shot under G8_MOTION_MIN_PCT on average, or any stretch of G8_STILL_STRETCH_S s or more under it, fails.
// (The rest of AC-11 G8, optical flow per character mask and NaN, is still not built: the row says so in its note.)
// `--mutants` freezes 2 s of a passing shot in memory, once on the second grid and once off it; the stretch assert must turn red for both.
// CLI: node tools/checks/G8.mjs --run <dir with post/reel.mp4> [--film F] [--topic T] [--mutants]
import path from 'node:path';
import { readJSON, writeJSON, rowResult, evDir, A, param, python, sh, REPO, parseArgs, makeCtx, nonEmpty, lockReel } from '../lib/core.mjs';

export function measure(ctx, d) {
  const L = lockReel(ctx), p = k => param(ctx, k), beats = readJSON(ctx.P(ctx.topic.beatsheet));
  const r = sh(python(ctx.film), [path.join(REPO, 'tools/checks/g8_measure.py'), '--reel', ctx.art.reel, '--w', String(p('RES_FINAL_W')), '--h', String(p('RES_FINAL_H')),
    '--mask-y0', String(p('G8_MASK_Y0')), '--mask-y1', String(p('G8_MASK_Y1')), '--mask-ref-h', String(p('G8_MASK_REF_H')), '--thr', String(p('G8_PIXEL_DELTA')), '--fps', String(L.fps)], { timeout: 600e3 });
  if (r.code) throw new Error('g8_measure.py failed: ' + r.stderr.slice(-500));
  const m = JSON.parse(r.stdout);
  m.shots = beats.map((b, i) => ({ id: b.id, from: Math.round(b.t0 * L.fps), to: i + 1 < beats.length ? Math.round(beats[i + 1].t0 * L.fps) : m.frames }));
  writeJSON(path.join(d, 'reel-measure.json'), { ...m, pct: undefined, per_shot: shotTable(ctx, m) });
  writeJSON(path.join(d, 'reel-pct.json'), m);
  return m;
}

// Per shot: mean, one number per whole second (info), and the stretches of at least G8_STILL_STRETCH_S s under the minimum.
// Stretches come from a 1 s window slid one frame at a time inside the shot (a shot under 1 s is one window of its own length):
// a run of windows under the minimum, starting at frames p..q, is a stretch of (q + window - p) / fps s. One-frame steps catch a 2 s
// freeze wherever it starts (a whole-second grid misses one at 0.5-2.5 s), and a shot's partial last second is covered by the
// window that ends on the shot's last frame, counted at its real length, never as a whole second.
export function shotTable(ctx, m) {
  const min = param(ctx, 'G8_MOTION_MIN_PCT'), need = param(ctx, 'G8_STILL_STRETCH_S'), fps = m.fps;
  return m.shots.map(s => {
    const x = m.pct.slice(s.from, s.to), n = x.length, sec = [], cum = [0];
    for (const v of x) cum.push(cum[cum.length - 1] + v);
    for (let i = 0; i < n; i += fps) { const j = Math.min(n, i + fps); sec.push(+((cum[j] - cum[i]) / (j - i)).toFixed(2)); }
    const W = Math.min(fps, n), low = [];
    for (let p = 0; p + W <= n; p++) low.push((cum[p + W] - cum[p]) / W < min);
    const runs = []; let st = null;
    low.forEach((v, p) => { if (v) { if (st === null) st = p; } else if (st !== null) { runs.push([st, p - 1 + W]); st = null; } });
    if (st !== null) runs.push([st, low.length - 1 + W]);
    return { id: s.id, mean: +((cum[n] || 0) / Math.max(1, n)).toFixed(2), seconds: sec,
      stretches: runs.filter(([a, b]) => (b - a) / fps >= need - 1e-9).map(([a, b]) => ({ from_s: +((s.from + a) / fps).toFixed(2), len_s: +((b - a) / fps).toFixed(2) })) };
  });
}

export function asserts(ctx, m) {
  const min = param(ctx, 'G8_MOTION_MIN_PCT'), need = param(ctx, 'G8_STILL_STRETCH_S'), t = shotTable(ctx, m);
  const low = t.filter(s => s.mean < min), dead = t.filter(s => s.stretches.length);
  return [
    A('MOTION.SHOT-MEAN', low.length === 0, low.length ? `${low.length} of ${t.length} under: ${low.map(s => `${s.id} ${s.mean} %`).join(', ')}` : `${t.length} of ${t.length} shots ≥ ${min} % (min ${Math.min(...t.map(s => s.mean))})`, `each shot's mean ≥ ${min} % pixels changed per frame (G8_MOTION_MIN_PCT)`),
    A('MOTION.STILL-STRETCH', dead.length === 0, dead.length ? dead.map(s => `${s.id} ${s.stretches.map(x => `${x.len_s} s from ${x.from_s} s`).join('/')}`).join('; ') : `no stretch ≥ ${need} s under ${min} %`, `no stretch ≥ ${need} s under ${min} % (G8_STILL_STRETCH_S)`),
    A('MOTION.PER-SHOT', true, t.map(s => `${s.id} ${s.mean}`).join(', '), 'per-shot mean % changed (info)'),
  ];
}

// Planted faults on the busiest passing shot, each G8_STILL_STRETCH_S s long (2 s): one frozen from a whole second of the shot, one
// starting half a second off the grid (shot start + 0.5 s + 1 frame). Both must turn STILL-STRETCH red on that shot.
export function runMutants(ctx, m) {
  const need = param(ctx, 'G8_STILL_STRETCH_S'), fps = m.fps, len = Math.round(need * fps), t = shotTable(ctx, m), before = asserts(ctx, m).find(a => a.tag === 'MOTION.STILL-STRETCH');
  const good = t.filter(s => !s.stretches.length && s.mean >= param(ctx, 'G8_MOTION_MIN_PCT')).filter(s => { const q = m.shots.find(x => x.id === s.id); return q.to - q.from >= len + 2 * fps; }).sort((a, b) => b.mean - a.mean)[0];
  if (!good) return [{ name: 'freeze-2s', caught: false, status: 'NOT_RUN', measured: 'no passing shot of 4 s or more to plant on' }];
  const sh0 = m.shots.find(s => s.id === good.id);
  return [['freeze-2s-aligned', sh0.from + fps], ['freeze-2s-misaligned', sh0.from + Math.round(fps / 2) + 1]].map(([name, a]) => {
    const pct = m.pct.map((v, i) => (i >= a && i < a + len ? 0 : v)), after = asserts(ctx, { ...m, pct }).find(x => x.tag === 'MOTION.STILL-STRETCH');
    return { name, shot: good.id, frames: [a, a + len], seconds: [+(a / fps).toFixed(2), +((a + len) / fps).toFixed(2)], must: 'MOTION.STILL-STRETCH', before: before.status === 'FAIL' ? 'FAIL (already red on other shots)' : before.status, status: after.status, measured: after.measured,
      caught: after.status === 'FAIL' && after.measured.includes(good.id) };
  });
}

export async function run(ctx) {
  const d = evDir(ctx, 'G8');
  if (!nonEmpty(ctx.art.reel)) return rowResult('G8', { asserts: [A('MOTION.INPUT', false, 'post/reel.mp4 missing', 'the final file exists')], samples: { n: 0, expected: 1, what: 'reel frames' }, note: 'post step output missing' });
  const m = measure(ctx, d), L = lockReel(ctx);
  return rowResult('G8', { asserts: asserts(ctx, m), samples: { n: m.frames, expected: L.frames - param(ctx, 'LEN_TOL_FRAMES'), what: 'reel frames' }, evidence: [path.join(d, 'reel-measure.json')],
    note: 'first real G8 measurement: pixel change per second only; optical flow per character mask and NaN are not built yet' });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = parseArgs(process.argv.slice(2)), out = path.resolve(a.run);
  const ctx = makeCtx({ film: a.film, topic: a.topic, stage: 'check', out });
  const row = await run(ctx), res = { row };
  for (const x of row.asserts) console.log(`[${x.status}] ${x.tag}: ${x.measured} (limit ${x.limit})`);
  if (a.mutants) {
    res.mutants = runMutants(ctx, readJSON(path.join(evDir(ctx, 'G8'), 'reel-pct.json')));
    for (const x of res.mutants) console.log(`MUTANT ${x.name} on ${x.shot} frames ${x.frames}: ${x.caught ? 'CAUGHT' : 'MISSED'} (${x.measured})`);
  }
  writeJSON(path.join(evDir(ctx, 'G8'), 'result.json'), res);
  process.exit(res.mutants && res.mutants.some(x => !x.caught) ? 1 : 0);
}
