// G8 MOTION: % of pixels changed per second in the post reel, subtitle band masked (G8_MASK_Y0..Y1), per shot of the beat sheet.
// A shot under G8_MOTION_MIN_PCT on average, or any stretch of G8_STILL_STRETCH_S s or more under it, fails.
// (The rest of AC-11 G8, optical flow per character mask and NaN, is still not built: the row says so in its note.)
// `--mutants` freezes 2 s of a passing shot in memory; the stretch assert must turn red.
// CLI: node tools/checks/G8.mjs --run <dir with post/reel.mp4> [--film F] [--topic T] [--mutants]
import path from 'node:path';
import { readJSON, writeJSON, rowResult, evDir, A, param, python, sh, REPO, parseArgs, makeCtx, nonEmpty, lockReel } from '../lib/core.mjs';

export function measure(ctx, d) {
  const L = lockReel(ctx), p = k => param(ctx, k), beats = readJSON(ctx.P(ctx.topic.beatsheet));
  const r = sh(python(ctx.film), [path.join(REPO, 'tools/checks/g8_measure.py'), '--reel', ctx.art.reel, '--w', String(p('RES_FINAL_W')), '--h', String(p('RES_FINAL_H')),
    '--mask-y0', String(p('G8_MASK_Y0')), '--mask-y1', String(p('G8_MASK_Y1')), '--thr', String(p('G8_PIXEL_DELTA')), '--fps', String(L.fps)], { timeout: 600e3 });
  if (r.code) throw new Error('g8_measure.py failed: ' + r.stderr.slice(-500));
  const m = JSON.parse(r.stdout);
  m.shots = beats.map((b, i) => ({ id: b.id, from: Math.round(b.t0 * L.fps), to: i + 1 < beats.length ? Math.round(beats[i + 1].t0 * L.fps) : m.frames }));
  writeJSON(path.join(d, 'reel-measure.json'), { ...m, pct: undefined, per_shot: shotTable(ctx, m) });
  writeJSON(path.join(d, 'reel-pct.json'), m);
  return m;
}

// Per shot: mean, one number per whole second, and the stretches (runs of seconds under the minimum) of at least G8_STILL_STRETCH_S s.
export function shotTable(ctx, m) {
  const min = param(ctx, 'G8_MOTION_MIN_PCT'), need = param(ctx, 'G8_STILL_STRETCH_S'), fps = m.fps;
  return m.shots.map(s => {
    const x = m.pct.slice(s.from, s.to), sec = [];
    for (let i = 0; i < x.length; i += fps) { const w = x.slice(i, i + fps); sec.push(+(w.reduce((a, b) => a + b, 0) / w.length).toFixed(2)); }
    const stretches = []; let st = null;
    sec.forEach((v, i) => { if (v < min) { if (st === null) st = i; } else if (st !== null) { stretches.push([st, i]); st = null; } });
    if (st !== null) stretches.push([st, sec.length]);
    return { id: s.id, mean: +(x.reduce((a, b) => a + b, 0) / Math.max(1, x.length)).toFixed(2), seconds: sec,
      stretches: stretches.filter(([a, b]) => b - a >= need).map(([a, b]) => ({ from_s: +(s.from / fps + a).toFixed(1), len_s: b - a })) };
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

// Freeze 2 s (G8_STILL_STRETCH_S) in the middle of the busiest shot: that shot must turn red on STILL-STRETCH.
export function runMutants(ctx, m) {
  const need = param(ctx, 'G8_STILL_STRETCH_S'), t = shotTable(ctx, m), before = asserts(ctx, m).find(a => a.tag === 'MOTION.STILL-STRETCH');
  const good = t.filter(s => !s.stretches.length && s.mean >= param(ctx, 'G8_MOTION_MIN_PCT')).sort((a, b) => b.mean - a.mean)[0];
  if (!good) return [{ name: 'freeze-2s', caught: false, status: 'NOT_RUN', measured: 'no passing shot to plant on' }];
  const sh0 = m.shots.find(s => s.id === good.id), a = Math.round((sh0.from + sh0.to) / 2 - need * m.fps), pct = m.pct.map((v, i) => (i >= a && i < a + 2 * need * m.fps ? 0 : v));
  const after = asserts(ctx, { ...m, pct }).find(x => x.tag === 'MOTION.STILL-STRETCH');
  return [{ name: 'freeze-2s', shot: good.id, frames: [a, a + 2 * need * m.fps], must: 'MOTION.STILL-STRETCH', before: before.status === 'FAIL' ? 'FAIL (already red on other shots)' : before.status, status: after.status, measured: after.measured,
    caught: after.status === 'FAIL' && after.measured.includes(good.id) }];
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
