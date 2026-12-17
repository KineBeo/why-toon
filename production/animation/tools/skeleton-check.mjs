#!/usr/bin/env node
// G51 SKELETON: every frame of a take-v1 file, posed by the gate library, must look like a human skeleton.
// Direction of "forward" is the hips' own forward (lean, twist, recline: rig.js setLimbs), never the root yaw.
// Legs (rig.CV.leg_R/leg_L, the 3-point curve the rig draws, sampled t = 0..1 step 0.1; the rig puts the knee at t 0.5 and bends it along the hips' forward, so a single knee point can never read reversed):
//   bow    = largest distance of a sample from the hip-ankle line / leg length, <= lane.skel_leg_bow_max
//   shin   = angle between the shin tangent (t 0.75 -> 1) and the hip-ankle line, <= lane.skel_shin_angle_max_deg
//   side   = largest sideways (hips' right) offset of a sample from the hip-ankle line / leg length, <= lane.skel_knee_side_m x leg length
//   back   = largest backward offset (against the hips' forward turned perpendicular to the hip-ankle line) of a sample from the line, <= lane.skel_knee_back_m (the rig never produces it; kept for imported joint data)
// Arms: arm not arched over the shoulder (elbow above the shoulder by lane.skel_elbow_above_shoulder_m AND above the wrist by lane.skel_elbow_over_wrist_m), elbow not bent forward-and-up (lane.skel_elbow_fwdup_m).
// Raised-arm rule (geometry, no take field): a hand-led raise (wave, thumbs-up, hands up) is a pose and always allowed; only an elbow-led arm is a fault.
// Every limb chain <= lane.skel_limb_max x rest. A take with 0 visible frames FAILs closed with "N/A" (no skeleton to check; check.sh counts it as not passed).
// "worst" per check = the largest value minus its limit over all frames (positive = over the limit), with the frame and part.
import { pathToFileURL } from 'node:url';
import { pget, gateMain, openTake, sub, dot, len, add, mul, norm, FailClosed } from './limb-check.mjs';

const bez = (c, t) => add(add(mul(c[0], (1 - t) * (1 - t)), mul(c[1], 2 * (1 - t) * t)), mul(c[2], t * t));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const NAMES = { legBow: 'leg bowed too deep', shin: 'shin angle too sharp', kneeSide: 'knee sideways', kneeBack: 'knee backwards', elbowArch: 'arm arched over the shoulder', elbowFwdUp: 'elbow bent forward-and-up', stretch: 'limb over rest length' };

export const fwdPerp = (c, fwd) => { const cn = norm(sub(c[2], c[0])); return norm(sub(fwd, mul(cn, dot(fwd, cn)))); };   // the hips' forward turned perpendicular to the hip-ankle line: the direction the rig bends the knee
export function legSamples(c, fwd, L) {   // measures of one leg curve, in rig units / leg length
  const cn = norm(sub(c[2], c[0])), right = norm(cross([0, 1, 0], fwd)), fp = fwdPerp(c, fwd); let bow = 0, side = 0, back = 0;
  for (let k = 0; k <= 10; k++) { const o = sub(bez(c, k / 10), c[0]), perp = sub(o, mul(cn, dot(o, cn)));
    bow = Math.max(bow, len(perp) / L); side = Math.max(side, Math.abs(dot(perp, right)) / L); back = Math.max(back, -dot(perp, fp) / L); }
  const sh = sub(c[2], bez(c, 0.75)), shin = Math.acos(Math.max(-1, Math.min(1, dot(norm(sh), cn)))) * 180 / Math.PI;
  return { bow, side, back, shin };
}

export function skeletonStats(C, k) {
  const rest = { arm: C.D.armLen, leg: C.D.legLen }, S = {};
  for (const n of Object.keys(NAMES)) S[n] = { n: 0, frames: new Set(), worst: { m: -Infinity, v: 0, lim: 0, at: '' } };
  const hit = (n, fr, side, part, v, lim) => { const s = S[n], m = v - lim; if (m > s.worst.m) s.worst = { m, v, lim, at: `f${fr.f} ${part}${side}` }; if (m > 0) { s.n++; s.frames.add(fr.f); } };
  for (const fr of C.frames) {
    const j = fr.j, fwd = fr.hipFwd;
    for (const s of 'RL') {
      const i = 'RL'.indexOf(s), A = j['hip_' + s], B = j['knee_' + s], Cc = fr.footT[i] || j['ankle_' + s];
      const g = legSamples(fr.cv['leg_' + s], fwd, rest.leg);
      hit('legBow', fr, s, 'leg', g.bow, k.legBow); hit('shin', fr, s, 'shin', g.shin, k.shin); hit('kneeSide', fr, s, 'knee', g.side, k.kneeSide); hit('kneeBack', fr, s, 'knee', g.back, k.kneeBack);
      hit('stretch', fr, s, 'leg', Math.max(len(sub(Cc, A)), len(sub(B, A)) + len(sub(Cc, B))) / rest.leg, k.limbMax);
      const Sh = j['shoulder_' + s], E = j['elbow_' + s], W = fr.handT[i] || j['wrist_' + s], om = sub(E, mul(add(Sh, W), 0.5)), eh = E[1] - Sh[1], ew = E[1] - W[1];
      hit('elbowArch', fr, s, 'elbow', Math.min(eh - k.elbowAbove, ew - k.elbowOverWrist), 0);
      hit('elbowFwdUp', fr, s, 'elbow', Math.min(dot(om, fwd), dot(om, [0, 1, 0])), k.elbowFwdUp);
      hit('stretch', fr, s, 'arm', Math.max(len(sub(W, Sh)), len(sub(E, Sh)) + len(sub(W, E))) / rest.arm, k.limbMax);
    }
  }
  const bad = new Set(); for (const s of Object.values(S)) for (const f of s.frames) bad.add(f);
  return { S, bad };
}

export const limits = (P) => ({ legBow: pget(P, 'lane.skel_leg_bow_max'), shin: pget(P, 'lane.skel_shin_angle_max_deg'), kneeSide: pget(P, 'lane.skel_knee_side_max'), kneeBack: pget(P, 'lane.skel_knee_back_m'),
  elbowAbove: pget(P, 'lane.skel_elbow_above_shoulder_m'), elbowOverWrist: pget(P, 'lane.skel_elbow_over_wrist_m'), elbowFwdUp: pget(P, 'lane.skel_elbow_fwdup_m'), limbMax: pget(P, 'lane.skel_limb_max') });

export async function skeletonGate(T, opts = {}) {
  let C; try { C = opts.C || await openTake(T, opts); } catch (e) { if (e instanceof FailClosed && /0 visible frames/.test(e.message)) throw new FailClosed('N/A: 0 visible frames, no skeleton to check (check.sh counts this as not passed; skip invisible takes)'); throw e; }
  const badMax = pget(C.P, 'lane.skel_bad_frames_max'), { S, bad } = skeletonStats(C, limits(C.P)), ok = bad.size <= badMax;
  const f = (o) => `${o.v.toFixed(3)} vs limit ${o.lim} (${o.m >= 0 ? '+' : ''}${o.m.toFixed(3)}) at ${o.at}`;
  const parts = Object.entries(S).filter(([, s]) => s.n).map(([n, s]) => `${NAMES[n]} ${s.n} (worst ${f(s.worst)})`), first = [...bad].sort((a, b) => a - b)[0];
  const margins = Object.entries(S).filter(([, s]) => !s.n).map(([n, s]) => `${n} ${s.worst.v.toFixed(3)}/${s.worst.lim}`).join(' ');
  return { ok, S, text: `${C.frames.length} frames, bad frames ${bad.size} (limit ${badMax})${bad.size ? `, first f${first}: ${parts.join('; ')}` : ''}${!bad.size ? `, worst value/limit ${margins}` : ''}` };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await gateMain({ skeleton: skeletonGate });
