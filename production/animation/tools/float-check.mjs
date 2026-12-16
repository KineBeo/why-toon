#!/usr/bin/env node
// G20 FLOAT AND SINK: toe and heel of each foot on every contact frame against the ground (the rig root height). Contact frame = foot within checks.8_footSkate.height_m of the ground
// and moving slower than checks.8_footSkate.speed_mps (a moving foot at ground height is a skate, judged by G21); a sunk foot (below ground by more than the tolerance) fails at any speed.
// Tolerance: checks.7_floatGround.tolTierA_m for tier A, tolTierBC_m for B and C. Toe and heel = ankle -/+ footHalfLenK x height along the foot yaw at the ankle height (the take has no foot pitch).
// Seated hips against the seat: the seat surface is not in the vehicle model (no seat proxy), so a vehicle-anchored take is reported n/a here and judged by G23.
import { pathToFileURL } from 'node:url';
import { pget, gateMain, openTake, footGap } from './limb-check.mjs';

export async function floatGate(T) {
  const C = await openTake(T), P = C.P, tol = pget(P, C.tier === 'A' ? 'checks.7_floatGround.tolTierA_m' : 'checks.7_floatGround.tolTierBC_m'), hMax = pget(P, 'checks.8_footSkate.height_m'), vMax = pget(P, 'checks.8_footSkate.speed_mps'), half = pget(P, 'checks.10_support.footHalfLenK') * C.D.H;
  if (C.take.anchor.object !== 'world') return { ok: true, text: `${C.frames.length} frames, take anchored to ${C.take.anchor.object}: ground check n/a, seated hips need a seat surface (not in the model), judged by G23` };
  let nContact = 0, worstFloat = { g: 0 }, worstSink = { g: 0 }, bad = [];
  for (let k = 0; k < C.frames.length; k++) { const fr = C.frames[k], pv = C.frames[k - 1];
    for (let i = 0; i < 2; i++) { const a = fr.j['ankle_' + 'RL'[i]], h = footGap(fr, i), fy = fr.footYaw ? fr.footYaw[i] : fr.yaw, d = [Math.sin(fy) * half, 0, Math.cos(fy) * half];
      const toe = [a[0] + d[0], h, a[2] + d[2]], heel = [a[0] - d[0], h, a[2] - d[2]]; void toe; void heel;   // flat foot: both at ankle height
      const v = pv && pv.f === fr.f - 1 ? Math.hypot(a[0] - pv.j['ankle_' + 'RL'[i]][0], a[2] - pv.j['ankle_' + 'RL'[i]][2]) * 30 : 0;
      if (h < -tol) { if (-h > worstSink.g) worstSink = { g: -h, at: `f${fr.f} foot${'RL'[i]}` }; bad.push(`f${fr.f} foot${'RL'[i]} sunk ${(-h * 100).toFixed(1)} cm`); }
      if (h <= hMax && v <= vMax) { nContact++; if (h > tol) { if (h > worstFloat.g) worstFloat = { g: h, at: `f${fr.f} foot${'RL'[i]}` }; bad.push(`f${fr.f} foot${'RL'[i]} floats ${(h * 100).toFixed(1)} cm`); } } } }
  if (!nContact) return { ok: false, text: `0 contact frames in ${C.frames.length}: no still foot within ${hMax} m of the ground` };
  return { ok: !bad.length, text: `tier ${C.tier}, ${C.frames.length} frames, ${nContact} contact foot-frames, tol ${tol * 100} cm, worst float ${(worstFloat.g * 100).toFixed(1)} cm${worstFloat.at ? ' (' + worstFloat.at + ')' : ''}, worst sink ${(worstSink.g * 100).toFixed(1)} cm, faults ${bad.length}${bad[0] ? ' first ' + bad[0] : ''}` };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await gateMain({ float: floatGate });
