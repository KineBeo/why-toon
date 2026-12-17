#!/usr/bin/env node
// G21 SKATE: collects every frame (step 1). A skate frame is a foot lower than checks.8_footSkate.height_m above the ground moving faster than checks.8_footSkate.speed_mps (no upper cap).
// Pops: no ankle moves faster than lane.foot_pop_mps between two frames, in the air or on the ground (a foot snap reads as skating).
// 0 runs longer than lane.skate_run_max_frames; skate frames <= lane.skate_frame_ratio_max of contact frames. Ground = the rig root height (take-format: root on the floor).
// A take anchored to a vehicle is measured in the vehicle frame: the ground is the highest surface under the foot (vehicle ground 0, proxy box tops, step sockets, bumper top).
import { pathToFileURL } from 'node:url';
import { pget, gateMain, openTake, footGap } from './limb-check.mjs';
import { findFlights, flightText } from './flight.mjs';

export function surfaceUnder(veh, p) {
  const tops = [0], px = (veh && veh.proxies) || {}, so = (veh && veh.sockets) || {};
  for (const b of Object.values(px)) if (b && b.c && b.h && Math.abs(p[0] - b.c[0]) <= b.h[0] && Math.abs(p[2] - b.c[2]) <= b.h[2]) tops.push(b.c[1] + b.h[1]);
  for (const [n, s] of Object.entries(so)) if (/step/.test(n) && s && s.p && Math.abs(p[0] - s.p[0]) < 0.2 && Math.abs(p[2] - s.p[2]) < 0.25) tops.push(s.p[1]);
  if (so.climb && Number.isFinite(so.climb.y_bumper_top) && Math.abs(p[0]) < 1.0 && p[2] > 3.0 && p[2] < 3.35) tops.push(so.climb.y_bumper_top);
  return Math.max(...tops.filter((t) => t <= p[1] + 0.05));
}
export function skateStats(C, hMax, vMin) {
  const gap = C.take.anchor.object === 'world' ? footGap : (fr, i) => { const a = fr.j['ankle_' + 'RL'[i]]; return a[1] - surfaceUnder(C.veh, a); };
  const runs = []; let contact = 0, skate = 0, worst = { v: 0 };
  for (let i = 0; i < 2; i++) { let run = 0, start = 0;
    for (let k = 0; k < C.frames.length; k++) { const fr = C.frames[k], pv = C.frames[k - 1], h = gap(fr, i); let sk = false;
      if (h <= hMax) { contact++; if (pv && pv.f === fr.f - 1) { const a = fr.j['ankle_' + 'RL'[i]], b = pv.j['ankle_' + 'RL'[i]], v = Math.hypot(a[0] - b[0], a[2] - b[2]) * 30; if (v > vMin) { sk = true; if (v > worst.v) worst = { v, at: `f${fr.f} foot${'RL'[i]}` }; } } }
      if (sk) { skate++; if (!run) start = fr.f; run++; } else { if (run) runs.push({ start, n: run, foot: 'RL'[i] }); run = 0; } }
    if (run) runs.push({ start, n: run, foot: 'RL'[i] }); }
  return { runs, contact, skate, worst };
}
export async function skateGate(T) {
  const C = await openTake(T), P = C.P, hMax = pget(P, 'checks.8_footSkate.height_m'), vMin = pget(P, 'checks.8_footSkate.speed_mps'), runMax = pget(P, 'lane.skate_run_max_frames'), ratioMax = pget(P, 'lane.skate_frame_ratio_max');
  const popMax = pget(P, 'lane.foot_pop_mps'); let pop = { v: 0 }, nPop = 0;
  const gp = C.take.anchor.object === 'world' ? footGap : (fr, i) => { const a = fr.j['ankle_' + 'RL'[i]]; return a[1] - surfaceUnder(C.veh, a); };
  const FL = findFlights(C, (fr) => Math.min(gp(fr, 0), gp(fr, 1)) <= hMax, P);
  for (let k = 1; k < C.frames.length; k++) { const a = C.frames[k], b = C.frames[k - 1]; if (a.f !== b.f + 1) continue;
    if (FL.inFlight.has(k) && FL.inFlight.has(k - 1)) continue;
    for (const s of 'RL') { const p = a.j['ankle_' + s], q = b.j['ankle_' + s], v = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 30; if (v > popMax) nPop++; if (v > pop.v) pop = { v, at: `f${a.f} foot${s}` }; } }
  const popText = `, ${flightText(FL)}, foot pops ${nPop} (fastest ${pop.v.toFixed(1)} m/s${pop.at ? ' ' + pop.at : ''}, limit ${popMax})`;
  const S = skateStats(C, hMax, vMin), longest = S.runs.reduce((m, r) => Math.max(m, r.n), 0), bad = S.runs.filter((r) => r.n > runMax), ratio = S.contact ? S.skate / S.contact : 0;
  if (!S.contact && C.take.anchor.object !== 'world') return { ok: !nPop, text: `${C.frames.length} frames, take anchored to ${C.take.anchor.object}: 0 contact frames (no foot within ${hMax} m of a vehicle surface or the ground), skate n/a${popText}` };
  if (!S.contact) return { ok: false, text: `0 contact frames in ${C.frames.length}: no foot is within ${hMax} m of the ground` };
  const ok = !bad.length && ratio <= ratioMax && !nPop;
  return { ok, text: `${C.frames.length} frames${C.take.anchor.object !== 'world' ? ` (vehicle frame, ${C.take.anchor.object})` : ''}, ${S.contact} contact frames, ${S.skate} skate frames (ratio ${ratio.toFixed(4)} limit ${ratioMax}), longest run ${longest} limit ${runMax}${S.worst.at ? `, fastest ${S.worst.v.toFixed(2)} m/s (${S.worst.at})` : ''}${bad[0] ? `, first bad run f${bad[0].start} foot${bad[0].foot} ${bad[0].n} frames` : ''}${popText}` };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await gateMain({ skate: skateGate });
