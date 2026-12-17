#!/usr/bin/env node
// G21 SKATE: collects every frame (step 1). A skate frame is a foot lower than checks.8_footSkate.height_m above the ground moving faster than checks.8_footSkate.speed_mps (no upper cap).
// Pops: a foot in contact (within height_m of the surface under it) on either of two frames moves no faster than lane.foot_pop_mps between them (a planted foot snap reads as skating); a swing foot in the air is not speed-checked, G20 checks floats.
// Snap: a foot in contact on both frames (planted) moves horizontally no more than lane.foot_snap_m in one frame.
// Teleport: any foot, in contact or not, moves no more than lane.foot_teleport_m in one frame.
// 0 runs longer than lane.skate_run_max_frames; skate frames <= lane.skate_frame_ratio_max of contact frames. Ground = the rig root height (take-format: root on the floor).
// A take anchored to a vehicle is measured in the vehicle frame: the ground is the highest surface under the foot (vehicle ground 0, proxy box tops, step sockets, bumper top).
import { pathToFileURL } from 'node:url';
import { pget, gateMain, openTake, footGap } from './limb-check.mjs';
import { findFlights, flightText, supportFn, groundGap } from './flight.mjs';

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
export async function skateGate(T, opts = {}) {
  const C = await openTake(T); if (opts.plant) opts.plant(C); const P = C.P, hMax = pget(P, 'checks.8_footSkate.height_m'), vMin = pget(P, 'checks.8_footSkate.speed_mps'), runMax = pget(P, 'lane.skate_run_max_frames'), ratioMax = pget(P, 'lane.skate_frame_ratio_max');
  const popMax = pget(P, 'lane.foot_pop_mps'), tpMax = pget(P, 'lane.foot_teleport_m'), snapMax = pget(P, 'lane.foot_snap_m'); let snap = { d: 0 }, nSnap = 0, pop = { v: 0 }, nPop = 0, pairs = 0, tp = { d: 0 }, nTp = 0;
  const FL = findFlights(C, supportFn(C, surfaceUnder, hMax), P), gap = groundGap(C, surfaceUnder, footGap), sg = C.take.anchor.object === 'world' ? footGap : (fr, i) => { const q = fr.j['ankle_' + 'RL'[i]]; return q[1] - surfaceUnder(C.veh, q); };
  for (let k = 1; k < C.frames.length; k++) { const a = C.frames[k], b = C.frames[k - 1]; if (a.f !== b.f + 1) continue;
    for (const [i, s] of [...'RL'].entries()) { const p = a.j['ankle_' + s], q = b.j['ankle_' + s], d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), v = d * 30;
      if (d > tpMax) nTp++; if (d > tp.d) tp = { d, at: `f${a.f} foot${s}` };
      if (sg(a, i) <= hMax && sg(b, i) <= hMax) { const h = Math.hypot(p[0] - q[0], p[2] - q[2]); if (h > snapMax) nSnap++; if (h > snap.d) snap = { d: h, at: `f${a.f} foot${s}` }; }
      if (gap(a, i) > hMax && gap(b, i) > hMax) continue;
      pairs++; if (v > popMax) nPop++; if (v > pop.v) pop = { v, at: `f${a.f} foot${s}` }; } }
  const popText = `, ${flightText(FL)}, foot pops ${nPop} of ${pairs} contact pairs checked (fastest ${pop.v.toFixed(1)} m/s${pop.at ? ' ' + pop.at : ''}, limit ${popMax}), teleports ${nTp} (worst ${(tp.d * 100).toFixed(1)} cm per frame${tp.at ? ' ' + tp.at : ''}, limit ${(tpMax * 100).toFixed(0)} cm), planted snaps ${nSnap} (worst planted move ${(snap.d * 100).toFixed(2)} cm per frame${snap.at ? ' ' + snap.at : ''}, limit ${(snapMax * 100).toFixed(1)} cm)`;
  const S = skateStats(C, hMax, vMin), longest = S.runs.reduce((m, r) => Math.max(m, r.n), 0), bad = S.runs.filter((r) => r.n > runMax), ratio = S.contact ? S.skate / S.contact : 0;
  if (!S.contact && C.take.anchor.object !== 'world') return { ok: !nPop && !nTp && !nSnap, text: `${C.frames.length} frames, take anchored to ${C.take.anchor.object}: 0 contact frames (no foot within ${hMax} m of a vehicle surface or the ground), skate n/a${popText}` };
  if (!S.contact) return { ok: false, text: `0 contact frames in ${C.frames.length}: no foot is within ${hMax} m of the ground` };
  const ok = !bad.length && ratio <= ratioMax && !nPop && !nTp && !nSnap;
  return { ok, text: `${C.frames.length} frames${C.take.anchor.object !== 'world' ? ` (vehicle frame, ${C.take.anchor.object})` : ''}, ${S.contact} contact frames, ${S.skate} skate frames (ratio ${ratio.toFixed(4)} limit ${ratioMax}), longest run ${longest} limit ${runMax}${S.worst.at ? `, fastest ${S.worst.v.toFixed(2)} m/s (${S.worst.at})` : ''}${bad[0] ? `, first bad run f${bad[0].start} foot${bad[0].foot} ${bad[0].n} frames` : ''}${popText}` };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await gateMain({ skate: skateGate });
