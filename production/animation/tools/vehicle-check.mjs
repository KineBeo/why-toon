#!/usr/bin/env node
// G22 PENETRATION and G23 SEATED SHELL, on the posed rig in node (no browser).
// G22: body spheres against props (checks.1_penetration.tol_m; the holding hand lane.grip_depth_max_m), own capsules outside selfContactAllowed (checks.6_selfPenetration.capsuleTol_m),
//      and, for a take anchored to a vehicle, every part but the torso against the vehicle's proxy boxes (checks.2_sceneSdf.tol_m). A world-anchored take also needs the set meshes: not available without
//      a scene, so G22 FAILs closed there after measuring the rest.
// G23: a seated character (take anchored to a seat socket): head and torso too against each proxy box except the box the seat socket sits inside (cabin seats skip proxy-cab);
//      a left-seat torso never crosses the cabin centre line (x = 0). World-anchored takes have 0 seated characters.
import { pathToFileURL } from 'node:url';
import { FailClosed, pget, len, gateMain, openTake, segSeg, sphereBoxDepth } from './limb-check.mjs';
import { seatedFn } from './flight.mjs';
import { nodeAngleDeg, doorProps, attachSiblings, heldAt, propAt, propBox, propIds, boxSd, holders, bodySpheres, capsules } from './grip-check.mjs';

const SHELL_PARTS = ['proxy-cab', 'proxy-hood', 'proxy-box', 'proxy-pod'];   // truck v012 split proxies (Kai/orchestrator 17/12); chassis and mirrors are not shell parts of the seat check. A vehicle with lane params proxies (params.proxies.<name>.boxes) uses all its boxes.
const inside = (p, b) => [0, 1, 2].every((i) => Math.abs(p[i] - b.c[i]) <= b.h[i]);
const SEAT_NEAR = { xz: 0.3, y: 0.4 };   // hips within this of a seat socket: a character anchored to the vehicle itself still sits there
// the rig draws each leg as a curved tube (rig.CV.leg_*, radius D.legR): spheres along that curve, not only at the joints
function legSpheres(C, fr) { const out = []; (fr.legPts || []).forEach((pts, i) => { if (pts) for (const p of pts) out.push({ part: 'leg' + 'RL'[i], c: p, r: C.D.legR }); }); return out; }
function hatSpheres(fr) { const out = []; for (const h of fr.hat || []) for (let i = 0; i <= 6; i++) out.push({ part: 'head', c: [0, 1, 2].map((k) => h.a[k] + (h.b[k] - h.a[k]) * i / 6), r: h.r }); return out; }   // the worn cap or hat: capsules from the headwear part, sampled along their length
const nearSeat = (fr, p) => Math.hypot(fr.hips[0] - p[0], fr.hips[2] - p[2]) <= SEAT_NEAR.xz && Math.abs(fr.hips[1] - p[1]) <= SEAT_NEAR.y;
function seatOf(C) { // the seat socket the character sits at: the anchor socket, else the seat socket nearest the hips on a frame where they are near it; which frames are seated is seatedFn (shared with G20 and G21)
  const a = C.take.anchor, S = C.veh && C.veh.sockets; if (!S) return null; if (/seat/.test(a.socket || '') && S[a.socket]) return { name: a.socket, p: S[a.socket].p, all: true };
  let best = null; for (const [n, v] of Object.entries(S)) { if (!/seat/.test(n)) continue; for (const fr of C.frames) { const dxz = Math.hypot(fr.hips[0] - v.p[0], fr.hips[2] - v.p[2]); if (nearSeat(fr, v.p) && (!best || dxz < best.dxz)) best = { name: n, p: v.p, dxz, all: false }; } }
  return best; }
function failBoxes(bad, tol) { // every box a part crosses beyond the limit: "head: proxy-roof 3.1 cm (f12), proxy-dash 1.2 cm (f9)"
  const m = {}; for (const [d, f, p, n] of bad) { if (d <= tol) continue; const k = p.replace(/[RL]$/, ''); m[k] ||= {}; if (!m[k][n] || d > m[k][n].d) m[k][n] = { d, f }; }
  return Object.entries(m).map(([k, v]) => `${k}: ${Object.entries(v).sort((x, y) => y[1].d - x[1].d).map(([n, o]) => `${n} ${(o.d * 100).toFixed(1)} cm (f${o.f})`).join(', ')}`).join('; ') || 'none'; }
const laneKey = (P, k) => pget(P, 'lane.' + k);
const poke = (s, b) => Math.max(...[0, 1, 2].map((i) => Math.abs(s.c[i] - b.c[i]) + s.r - b.h[i]));
function cabDepth(C, s, b, f, dFull) { // a part inside the solid cab box on a not-seated frame: legal only inside the interior box, or through the doorway of an open door on its side
  const P = C.P, wall = laneKey(P, 'cab_wall_m'), open = laneKey(P, 'door_open_deg'), dw = laneKey(P, 'cab_door_width_m'), dh = laneKey(P, 'cab_door_height_m');
  let best = poke(s, { c: b.c, h: b.h.map((x) => x - wall) });
  for (const { id, node } of doorProps(C)) { const piv = C.veh.sockets[node]; if (!piv || Math.sign(piv.p[0]) !== Math.sign(s.c[0])) continue; const ang = nodeAngleDeg(C, id, f); if (ang === null || ang <= open) continue;
    const sx = Math.sign(piv.p[0]), hx = b.h[0] + 0.6, lo = b.c[1] - b.h[1] - 0.5;
    best = Math.min(best, poke(s, { c: [sx * hx / 2, lo + (dh + 0.5) / 2, piv.p[2] - dw / 2], h: [hx / 2, (dh + 0.5) / 2, dw / 2] })); }
  return Math.min(best, dFull);
}
function shell(C, skipTorso, st, onlySeated) { // worst depth of body spheres and leg tube samples into the vehicle proxy boxes; on a seated frame the box the seat sits inside is skipped
  const names = C.veh.fromParams ? Object.keys(C.veh.proxies) : SHELL_PARTS, all = Object.entries(C.veh.proxies).filter(([n]) => names.includes(n));
  if (!all.length) throw new FailClosed(`${C.take.anchor.object} has no proxy boxes to measure against (proxy source: ${C.veh.source})`);
  const seatBox = new Set(st ? all.filter(([, b]) => inside(st.p, b)).map(([n]) => n) : []), skipped = [...seatBox];
  let worst = { d: -9 }; const bad = [], byPart = {}, hat = C.veh.fromParams;   // the worn cap counts only for a vehicle whose proxies come from the lane params (the truck's stay as they were)
  const floorBox = (n) => /floor|sill/.test(n);   // floor and sills judge the leg tubes only (a seated pelvis sphere is bigger than the pelvis); every other box judges every part
  let used = 0; const isSeated = seatedFn(C);
  for (const fr of C.frames) { const seated = isSeated(fr); if (onlySeated && !seated) continue; if (seated) used++;
    for (const s of [...bodySpheres(C, fr), ...legSpheres(C, fr), ...(hat ? hatSpheres(fr) : [])]) { if (skipTorso && seated && s.part === 'torso') continue; const isLeg = /^leg/.test(s.part);
      for (const [n, b] of all) { if (!isLeg && floorBox(n)) continue; if (seated && seatBox.has(n)) continue; let d = sphereBoxDepth(s.c, s.r, b.c, b.h); if (!seated && n === 'proxy-cab' && d > 0 && C.veh.fromParams !== true) d = cabDepth(C, s, b, fr.f, d); if (d > worst.d) worst = { d, at: `f${fr.f} ${s.part} in ${n}` }; const k = s.part.replace(/[RL]$/, ''); if (!byPart[k] || d > byPart[k].d) byPart[k] = { d, at: `f${fr.f} ${s.part} in ${n}` }; bad.push([d, fr.f, s.part, n]); } } }
  worst.byPart = Object.entries(byPart).filter(([, v]) => v.d > -9).sort((a, b) => b[1].d - a[1].d).slice(0, 5).map(([k, v]) => `${k} ${(v.d * 100).toFixed(1)} cm (${v.at})`).join('; ');
  return { worst, bad, skipped, boxes: all.map(([n]) => n), used };
}
export async function penetration(T, hook) {
  const C = await openTake(T); await attachSiblings(C, T); if (hook) hook(C);
  const  P = C.P, tolP = pget(P, 'checks.1_penetration.tol_m'), tolG = pget(P, 'lane.grip_depth_max_m'), tolS = pget(P, 'checks.2_sceneSdf.tol_m'), tolSelf = pget(P, 'checks.6_selfPenetration.capsuleTol_m'), allowed = pget(P, 'selfContactAllowed')[C.take.character] || [];
  const H = holders(C), bad = []; let wP = { d: -9 }, wG = { d: -9 };
  for (const id of propIds(C)) { const box = propBox(T, id); for (const fr of C.frames) { const pr = propAt(C, id, fr.f); if (!pr) continue;
    for (const s of bodySpheres(C, fr)) { const hi = s.part === 'handR' ? 0 : s.part === 'handL' ? 1 : -1, held = hi >= 0 && heldAt(C, id, hi, fr.f), d = held ? -boxSd(pr, box, s.c) : s.r - boxSd(pr, box, s.c), tol = held ? tolG : tolP;   // a holding hand: how far its centre sits inside the prop (a fist always wraps a pen)
      if (held) { if (d > wG.d) wG = { d, at: `f${fr.f} ${s.part} in ${id}` }; } else if (d > wP.d) wP = { d, at: `f${fr.f} ${s.part} in ${id}` }; if (d > tol) bad.push(`f${fr.f} ${s.part} in ${id} ${(d * 100).toFixed(1)} cm${held ? ' (grip)' : ''}`); } } }
  // own capsules: every pair except the chain neighbours, outside the allowed contacts
  const chain = pget(P, 'bodyCapsules.chain'), alias = pget(P, 'bodyCapsules.allowAlias'), nm = (p) => alias[p] || p.replace(/[RL]$/, ''), adj = (a, b) => chain.some(([x, y]) => (nm(a) === x && nm(b) === y) || (nm(a) === y && nm(b) === x)); let wS = { d: -9 };
  for (const fr of C.frames) { const cs = capsules(C, fr); for (let i = 0; i < cs.length; i++) for (let k = i + 1; k < cs.length; k++) { const a = cs[i], b = cs[k]; if (adj(a.part, b.part) || a.part === b.part) continue;
    if (allowed.some((x) => fr.f >= x[0] && fr.f <= x[1] && ((x[2] === a.part && x[3] === b.part) || (x[2] === b.part && x[3] === a.part)))) continue;
    const d = a.r + b.r - segSeg(a.a, a.b, b.a, b.b); if (d > wS.d) wS = { d, at: `f${fr.f} ${a.part}/${b.part}` }; if (d > tolSelf) bad.push(`f${fr.f} own ${a.part} in ${b.part} ${(d * 100).toFixed(1)} cm`); } }
  let sh = '';
  if (C.take.anchor.object !== 'world') { if (!Object.keys(C.veh.proxies).length) throw new FailClosed(`${C.take.anchor.object} has no proxy boxes in the model or in params proxies.${C.take.anchor.object}: its shell cannot be measured`);
    const st = seatOf(C), s = shell(C, true, st, false); sh = `, vehicle ${C.take.anchor.object} proxies from ${C.veh.source} [${s.boxes.join(' ')}] (seat box skipped on ${s.used} seated frames of ${C.frames.length}: ${s.skipped.join(' ') || 'none'}), cap shapes ${C.hatCount}, worst ${(s.worst.d * 100).toFixed(1)} cm (${s.worst.at || '-'}) limit ${tolS * 100} cm; worst per part: ${s.worst.byPart}; failing boxes per part: ${failBoxes(s.bad, tolS)}`; for (const [d, f, p, n] of s.bad) if (d > tolS) bad.push(`f${f} ${p} in ${n} ${(d * 100).toFixed(1)} cm`); }
  const text = `${C.frames.length} frames, props from ${['own take', ...C.sibLoaded].join(' + ')}${C.sibSkipped.length ? ' (siblings not used: ' + C.sibSkipped.join(', ') + ')' : ''}, props worst penetration (negative = clear) ${(wP.d * 100).toFixed(1)} cm (${wP.at || '-'}) limit ${tolP * 100} cm, grip (hand centre inside the prop) worst ${(wG.d * 100).toFixed(1)} cm (${wG.at || '-'}) limit ${tolG * 100} cm, own capsules worst ${(wS.d * 100).toFixed(1)} cm (${wS.at || '-'}) limit ${tolSelf * 100} cm${sh}, faults ${bad.length}${bad[0] ? ' first ' + bad[0] : ''}`;
  if (C.take.anchor.object === 'world') return { ok: false, closed: true, text: `set meshes need the scene geometry (browser), not available in node; measured: ${text}` };
  return { ok: !bad.length, text };
}
export async function seated(T, hook) {
  const C = await openTake(T); if (hook) hook(C); const P = C.P, tol = pget(P, 'checks.2_sceneSdf.tol_m'), a = C.take.anchor, st = a.object === 'world' ? null : seatOf(C);
  if (!st) return { ok: true, text: `${C.frames.length} frames, 0 seated characters (anchor ${a.object}${a.socket ? ' ' + a.socket : ''}, hips never near a seat socket)` };
  if (!Object.keys(C.veh.proxies).length) throw new FailClosed(`${a.object} has no proxy boxes in the model or in params proxies.${a.object}: its shell cannot be measured`);
  const s = shell(C, false, st, true), seat = st.p, side = Math.abs(seat[0]) < 0.01 ? 0 : Math.sign(seat[0]); let cross = null, worstX = 0;
  const isSeated = seatedFn(C); if (side) for (const fr of C.frames) { if (!isSeated(fr)) continue; for (const sp of bodySpheres(C, fr)) { if (sp.part !== 'torso') continue; const x = -side * sp.c[0]; if (x > worstX) { worstX = x; } if (x > 0 && !cross) cross = `f${fr.f} torso centre x ${sp.c[0].toFixed(2)} across the centre line`; } }
  const bad = s.bad.filter(([d]) => d > tol);
  return { ok: !bad.length && !cross, text: `${C.frames.length} frames, ${s.used} seated frames (${st.all ? 'anchored to' : 'hips near'} ${st.name}), proxies from ${C.veh.source}, shell parts [${s.boxes.join(' ')}] (seat box skipped on seated frames: ${s.skipped.join(' ') || 'none'}), cap shapes ${C.hatCount}, worst depth ${(s.worst.d * 100).toFixed(1)} cm (${s.worst.at || '-'}) limit ${tol * 100} cm; worst per part: ${s.worst.byPart}; failing boxes per part: ${failBoxes(s.bad, tol)}, over ${bad.length}${bad[0] ? ' first f' + bad[0][1] + ' ' + bad[0][2] + ' in ' + bad[0][3] + ' ' + (bad[0][0] * 100).toFixed(1) + ' cm' : ''}, centre line ${cross || 'not crossed'}; seat, dash, wheel and door meshes are not in the model: only proxy boxes` };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await gateMain({ penetration, seated });
