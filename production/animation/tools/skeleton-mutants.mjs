#!/usr/bin/env node
// G51 planted faults: copy a good take-v1 file, plant one skeleton fault each, expect the gate to catch every one; the clean copy must PASS.
// node skeleton-mutants.mjs --film F --core C --lane L --shot s6 --character worker-e --step 06-polish --version v007 [--out DIR]
// Faults: reversed knee (posed knee joint mirrored behind the hip-ankle line: take-v1 has no knee track and the rig always bends forward, so this one is planted on the posed joints),
// elbow bent up-forward (elbow track), wrist over the shoulder with no  (hand track), limb stretched 1.1x (hand track).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { target, openTake, takePath, arg, sub, add, mul, dot, len, norm } from './limb-check.mjs';
import { skeletonGate } from './skeleton-check.mjs';

const T = target(), src = await takePath(T), out = arg('out') || fs.mkdtempSync(path.join(os.tmpdir(), 'skel-mut-'));
fs.mkdirSync(out, { recursive: true });
const clean = JSON.parse(fs.readFileSync(src, 'utf8')), C0 = await openTake(T);
const mid = C0.frames[Math.floor(C0.frames.length / 2)], F0 = mid.f, span = [F0 - 4, F0 + 4], armLen = C0.D.armLen;
const rk = clean.tracks.root[0][1], toKey = (p) => sub(p, sub(mid.root, rk)), sh = mid.j.shoulder_R, key = (f, v) => [f, v];
const setTrack = (take, name, fn) => { const t = take.tracks[name] || [], fs_ = []; for (let f = span[0]; f <= span[1]; f++) fs_.push(f);
  const keep = t.filter((k) => k[0] < span[0] - 1 || k[0] > span[1] + 1); take.tracks[name] = [...keep, ...fs_.map((f) => key(f, fn(f)))].sort((a, b) => a[0] - b[0]); };
const mutants = {
  'elbow-up-forward': (m) => { const p = toKey(add(sh, [0, 0.25, 0.25])); setTrack(m, 'elbow_right', () => p); },
  'arm-over-shoulder': (m) => { setTrack(m, 'elbow_right', () => toKey(add(sh, [-0.05, 0.12, 0]))); },
  'limb-stretch-1.1x': (m) => { setTrack(m, 'hand_right', () => toKey(add(sh, mul(norm([-0.3, -0.2, 0.9]), 1.1 * armLen)))); },
};
const results = []; const run = async (name, take, mutateFrames) => {
  const file = path.join(out, name + '.json'); fs.writeFileSync(file, JSON.stringify(take));
  const C = await openTake(T, { takeFile: file }); if (mutateFrames) mutateFrames(C);
  const r = await skeletonGate(T, { C }); results.push({ name, ok: r.ok, text: r.text, S: r.S }); };
await run('clean-copy', structuredClone(clean));
for (const [n, fn] of Object.entries(mutants)) { const m = structuredClone(clean); fn(m); await run(n, m); }
await run('reversed-knee', structuredClone(clean), (C) => { for (const fr of C.frames) if (fr.f >= span[0] && fr.f <= span[1]) {
  const fwd = [Math.sin(fr.yaw), 0, Math.cos(fr.yaw)], A = fr.j.hip_R, Cc = fr.footT[0] || fr.j.ankle_R, m = mul(add(A, Cc), 0.5), off = sub(fr.j.knee_R, m);
  fr.j.knee_R = add(m, sub(off, mul(fwd, 2 * dot(off, fwd) + 0.06))); } });
const OWN = { 'elbow-up-forward': ['elbowFwdUp'], 'arm-over-shoulder': ['elbowArch'], 'limb-stretch-1.1x': ['stretch'], 'reversed-knee': ['kneeBack'] };
let caught = 0, bad = 0;
for (const r of results) { const planted = r.name !== 'clean-copy'; const own = planted && OWN[r.name].some((c) => r.S[c].n > 0); if (planted && !r.ok && own) caught++; if (planted && !r.ok && !own) r.text = 'WRONG CHECK ' + r.text; if (!planted && !r.ok) bad++; console.log(`${r.name.padEnd(18)} ${r.ok ? 'PASS' : 'FAIL'} ${planted ? (r.ok ? 'MISSED' : own ? 'caught by ' + OWN[r.name].filter((c) => r.S[c].n).join('+') : 'caught only by another check') : (r.ok ? 'clean ok' : 'FALSE ALARM')} | ${r.text.slice(0, 200)}`); }
console.log(`G51 SKELETON MUTANTS ${caught === 4 && !bad ? 'PASS' : 'FAIL'} caught ${caught}/4, clean copy ${bad ? 'FAIL' : 'PASS'}, files in ${out}`);
process.exitCode = caught === 4 && !bad ? 0 : 1;
