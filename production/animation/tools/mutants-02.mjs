// mutants for G18 blocking-mutant (gate 17). prepare() pins golden = the clean take's own key rate and pacing.
import fs from 'node:fs';
import path from 'node:path';
import { prepare as p0 } from './mutants-00.mjs';
const cf = (c) => path.join(c.take, 'curves.json');
const rw = (c, fn) => { const o = JSON.parse(fs.readFileSync(cf(c), 'utf8')); fn(o, Object.values(o.acts).find((a) => a.keys)); fs.chmodSync(cf(c), 0o644); fs.writeFileSync(cf(c), JSON.stringify(o)); };
export async function prepare(dir, ctx) {
  const env = await p0(dir, ctx);
  const o = JSON.parse(fs.readFileSync(cf(ctx), 'utf8')); const a = Object.values(o.acts).find((x) => x.keys); const m = JSON.parse(fs.readFileSync(path.join(ctx.take, 'meta.json'), 'utf8'));
  const sec = (m.frame_range[1] - m.frame_range[0] + 1) / m.frame_rate; const s = [...a.story].sort((x, y) => x - y);
  const pf = path.join(ctx.lane, 'pins.json'); const pins = JSON.parse(fs.readFileSync(pf, 'utf8'));
  pins.golden = { key_rate: s.length / sec, pacing: (s.at(-1) - s[0]) / (s.length - 1) / m.frame_rate }; fs.writeFileSync(pf, JSON.stringify(pins));
  const val = (ch, f) => { let r = null; for (const k of a.keys[ch]) { if (k[0] <= f) r = k[1]; else break; } return JSON.stringify(r); };
  for (let i = 1; i < s.length; i++) if (Object.keys(a.keys).filter((ch) => typeof a.keys[ch][0][1] === 'number').every((ch) => val(ch, s[i]) === val(ch, s[i - 1]))) { const k = a.keys.head_yaw.find((x) => x[0] === s[i]); if (k) k[1] += 0.05; }
  for (let i = 1; i < s.length; i++) if (s[i] - s[i - 1] > 8 && !a.breakdowns.some((f) => f > s[i - 1] && f < s[i])) a.breakdowns.push(Math.round((s[i] + s[i - 1]) / 2));
  fs.chmodSync(cf(ctx), 0o644); fs.writeFileSync(cf(ctx), JSON.stringify(o));
  const pp = path.join(ctx.lane, 'params.json'); const pr = JSON.parse(fs.readFileSync(pp, 'utf8')); fs.chmodSync(pp, 0o644);
  pr.lane.distinct_pose_min_deg.value = 0.1; // the copy's threshold is lowered so the clean copy passes; the real take is judged at 15 by G17 itself
  fs.writeFileSync(pp, JSON.stringify(pr));
  return env;
}
export const mutants = [
  { name: 'a splined key', gate: 'blocking', plant: (d, c) => rw(c, (o, a) => { a.keys.head_yaw[3][2] = 'io'; }) },
  { name: 'an additive previs layer', gate: 'blocking', plant: (d, c) => rw(c, (o) => { o.additive_layers = [{ from: 'previs' }]; }) },
  { name: 'two equal consecutive story keys', gate: 'blocking', plant: (d, c) => rw(c, (o, a) => { const s = [...a.story].sort((x, y) => x - y); for (const ks of Object.values(a.keys)) { const v = ks.find((k) => k[0] === s[1]); const w = ks.find((k) => k[0] === s[2]); if (v && w) w[1] = JSON.parse(JSON.stringify(v[1])); } }) },
  { name: 'a 3-frame story hold', gate: 'blocking', plant: (d, c) => rw(c, (o, a) => { a.story.push(a.story[1] + 3); }) },
  { name: 'an arm folded over the torso', gate: 'blocking', plant: (d, c) => rw(c, (o, a) => { const f = a.story[2]; for (const k of a.keys.hand_left) if (k[0] === f) k[1] = ['b', 0.9, -0.5, 0.55]; }) },
];
