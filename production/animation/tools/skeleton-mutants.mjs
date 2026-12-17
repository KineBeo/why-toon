#!/usr/bin/env node
// G51 planted faults: copy a good take-v1 file, plant ONE short fault each (5 frames, keys before and after hold the clean value), expect the gate to catch it with its own check and no other.
// node skeleton-mutants.mjs --film F --core C --lane L --shot s6 --character worker-e --step 06-polish --version v007 [--out DIR]
// Faults sit just past the lane limits: leg bow (foot pulled under the hip), sideways knee (foot straight ahead of the hip), elbow bent forward-and-up, arm arched over the shoulder, limb 1.1x.
// Reversed knee is planted on the rig's leg curve (control point pushed behind the hips' forward): take-v1 has no knee track and the rig itself never bends backward.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { target, openTake, takePath, arg, sub, add, mul, dot, len, norm } from './limb-check.mjs';
import { skeletonGate, fwdPerp } from './skeleton-check.mjs';

const T = target(), src = await takePath(T), out = arg('out') || fs.mkdtempSync(path.join(os.tmpdir(), 'skel-mut-'));
fs.mkdirSync(out, { recursive: true });
const clean = JSON.parse(fs.readFileSync(src, 'utf8')), C0 = await openTake(T);
const chain = (fr, s) => { const Sh = fr.j['shoulder_' + s], E = fr.j['elbow_' + s], W = fr.handT['RL'.indexOf(s)] || fr.j['wrist_' + s]; return (len(sub(E, Sh)) + len(sub(W, E))) / C0.D.armLen; };
// the plant frame has both hands well below the shoulders and is the one where an arm has the most slack, so an elbow fault does not also stretch the arm
const inner = C0.frames.filter((fr) => fr.f >= C0.frames[0].f + 5 && fr.f <= C0.frames[C0.frames.length - 1].f - 5 && 'RL'.split('').every((s) => (fr.handT['RL'.indexOf(s)] || fr.j['wrist_' + s])[1] < fr.j['shoulder_' + s][1] - 0.3)), win = (fr, s) => Math.max(...[-3, -2, -1, 0, 1, 2, 3].map((d) => chain(C0.frames.find((x) => x.f === fr.f + d) || fr, s))), score = (fr) => Math.min(win(fr, 'R'), win(fr, 'L')), mid = inner.reduce((b, fr) => (score(fr) < score(b) ? fr : b)), F0 = mid.f, span = [F0 - 2, F0 + 2], L = C0.D.legLen, AL = C0.D.armLen;
const at = (f) => C0.frames.find((x) => x.f === f), rk = clean.tracks.root[0][1];
const toKey = (fr, p) => sub(p, sub(fr.root, rk));          // joint in the anchor frame -> take key (socket-relative)
// replace track keys in [F0-3, F0+3]: clean value at the two ends, the planted value inside; no track yet: keys for every frame hold the clean value
const plant = (take, name, cleanAt, planted) => { let t = take.tracks[name];
  if (!t) t = take.tracks[name] = C0.frames.map((fr) => [fr.f, toKey(fr, cleanAt(fr))]);
  const keep = t.filter((k) => k[0] < F0 - 3 || k[0] > F0 + 3), add_ = [[F0 - 3, toKey(at(F0 - 3), cleanAt(at(F0 - 3)))], [F0 + 3, toKey(at(F0 + 3), cleanAt(at(F0 + 3)))]];
  for (let f = span[0]; f <= span[1]; f++) add_.push([f, toKey(at(f), planted(at(f)))]);
  take.tracks[name] = [...keep, ...add_].sort((a, b) => a[0] - b[0]); };
const ES = win(mid, 'R') < win(mid, 'L') ? 'R' : 'L';
const hand = (s) => (fr) => fr.handT['RL'.indexOf(s)] || fr.j['wrist_' + s], foot = (s) => (fr) => fr.footT['RL'.indexOf(s)] || fr.j['ankle_' + s], elbow = (s) => (fr) => fr.j['elbow_' + s];
const mutants = {
  'leg-bow': { own: ['legBow', 'shin'], fn: (m) => plant(m, 'foot_right', foot('R'), (fr) => add(fr.j.hip_R, [0, -0.5 * L, 0])) },
  'knee-sideways': { own: ['kneeSide'], fn: (m) => plant(m, 'foot_right', foot('R'), (fr) => add(fr.j.hip_R, mul(fr.hipFwd, 0.8 * L))) },
  'elbow-up-forward': { own: ['elbowFwdUp'], fn: (m) => plant(m, ES === 'R' ? 'elbow_right' : 'elbow_left', elbow(ES), (fr) => { const mid_ = mul(add(fr.j['shoulder_' + ES], hand(ES)(fr)), 0.5); return add(add(mid_, mul(fr.hipFwd, 0.14)), [0, 0.14, 0]); }) },
  'arm-over-shoulder': { own: ['elbowArch'], fn: (m) => { plant(m, ES === 'R' ? 'hand_right' : 'hand_left', hand(ES), (fr) => add(fr.j['shoulder_' + ES], mul(sub(hand(ES)(fr), fr.j['shoulder_' + ES]), 0.8))); plant(m, ES === 'R' ? 'elbow_right' : 'elbow_left', elbow(ES), (fr) => add(add(fr.j['shoulder_' + ES], [0, 0.05, 0]), mul(fr.hipFwd, -0.1))); } },
  'limb-stretch-1.1x': { own: ['stretch'], fn: (m) => plant(m, 'hand_right', hand('R'), (fr) => add(fr.j.shoulder_R, mul(norm(sub(hand('R')(fr), fr.j.shoulder_R)), 1.1 * AL))) },
};
const results = []; const run = async (name, take, own, mutateFrames) => {
  const file = path.join(out, name + '.json'); fs.writeFileSync(file, JSON.stringify(take));
  const C = await openTake(T, { takeFile: file }); if (mutateFrames) mutateFrames(C);
  const r = await skeletonGate(T, { C }); results.push({ name, own, ok: r.ok, text: r.text, S: r.S }); };
await run('clean-copy', structuredClone(clean), []);
for (const [n, m] of Object.entries(mutants)) { const t = structuredClone(clean); m.fn(t); await run(n, t, m.own); }
await run('reversed-knee', structuredClone(clean), ['kneeBack'], (C) => { for (const fr of C.frames) if (fr.f >= span[0] && fr.f <= span[1]) {
  const c = fr.cv.leg_R, m = mul(add(c[0], c[2]), 0.5), o = sub(c[1], m); const fp = fwdPerp(c, fr.hipFwd); c[1] = add(m, sub(o, mul(fp, dot(o, fp) + 0.3 * L))); } });
let caught = 0, wrong = 0, falseAlarm = 0, planted = 0;
for (const r of results) {
  const fired = r.S ? Object.entries(r.S).filter(([, s]) => s.n).map(([n]) => n) : [], isMut = r.name !== 'clean-copy';
  let verdict;
  if (!isMut) { verdict = r.ok ? 'clean ok' : 'FALSE ALARM'; if (!r.ok) falseAlarm++; }
  else { planted++; const own = r.own.some((c) => fired.includes(c)), only = fired.every((c) => r.own.includes(c));
    if (r.ok) verdict = 'MISSED'; else if (!own) { verdict = 'caught only by another check'; wrong++; } else if (!only) { verdict = 'caught but also fires ' + fired.filter((c) => !r.own.includes(c)).join('+') + ' (not one fault)'; wrong++; } else { verdict = 'caught by ' + fired.join('+'); caught++; } }
  console.log(`${r.name.padEnd(18)} ${r.ok ? 'PASS' : 'FAIL'} ${verdict} | ${r.text.slice(0, 230)}`);
}
const ok = caught === planted && !falseAlarm && !wrong;
console.log(`G51 SKELETON MUTANTS ${ok ? 'PASS' : 'FAIL'} caught ${caught}/${planted} each by its own check alone, clean copy ${falseAlarm ? 'FAIL' : 'PASS'}, files in ${out}`);
process.exitCode = ok ? 0 : 1;
