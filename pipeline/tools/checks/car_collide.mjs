#!/usr/bin/env node
// Car collision check: from the world runner's data (the same D.cars frames the runner's scene.js places: [x, z, yaw, speed]),
// report per frame (1) pairs of cars whose footprints overlap (oriented rectangles, SAT, kind sizes from scene.js) and
// (2) cars whose centre is off every road centreline by more than half the road width + margin.
//   node tools/checks/car_collide.mjs --runner <world runner dir> --from F0 --to F1 [--step 5] [--margin 1.0] [--plant]
// --plant: self-test on the first frame: car B is put 0.5 m from car A (must be reported as that overlap) and car C 200 m east of its pose (must be reported off-road); exit 0 only if both are caught.
// Cars: D.cars, then the runner's motion-cars.json when its scene.js fetches one (replace frames per id, add cars), the same way scene.js applies it.
// Roads: D.roads straight edges, D.plan.loopW/loopE polylines (6.5 m), D.oldRoads on the diagram nodes, and every box(...) of the ROAD material
//   with numeric size and position in scene.js (the north city street and the cross street are only there), and road() calls whose ends evaluate from
//   numbers, cx (= D.plan.CX) and PL (= D.plan), narrowest per pair of ends (the carriageway, not the pavement under it).
import fs from 'node:fs';
import path from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1]?.startsWith('--') || i + 1 >= process.argv.length ? true : process.argv[i + 1]); };
const runner = path.resolve(String(arg('runner', '')));
const scene = fs.readFileSync(path.join(runner, 'scene.js'), 'utf8');
const rel = /fetch\('([^']*data\.json)'\)/.exec(scene)?.[1];
if (!rel) { console.error('no data.json fetch in ' + path.join(runner, 'scene.js')); process.exit(2); }
const D = JSON.parse(fs.readFileSync(path.resolve(runner, rel), 'utf8'));
const mcRel = /fetch\('([^']*motion-cars\.json)'\)/.exec(scene)?.[1];
const MC = mcRel ? JSON.parse(fs.readFileSync(path.resolve(runner, mcRel), 'utf8')) : null;
if (MC) { for (const c of D.cars) if (MC.replace?.[c.id]) c.frames = MC.replace[c.id]; D.cars.push(...(MC.add || [])); }
const f0 = +arg('from', 0), f1 = +arg('to', D.N - 1), step = +arg('step', 5), margin = +arg('margin', 1.0);
if (![f0, f1, step, margin].every(Number.isFinite) || f0 > f1 || step < 1) { console.error(`bad --from/--to/--step/--margin: ${f0} ${f1} ${step} ${margin}`); process.exit(2); }
const SIZE = { taxi: [4.68, 1.77], car: [4.2, 1.75], van: [4.8, 1.9], truck: [5.6, 2.2] };   // [length, width] m, scene.js line 190

const NODES = { A: [0, -66], B: [-14, -33], C: [14, -33], D: [0, 0] };
const segs = [];   // [ax, az, bx, bz, width]
for (const r of D.roads || []) segs.push([...r.a, ...r.b, r.width]);
for (const pts of [D.plan?.loopW, D.plan?.loopE]) for (let i = 1; i < (pts || []).length; i++) segs.push([...pts[i - 1], ...pts[i], 6.5]);
for (const r of D.oldRoads || []) if (NODES[r.from] && NODES[r.to]) segs.push([...NODES[r.from], ...NODES[r.to], r.width]);
const NUM = '(-?[\\d.]+)', boxRe = new RegExp(`\\bbox\\(${NUM},\\s*${NUM},\\s*${NUM},\\s*ROAD,\\s*${NUM},\\s*${NUM},\\s*${NUM}`, 'g');
let nBox = 0;
for (const m of scene.matchAll(boxRe)) {   // box(w, h, d, ROAD, x, y, z): an axis-aligned slab, w along x, d along z -> its long axis as a segment, the short side as width
  const [w, , d, x, , z] = m.slice(1).map(Number); nBox++;
  segs.push(d >= w ? [x, z - d / 2, x, z + d / 2, w] : [x - w / 2, z, x + w / 2, z, d]);
}
// road([ax, az], [bx, bz], w, mat): ends written with cx (= D.plan.CX where scene.js draws the trunk) and PL (= D.plan); the same ends drawn twice are
// pavement (wide) under carriageway (narrow): only the narrowest is a road. A call whose ends do not evaluate is skipped.
const roadCalls = new Map(); let nRoad = 0;
for (const m of scene.matchAll(/\broad\(\[([^\]]+)\],\s*\[([^\]]+)\],\s*([\d.]+)/g)) {
  try {
    const pt = t => t.split(',').map(e => Function('cx', 'PL', `return (${e})`)(D.plan?.CX, D.plan)), a = pt(m[1]), b = pt(m[2]), k = `${a}|${b}`;
    if (![...a, ...b].every(Number.isFinite) || a.length !== 2 || b.length !== 2) continue;
    if (!roadCalls.has(k) || roadCalls.get(k)[4] > +m[3]) roadCalls.set(k, [...a, ...b, +m[3]]);
  } catch { /* computed from a local we do not have */ }
}
for (const sg of roadCalls.values()) { segs.push(sg); nRoad++; }
const dSeg = (px, pz, [ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2)); return Math.hypot(px - (ax + t * dx), pz - (az + t * dz)); };
const offRoad = (x, z) => !segs.some(s => dSeg(x, z, s) <= s[4] / 2 + margin);

// Footprint corners; yaw as in scene.js (rotation.y: local +z (length) maps to (sin yaw, cos yaw) in x,z).
function corners(x, z, yaw, [L, W]) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [x + fx * a * L / 2 + rx * b * W / 2, z + fz * a * L / 2 + rz * b * W / 2]);
}
function overlap(A, B) {   // SAT, returns penetration depth in m (0 = apart)
  let min = Infinity;
  for (const P of [A, B]) for (let i = 0; i < 4; i++) {
    const [x1, z1] = P[i], [x2, z2] = P[(i + 1) % 4], nx = z2 - z1, nz = -(x2 - x1), n = Math.hypot(nx, nz) || 1, ax = nx / n, az = nz / n;
    const pr = Q => { const v = Q.map(([x, z]) => x * ax + z * az); return [Math.min(...v), Math.max(...v)]; }, [a0, a1] = pr(A), [b0, b1] = pr(B);
    const o = Math.min(a1, b1) - Math.max(a0, b0); if (o <= 0) return 0; min = Math.min(min, o);
  }
  return min;
}

const cars = D.cars.map(c => ({ id: c.id, size: SIZE[c.kind || (c.taxi ? 'taxi' : 'car')], frames: c.frames }));
const plant = arg('plant', false) === true;
const rows = []; let nf = 0, nPairFrames = 0, nOff = 0, first = true, pl = null;
for (let f = f0; f <= f1; f += step) {
  const live = cars.map(c => ({ ...c, p: c.frames[f] })).filter(c => c.p);
  const planting = plant && first && live.length >= 3;
  if (planting) { live[1] = { ...live[1], p: [live[0].p[0] + 0.5, live[0].p[1], live[0].p[2], 0] }; live[2] = { ...live[2], p: [live[2].p[0] + 200, live[2].p[1], live[2].p[2], 0] }; }
  first = false; nf++;
  const fp = live.map(c => corners(c.p[0], c.p[1], c.p[2], c.size)), hit = [];
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    if (Math.hypot(live[i].p[0] - live[j].p[0], live[i].p[1] - live[j].p[1]) > 8) continue;
    const d = overlap(fp[i], fp[j]); if (d > 0.02) hit.push({ a: live[i].id, b: live[j].id, depth_m: +d.toFixed(2) });
  }
  const off = live.filter(c => offRoad(c.p[0], c.p[1])).map(c => ({ id: c.id, x: +c.p[0].toFixed(1), z: +c.p[1].toFixed(1) }));
  if (planting) pl = { f, overlap: hit.some(h => h.a === live[0].id && h.b === live[1].id), offRoad: off.some(o => o.id === live[2].id), ids: [live[0].id, live[1].id, live[2].id] };
  if (hit.length) nPairFrames++; if (off.length) nOff++;
  if (hit.length || off.length) rows.push({ f, overlaps: hit, off_road: off });
}
console.log(`car_collide ${path.basename(runner)} frames ${f0}-${f1} step ${step}: ${nf} frames, ${cars.length} cars, ${segs.length} road segments (${nBox} ROAD boxes + ${nRoad} road() calls from scene.js, margin ${margin} m)${MC ? `, motion-cars: ${Object.keys(MC.replace || {}).length} replaced, ${(MC.add || []).length} added` : ''}`);
for (const r of rows.slice(0, 40)) console.log(`f${r.f}${r.overlaps.length ? ' OVERLAP ' + r.overlaps.map(o => `${o.a}/${o.b} ${o.depth_m} m`).join(', ') : ''}${r.off_road.length ? ' OFF-ROAD ' + r.off_road.map(o => `${o.id}@${o.x},${o.z}`).join(', ') : ''}`);
if (rows.length > 40) console.log(`... ${rows.length - 40} more frames`);
console.log(`RESULT ${nPairFrames} frames with overlaps, ${nOff} frames with off-road cars`);
if (!nf) { console.error('no frame checked'); process.exit(2); }
if (plant) {
  if (!pl) { console.log('PLANT NOT_RUN: no frame with 3 live cars'); process.exit(1); }
  console.log(`PLANT f${pl.f} overlap ${pl.ids[0]}/${pl.ids[1]}: ${pl.overlap ? 'CAUGHT' : 'MISSED'}; off-road ${pl.ids[2]}: ${pl.offRoad ? 'CAUGHT' : 'MISSED'}`);
  process.exit(pl.overlap && pl.offRoad ? 0 : 1);
}
process.exit(nPairFrames || nOff ? 1 : 0);
