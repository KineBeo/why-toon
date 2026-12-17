#!/usr/bin/env node
// G21 SKATE: collects every frame (step 1). A skate frame is a foot lower than checks.8_footSkate.height_m above the ground moving faster than checks.8_footSkate.speed_mps (no upper cap).
// Pops: a foot in contact (within height_m of the surface under it) on either of two frames moves no faster than lane.foot_pop_mps between them (a planted foot snap reads as skating); a swing foot in the air is not speed-checked, G20 checks floats.
// Snap: a foot in contact on both frames (planted) moves (3D) no more than lane.foot_snap_m in one frame. A landing (first contact frame) may not cover more horizontal ground than the swing step before it plus lane.foot_snap_m, nor change the swing step vector by more than lane.foot_land_dv_m, and must then stay within lane.foot_snap_m of the landing position for the next lane.foot_land_frames contact frames.
// Contact = within height_m of the real floor (the take's lowest root height; surfaceUnder in a vehicle frame), the same test for pops, snaps, skate and flights. 0 contact pairs fails closed unless every frame is seated (G23).
// Teleport: any foot, in contact or not, moves no more than lane.foot_teleport_m in one frame.
// 0 runs longer than lane.skate_run_max_frames; skate frames <= lane.skate_frame_ratio_max of contact frames. Ground = the rig root height (take-format: root on the floor).
// A take anchored to a vehicle is measured in the vehicle frame: the ground is the highest surface under the foot (vehicle ground 0, proxy box tops, step sockets, bumper top).
import { pathToFileURL } from 'node:url';
import { pget, gateMain, openTake, footGap } from './limb-check.mjs';
import { findFlights, flightText, supportFn, groundGap, seatedFn } from './flight.mjs';

export function surfaceUnder(veh, p) {
  const tops = [0], px = (veh && veh.proxies) || {}, so = (veh && veh.sockets) || {};
  for (const b of Object.values(px)) if (b && b.c && b.h && Math.abs(p[0] - b.c[0]) <= b.h[0] && Math.abs(p[2] - b.c[2]) <= b.h[2]) tops.push(b.c[1] + b.h[1]);
  for (const [n, s] of Object.entries(so)) if (/step/.test(n) && s && s.p && Math.abs(p[0] - s.p[0]) < 0.2 && Math.abs(p[2] - s.p[2]) < 0.25) tops.push(s.p[1]);
  if (so.climb && Number.isFinite(so.climb.y_bumper_top) && Math.abs(p[0]) < 1.0 && p[2] > 3.0 && p[2] < 3.35) tops.push(so.climb.y_bumper_top);
  return Math.max(...tops.filter((t) => t <= p[1] + 0.05));
}
export function skateStats(C, hMax, vMin, gapFn) {
  const gap = gapFn || groundGap(C, surfaceUnder, footGap);
  const runs = []; let contact = 0, skate = 0, worst = { v: 0 };
  for (let i = 0; i < 2; i++) { let run = 0, start = 0;
    for (let k = 0; k < C.frames.length; k++) { const fr = C.frames[k], pv = C.frames[k - 1], h = gap(fr, i); let sk = false;
      if (h <= hMax) { contact++; if (pv && pv.f === fr.f - 1) { const a = fr.j['ankle_' + 'RL'[i]], b = pv.j['ankle_' + 'RL'[i]], v = Math.hypot(a[0] - b[0], a[2] - b[2]) * 30; if (v > vMin) { sk = true; if (v > worst.v) worst = { v, at: `f${fr.f} foot${'RL'[i]}` }; } } }
      if (sk) { skate++; if (!run) start = fr.f; run++; } else { if (run) runs.push({ start, n: run, foot: 'RL'[i] }); run = 0; } }
    if (run) runs.push({ start, n: run, foot: 'RL'[i] }); }
  return { runs, contact, skate, worst };
}
export async function skateGate(T, opts = {}) {
  const C = await openTake(T); if (opts.plant) opts.plant(C);
  const P = C.P, hMax = pget(P, 'checks.8_footSkate.height_m'), vMin = pget(P, 'checks.8_footSkate.speed_mps'), runMax = pget(P, 'lane.skate_run_max_frames'), ratioMax = pget(P, 'lane.skate_frame_ratio_max');
  const popMax = pget(P, 'lane.foot_pop_mps'), tpMax = pget(P, 'lane.foot_teleport_m'), snapMax = pget(P, 'lane.foot_snap_m'), settleN = pget(P, 'lane.foot_land_frames'), dvMax = pget(P, 'lane.foot_land_dv_m');
  const gap = groundGap(C, surfaceUnder, footGap), FL = findFlights(C, supportFn(C, surfaceUnder, hMax), P), seated = seatedFn(C), inVeh = C.take.anchor.object !== 'world', F = C.frames;
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  let pop = { v: 0 }, nPop = 0, pairs = 0, tp = { d: 0 }, nTp = 0, snap = { d: 0 }, nSnap = 0, nLand = 0, nSunk = 0;
  for (let k = 1; k < F.length; k++) { const a = F[k], b = F[k - 1]; if (a.f !== b.f + 1) continue;
    for (const [i, s] of [...'RL'].entries()) { const p = a.j['ankle_' + s], q = b.j['ankle_' + s], d = dist(p, q), v = d * 30, ga = gap(a, i), gb = gap(b, i);
      if (d > tpMax) nTp++; if (d > tp.d) tp = { d, at: `f${a.f} foot${s}` };
      if (ga < -hMax) nSunk++;
      if (ga <= hMax && gb <= hMax) { if (d > snapMax) nSnap++; if (d > snap.d) snap = { d, at: `f${a.f} foot${s}` }; }
      else if (ga <= hMax && gb > hMax) {
        const c = F[k - 2], hLand = Math.hypot(p[0] - q[0], p[2] - q[2]), hPrev = c && c.f === b.f - 1 ? Math.hypot(b.j['ankle_' + s][0] - c.j['ankle_' + s][0], b.j['ankle_' + s][2] - c.j['ankle_' + s][2]) : 0;
        const sv = c && c.f === b.f - 1 ? [(p[0] - q[0]) - (q[0] - c.j['ankle_' + s][0]), (p[2] - q[2]) - (q[2] - c.j['ankle_' + s][2])] : [0, 0], dv = Math.hypot(sv[0], sv[1]), landBad = Math.max(hLand - hPrev - snapMax, dv - dvMax);
        if (landBad > 0) { nLand++; if (Math.max(hLand - hPrev, dv) > snap.d) snap = { d: Math.max(hLand - hPrev, dv), at: `f${a.f} foot${s} landing` }; }
        for (let m = 1; m <= settleN && k + m < F.length && F[k + m].f === a.f + m && gap(F[k + m], i) <= hMax; m++) { const e = dist(F[k + m].j['ankle_' + s], p); if (e > snapMax) { nLand++; if (e > snap.d) snap = { d: e, at: `f${F[k + m].f} foot${s} after landing` }; break; } }
      }
      if (ga > hMax && gb > hMax) continue;
      pairs++; if (v > popMax) nPop++; if (v > pop.v) pop = { v, at: `f${a.f} foot${s}` }; } }
  const nSeatedFr = inVeh ? F.filter(seated).length : 0, nSnapAll = nSnap + nLand;
  const popText = `, ${flightText(FL)}, foot pops ${nPop} of ${pairs} contact pairs checked (fastest ${pop.v.toFixed(1)} m/s${pop.at ? ' ' + pop.at : ''}, limit ${popMax}), teleports ${nTp} (worst ${(tp.d * 100).toFixed(1)} cm per frame${tp.at ? ' ' + tp.at : ''}, limit ${(tpMax * 100).toFixed(0)} cm), planted and landing snaps ${nSnapAll} (worst ${(snap.d * 100).toFixed(2)} cm${snap.at ? ' ' + snap.at : ''}, limit ${(snapMax * 100).toFixed(1)} cm)${nSunk ? `, ${nSunk} foot-frames below the floor (checked by G20/G22)` : ''}`;
  const S = skateStats(C, hMax, vMin, gap), longest = S.runs.reduce((m, r) => Math.max(m, r.n), 0), bad = S.runs.filter((r) => r.n > runMax), ratio = S.contact ? S.skate / S.contact : 0, clean = !nPop && !nTp && !nSnapAll;
  if (!pairs && F.length && !(inVeh && nSeatedFr === F.length)) return { ok: false, closed: true, text: `0 contact pairs checked in ${F.length} frames (${nSeatedFr} seated): the foot checks saw nothing, so the take is not proven${popText}` };
  if (!S.contact && inVeh) return { ok: clean, text: `${F.length} frames, take anchored to ${C.take.anchor.object}: seated ${nSeatedFr} frames (checked by G23), 0 contact frames (no foot within ${hMax} m of a vehicle surface or the ground), skate n/a${popText}` };
  if (!S.contact) return { ok: false, text: `0 contact frames in ${F.length}: no foot is within ${hMax} m of the ground` };
  const ok = !bad.length && ratio <= ratioMax && clean;
  return { ok, text: `${F.length} frames${inVeh ? ` (vehicle frame, ${C.take.anchor.object}${nSeatedFr ? `, seated ${nSeatedFr} frames checked by G23` : ''})` : ''}, ${S.contact} contact frames, ${S.skate} skate frames (ratio ${ratio.toFixed(4)} limit ${ratioMax}), longest run ${longest} limit ${runMax}${S.worst.at ? `, fastest ${S.worst.v.toFixed(2)} m/s (${S.worst.at})` : ''}${bad[0] ? `, first bad run f${bad[0].start} foot${bad[0].foot} ${bad[0].n} frames` : ''}${popText}` };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await gateMain({ skate: skateGate });
