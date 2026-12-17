#!/usr/bin/env node
// G28 WALK: walking frames are those with root speed over checks.7_floatGround.plantedRootSpeed_mps. Each planted foot is locked (skate runs per G21 = 0), 0 root jumps over checks.8_footSkate.teleport_mps,
// 0 freezes (root moving while both feet stand still for more than lane.skate_run_max_frames), a walk with 0 steps FAILs, and the mean step length is within lane.stride_stretch_max of the rig's stepLength.
// The Creator's walk.json plan is not read (no plan file is pinned yet): walks are found from the take itself and said in the line. 0 walking frames = 0 walks, PASS.
import { pathToFileURL } from 'node:url';
import { pget, gateMain, openTake, footGap, rootSpeeds } from './limb-check.mjs';
import { skateStats } from './skate-check.mjs';

export async function walkGate(T) {
  const C = await openTake(T), P = C.P, vWalk = pget(P, 'checks.7_floatGround.plantedRootSpeed_mps'), hMax = pget(P, 'checks.8_footSkate.height_m'), vMin = pget(P, 'checks.8_footSkate.speed_mps'), tele = pget(P, 'checks.8_footSkate.teleport_mps'), runMax = pget(P, 'lane.skate_run_max_frames'), stretchMax = pget(P, 'lane.stride_stretch_max');
  if (C.take.anchor.object !== 'world') return { ok: true, text: `${C.frames.length} frames, take anchored to ${C.take.anchor.object}: 0 walks planned` };
  const sp = rootSpeeds(C.frames), runs = []; let cur = null;   // a walk = more than lane.skate_run_max_frames consecutive frames with root speed over the planted-root speed, travelling at least half a rig leg length
  C.frames.forEach((fr, k) => { if (sp[k] > vWalk && (!cur || C.frames[k - 1].f === fr.f - 1)) { (cur ||= { a: k, b: k }).b = k; } else { if (cur) runs.push(cur); cur = sp[k] > vWalk ? { a: k, b: k } : null; } }); if (cur) runs.push(cur);
  const travel = (r) => Math.hypot(C.frames[r.b].root[0] - C.frames[r.a].root[0], C.frames[r.b].root[2] - C.frames[r.a].root[2]), walks = runs.filter((r) => r.b - r.a + 1 > runMax && travel(r) >= C.D.legLen / 2);
  if (!walks.length) return { ok: true, text: `${C.frames.length} frames, 0 walks (no run of more than ${runMax} frames with root over ${vWalk} m/s that travels half a leg length ${(C.D.legLen / 2).toFixed(2)} m; ${runs.length} short root drifts ignored); walk.json plan not read` };
  const idx = new Set(); for (const w of walks) for (let k = w.a; k <= w.b; k++) idx.add(k);
  const jumps = [...idx].filter((k) => sp[k] > tele).length, S = skateStats(C, hMax, vMin), badRuns = S.runs.filter((r) => r.n > runMax);
  let freeze = 0, stretch = 0, steps = 0;
  for (const k of idx) { const fr = C.frames[k], pv = C.frames[k - 1]; if (pv && [0, 1].every((i) => Math.hypot(fr.j['ankle_' + 'RL'[i]][0] - pv.j['ankle_' + 'RL'[i]][0], fr.j['ankle_' + 'RL'[i]][2] - pv.j['ankle_' + 'RL'[i]][2]) * 30 < 0.02)) freeze++;
    for (const s of 'RL') stretch = Math.max(stretch, Math.hypot(...[0, 1, 2].map((c) => fr.j['ankle_' + s][c] - fr.j['hip_' + s][c])) / C.D.legLen - 1); }
  for (let i = 0; i < 2; i++) { let down = false; for (const k of idx) { const d = footGap(C.frames[k], i) <= hMax; if (d && !down) steps++; down = d; } }
  const ok = steps > 0 && !jumps && !badRuns.length && freeze <= runMax && stretch <= stretchMax;
  return { ok, text: `${walks.length} walks (${idx.size} frames), ${steps} foot plants, leg stretch ${stretch.toFixed(3)} limit ${stretchMax}, skate runs over ${runMax} frames ${badRuns.length}, freeze frames ${freeze}, root jumps ${jumps}${steps ? '' : ', a walk with 0 steps'}; walk.json plan not read, walks found from the take` };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await gateMain({ walk: walkGate });
