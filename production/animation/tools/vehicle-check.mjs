#!/usr/bin/env node
// G22 PENETRATION and G23 SEATED SHELL, on the posed rig in node (no browser).
// G22: body spheres against props (checks.1_penetration.tol_m; the holding hand lane.grip_depth_max_m), own capsules outside selfContactAllowed (checks.6_selfPenetration.capsuleTol_m),
//      and, for a take anchored to a vehicle, every part but the torso against the vehicle's proxy boxes (checks.2_sceneSdf.tol_m). A world-anchored take also needs the set meshes: not available without
//      a scene, so G22 FAILs closed there after measuring the rest.
// G23: a seated character (take anchored to a seat socket): head and torso too against each proxy box except the box the seat socket sits inside (cabin seats skip proxy-cab);
//      a left-seat torso never crosses the cabin centre line (x = 0). World-anchored takes have 0 seated characters.
import { pathToFileURL } from 'node:url';
import { FailClosed, pget, len, gateMain, openTake, segSeg, sphereBoxDepth } from './limb-check.mjs';
import { propAt, propBox, propIds, boxSd, holders, bodySpheres, capsules } from './grip-check.mjs';

const SHELL_PARTS = ['proxy-cab', 'proxy-hood', 'proxy-box', 'proxy-pod'];   // truck v012 split proxies (Kai/orchestrator 17/12); chassis and mirrors are not shell parts of the seat check
const inside = (p, b) => [0, 1, 2].every((i) => Math.abs(p[i] - b.c[i]) <= b.h[i]);
function shell(C, skipTorso) { // worst depth of body spheres into the vehicle proxy boxes, skipping the box the seat is inside
  const seat = C.take.anchor.socket && C.veh.sockets && C.veh.sockets[C.take.anchor.socket], boxes = Object.entries(C.veh.proxies).filter(([n, b]) => SHELL_PARTS.includes(n) && !(seat && inside(seat.p, b))), skipped = SHELL_PARTS.filter((k) => C.veh.proxies[k] && !boxes.find(([n]) => n === k));
  let worst = { d: -9 }; const bad = [];
  for (const fr of C.frames) for (const s of bodySpheres(C, fr)) { if (skipTorso && s.part === 'torso') continue; for (const [n, b] of boxes) { const d = sphereBoxDepth(s.c, s.r, b.c, b.h); if (d > worst.d) worst = { d, at: `f${fr.f} ${s.part} in ${n}` }; bad.push([d, fr.f, s.part, n]); } }
  return { worst, bad, skipped, boxes: boxes.map(([n]) => n) };
}
export async function penetration(T) {
  const C = await openTake(T), P = C.P, tolP = pget(P, 'checks.1_penetration.tol_m'), tolG = pget(P, 'lane.grip_depth_max_m'), tolS = pget(P, 'checks.2_sceneSdf.tol_m'), tolSelf = pget(P, 'checks.6_selfPenetration.capsuleTol_m'), allowed = pget(P, 'selfContactAllowed')[C.take.character] || [];
  const H = holders(C), bad = []; let wP = { d: -9 }, wG = { d: -9 };
  for (const id of propIds(C)) { const box = propBox(T, id); for (const fr of C.frames) { const pr = propAt(C, id, fr.f); if (!pr) continue;
    for (const s of bodySpheres(C, fr)) { const hi = s.part === 'handR' ? 0 : s.part === 'handL' ? 1 : -1, held = hi >= 0 && (H[id] || []).includes(hi), d = held ? -boxSd(pr, box, s.c) : s.r - boxSd(pr, box, s.c), tol = held ? tolG : tolP;   // a holding hand: how far its centre sits inside the prop (a fist always wraps a pen)
      if (held) { if (d > wG.d) wG = { d, at: `f${fr.f} ${s.part} in ${id}` }; } else if (d > wP.d) wP = { d, at: `f${fr.f} ${s.part} in ${id}` }; if (d > tol) bad.push(`f${fr.f} ${s.part} in ${id} ${(d * 100).toFixed(1)} cm${held ? ' (grip)' : ''}`); } } }
  // own capsules: every pair except the chain neighbours, outside the allowed contacts
  const chain = pget(P, 'bodyCapsules.chain'), alias = pget(P, 'bodyCapsules.allowAlias'), nm = (p) => alias[p] || p.replace(/[RL]$/, ''), adj = (a, b) => chain.some(([x, y]) => (nm(a) === x && nm(b) === y) || (nm(a) === y && nm(b) === x)); let wS = { d: -9 };
  for (const fr of C.frames) { const cs = capsules(C, fr); for (let i = 0; i < cs.length; i++) for (let k = i + 1; k < cs.length; k++) { const a = cs[i], b = cs[k]; if (adj(a.part, b.part) || a.part === b.part) continue;
    if (allowed.some((x) => fr.f >= x[0] && fr.f <= x[1] && ((x[2] === a.part && x[3] === b.part) || (x[2] === b.part && x[3] === a.part)))) continue;
    const d = a.r + b.r - segSeg(a.a, a.b, b.a, b.b); if (d > wS.d) wS = { d, at: `f${fr.f} ${a.part}/${b.part}` }; if (d > tolSelf) bad.push(`f${fr.f} own ${a.part} in ${b.part} ${(d * 100).toFixed(1)} cm`); } }
  let sh = '';
  if (C.take.anchor.object !== 'world') { if (!Object.keys(C.veh.proxies).length) throw new FailClosed(`${C.take.anchor.object} has no proxy boxes in the model: its shell cannot be measured`);
    const s = shell(C, true); sh = `, vehicle ${C.take.anchor.object} proxies [${s.boxes.join(' ')}] (skipped ${s.skipped.join(' ') || 'none'}) worst ${(s.worst.d * 100).toFixed(1)} cm (${s.worst.at || '-'}) limit ${tolS * 100} cm`; for (const [d, f, p, n] of s.bad) if (d > tolS) bad.push(`f${f} ${p} in ${n} ${(d * 100).toFixed(1)} cm`); }
  const text = `${C.frames.length} frames, props worst ${(wP.d * 100).toFixed(1)} cm (${wP.at || '-'}) limit ${tolP * 100} cm, grip (hand centre inside the prop) worst ${(wG.d * 100).toFixed(1)} cm (${wG.at || '-'}) limit ${tolG * 100} cm, own capsules worst ${(wS.d * 100).toFixed(1)} cm (${wS.at || '-'}) limit ${tolSelf * 100} cm${sh}, faults ${bad.length}${bad[0] ? ' first ' + bad[0] : ''}`;
  if (C.take.anchor.object === 'world') return { ok: false, closed: true, text: `set meshes need the scene geometry (browser), not available in node; measured: ${text}` };
  return { ok: !bad.length, text };
}
export async function seated(T) {
  const C = await openTake(T), P = C.P, tol = pget(P, 'checks.2_sceneSdf.tol_m'), a = C.take.anchor;
  if (a.object === 'world' || !/seat/.test(a.socket || '')) return { ok: true, text: `${C.frames.length} frames, 0 seated characters (anchor ${a.object}${a.socket ? ' ' + a.socket : ''})` };
  if (!Object.keys(C.veh.proxies).length) throw new FailClosed(`${a.object} has no proxy boxes in the model: its shell cannot be measured`);
  const s = shell(C, false), seat = C.veh.sockets[a.socket].p, side = Math.abs(seat[0]) < 0.01 ? 0 : Math.sign(seat[0]); let cross = null, worstX = 0;
  if (side) for (const fr of C.frames) for (const sp of bodySpheres(C, fr)) { if (sp.part !== 'torso') continue; const x = -side * sp.c[0]; if (x > worstX) { worstX = x; } if (x > 0 && !cross) cross = `f${fr.f} torso centre x ${sp.c[0].toFixed(2)} across the centre line`; }
  const bad = s.bad.filter(([d]) => d > tol);
  return { ok: !bad.length && !cross, text: `${C.frames.length} frames, seated at ${a.socket}, shell parts [${s.boxes.join(' ')}] (skipped ${s.skipped.join(' ') || 'none'}), worst depth ${(s.worst.d * 100).toFixed(1)} cm (${s.worst.at || '-'}) limit ${tol * 100} cm, over ${bad.length}${bad[0] ? ' first f' + bad[0][1] + ' ' + bad[0][2] + ' in ' + bad[0][3] : ''}, centre line ${cross || 'not crossed'}; seat, dash, wheel and door meshes are not in the model: only proxy boxes` };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await gateMain({ penetration, seated });
