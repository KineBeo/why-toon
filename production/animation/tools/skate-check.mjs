#!/usr/bin/env node
// G21 SKATE: collects every frame (step 1). A skate frame is a foot lower than checks.8_footSkate.height_m above the ground moving faster than checks.8_footSkate.speed_mps (no upper cap).
// 0 runs longer than lane.skate_run_max_frames; skate frames <= lane.skate_frame_ratio_max of contact frames. Ground = the rig root height (take-format: root on the floor).
// A take anchored to a vehicle has no ground under its feet: reported n/a (G23 judges it against the shell).
import { pathToFileURL } from 'node:url';
import { pget, gateMain, openTake, footGap } from './limb-check.mjs';

export function skateStats(C, hMax, vMin) {
  const runs = []; let contact = 0, skate = 0, worst = { v: 0 };
  for (let i = 0; i < 2; i++) { let run = 0, start = 0;
    for (let k = 0; k < C.frames.length; k++) { const fr = C.frames[k], pv = C.frames[k - 1], h = footGap(fr, i); let sk = false;
      if (h <= hMax) { contact++; if (pv && pv.f === fr.f - 1) { const a = fr.j['ankle_' + 'RL'[i]], b = pv.j['ankle_' + 'RL'[i]], v = Math.hypot(a[0] - b[0], a[2] - b[2]) * 30; if (v > vMin) { sk = true; if (v > worst.v) worst = { v, at: `f${fr.f} foot${'RL'[i]}` }; } } }
      if (sk) { skate++; if (!run) start = fr.f; run++; } else { if (run) runs.push({ start, n: run, foot: 'RL'[i] }); run = 0; } }
    if (run) runs.push({ start, n: run, foot: 'RL'[i] }); }
  return { runs, contact, skate, worst };
}
export async function skateGate(T) {
  const C = await openTake(T), P = C.P, hMax = pget(P, 'checks.8_footSkate.height_m'), vMin = pget(P, 'checks.8_footSkate.speed_mps'), runMax = pget(P, 'lane.skate_run_max_frames'), ratioMax = pget(P, 'lane.skate_frame_ratio_max');
  if (C.take.anchor.object !== 'world') return { ok: true, text: `${C.frames.length} frames, take anchored to ${C.take.anchor.object}: no ground under the feet, skate n/a (feet judged by G23)` };
  const S = skateStats(C, hMax, vMin), longest = S.runs.reduce((m, r) => Math.max(m, r.n), 0), bad = S.runs.filter((r) => r.n > runMax), ratio = S.contact ? S.skate / S.contact : 0;
  if (!S.contact) return { ok: false, text: `0 contact frames in ${C.frames.length}: no foot is within ${hMax} m of the ground` };
  const ok = !bad.length && ratio <= ratioMax;
  return { ok, text: `${C.frames.length} frames, ${S.contact} contact frames, ${S.skate} skate frames (ratio ${ratio.toFixed(4)} limit ${ratioMax}), longest run ${longest} limit ${runMax}${S.worst.at ? `, fastest ${S.worst.v.toFixed(2)} m/s (${S.worst.at})` : ''}${bad[0] ? `, first bad run f${bad[0].start} foot${bad[0].foot} ${bad[0].n} frames` : ''}` };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await gateMain({ skate: skateGate });
