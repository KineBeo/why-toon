#!/usr/bin/env node
// G51 SKELETON: every frame of a take-v1 file, posed by the gate library, must look like a human skeleton.
// Per frame and side: knee not behind the hip-ankle line against the root facing (lane.skel_knee_back_m) and not sideways (lane.skel_knee_side_m);
// arm not arched over the shoulder: elbow above the shoulder (lane.skel_elbow_above_shoulder_m) AND above the wrist (lane.skel_elbow_over_wrist_m), the elbow leading and the hand trailing;
// elbow not bent forward-and-up (lane.skel_elbow_fwdup_m); limb chain <= lane.skel_limb_max x rest.
// Raised-arm rule (geometry, no take field): a hand-led raise (wrist at or above the elbow, a wave, a thumbs-up, hands up) is a pose and always allowed, however high the wrist is above the shoulder;
// only an elbow-led arm (elbow above the wrist and above the shoulder) is the arched-over-the-shoulder fault. Calibrated: 12 Approved takes show wrists up to 0.39 m above the shoulder on hand-led raises.
// A take with 0 visible frames has no skeleton: PASS, n/a. More than lane.skel_bad_frames_max bad frames FAIL; the line names the worst frame and part of each check.
import { pathToFileURL } from 'node:url';
import { pget, gateMain, openTake, sub, dot, len, add, mul, FailClosed } from './limb-check.mjs';

export function skeletonStats(C, k) {
  const rest = { arm: C.D.armLen, leg: C.D.legLen };
  const names = { kneeBack: 'knee behind the hip-ankle line', kneeSide: 'knee sideways', elbowArch: 'arm arched over the shoulder (elbow above shoulder and wrist)', elbowFwdUp: 'elbow bent forward-and-up', stretch: 'limb over rest length' };
  const S = {}; for (const n of Object.keys(names)) S[n] = { n: 0, frames: new Set(), worst: { v: -Infinity, at: '' } };
  const hit = (n, fr, side, part, v, bad) => { const s = S[n]; if (v > s.worst.v) s.worst = { v, at: `f${fr.f} ${part}${side}` }; if (bad) { s.n++; s.frames.add(fr.f); } };
  for (const fr of C.frames) {
    const j = fr.j, fwd = [Math.sin(fr.yaw), 0, Math.cos(fr.yaw)], right = [Math.cos(fr.yaw), 0, -Math.sin(fr.yaw)];
    for (const s of 'RL') {
      const i = 'RL'.indexOf(s), A = j['hip_' + s], B = j['knee_' + s], Cc = fr.footT[i] || j['ankle_' + s], off = sub(B, mul(add(A, Cc), 0.5));
      hit('kneeBack', fr, s, 'knee', -dot(off, fwd), -dot(off, fwd) > k.kneeBack);
      hit('kneeSide', fr, s, 'knee', Math.abs(dot(off, right)), Math.abs(dot(off, right)) > k.kneeSide);
      const rl = Math.max(len(sub(Cc, A)), len(sub(B, A)) + len(sub(Cc, B))) / rest.leg; hit('stretch', fr, s, 'leg', rl, rl > k.limbMax);
      const Sh = j['shoulder_' + s], E = j['elbow_' + s], W = fr.handT[i] || j['wrist_' + s], om = sub(E, mul(add(Sh, W), 0.5)), eh = E[1] - Sh[1];
      const ew = E[1] - W[1], arch = Math.min(eh - k.elbowAbove, ew - k.elbowOverWrist); hit('elbowArch', fr, s, 'elbow', Math.min(eh, ew), arch > 0);
      const fu = Math.min(dot(om, fwd), dot(om, [0, 1, 0])); hit('elbowFwdUp', fr, s, 'elbow', fu, fu > k.elbowFwdUp);
      const ra = Math.max(len(sub(W, Sh)), len(sub(E, Sh)) + len(sub(W, E))) / rest.arm; hit('stretch', fr, s, 'arm', ra, ra > k.limbMax);
    }
  }
  const bad = new Set(); for (const s of Object.values(S)) for (const f of s.frames) bad.add(f);
  return { S, names, bad };
}

export async function skeletonGate(T, opts = {}) {
  let C; try { C = opts.C || await openTake(T, opts); } catch (e) { if (e instanceof FailClosed && /0 visible frames/.test(e.message)) return { ok: true, S: {}, text: '0 visible frames: no skeleton to check, n/a' }; throw e; }
  const P = C.P, k = {
    kneeBack: pget(P, 'lane.skel_knee_back_m'), kneeSide: pget(P, 'lane.skel_knee_side_m'), elbowAbove: pget(P, 'lane.skel_elbow_above_shoulder_m'), elbowFwdUp: pget(P, 'lane.skel_elbow_fwdup_m'),
    elbowOverWrist: pget(P, 'lane.skel_elbow_over_wrist_m'), limbMax: pget(P, 'lane.skel_limb_max') }, badMax = pget(P, 'lane.skel_bad_frames_max');
  const { S, names, bad } = skeletonStats(C, k), ok = bad.size <= badMax;
  const parts = Object.entries(S).filter(([, s]) => s.n).map(([n, s]) => `${names[n]} ${s.n} (worst ${s.worst.v.toFixed(3)} at ${s.worst.at})`);
  const first = [...bad].sort((a, b) => a - b)[0];
  return { ok, S, text: `${C.frames.length} frames, bad frames ${bad.size} (limit ${badMax})${bad.size ? `, first f${first}, worst ${parts[0] ? parts.join('; ') : ''}` : ''}` };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await gateMain({ skeleton: skeletonGate });
