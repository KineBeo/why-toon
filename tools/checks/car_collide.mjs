#!/usr/bin/env node
// Car collision check: from the world runner's data (the same D.cars frames the runner's scene.js places: [x, z, yaw, speed]),
// report per frame (1) pairs of cars whose footprints overlap (oriented rectangles, SAT, kind sizes from scene.js) and
// (2) cars whose centre is off every road centreline by more than half the road width + margin.
//   node tools/checks/car_collide.mjs --runner <world runner dir> --from F0 --to F1 [--step 5] [--margin 1.0] [--plant]
// --plant: self-test, copies car B onto car A's pose on the first frame; the overlap must be reported (exit 0 only if caught).
// Roads (limit): D.roads straight edges, D.plan.loopW/loopE polylines (6.5 m), D.oldRoads on the diagram nodes. The world's own road-network mesh is not read.
import fs from 'node:fs';
import path from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1]?.startsWith('--') || i + 1 >= process.argv.length ? true : process.argv[i + 1]); };
const runner = path.resolve(String(arg('runner', '')));
const scene = fs.readFileSync(path.join(runner, 'scene.js'), 'utf8');
const rel = /fetch\('([^']*data\.json)'\)/.exec(scene)?.[1];
if (!rel) { console.error('no data.json fetch in ' + path.join(runner, 'scene.js')); process.exit(2); }
const D = JSON.parse(fs.readFileSync(path.resolve(runner, rel), 'utf8'));
const f0 = +arg('from', 0), f1 = +arg('to', D.N - 1), step = +arg('step', 5), margin = +arg('margin', 1.0);
const SIZE = { taxi: [4.68, 1.77], car: [4.2, 1.75], van: [4.8, 1.9], truck: [5.6, 2.2] };   // [length, width] m, scene.js line 190

const NODES = { A: [0, -66], B: [-14, -33], C: [14, -33], D: [0, 0] };
const segs = [];   // [ax, az, bx, bz, width]
for (const r of D.roads || []) segs.push([...r.a, ...r.b, r.width]);
for (const pts of [D.plan?.loopW, D.plan?.loopE]) for (let i = 1; i < (pts || []).length; i++) segs.push([...pts[i - 1], ...pts[i], 6.5]);
for (const r of D.oldRoads || []) if (NODES[r.from] && NODES[r.to]) segs.push([...NODES[r.from], ...NODES[r.to], r.width]);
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
const rows = []; let nf = 0, nPairFrames = 0, nOff = 0, first = true;
for (let f = f0; f <= f1; f += step) {
  const live = cars.map(c => ({ ...c, p: c.frames[f] })).filter(c => c.p);
  if (plant && first && live.length >= 2) { live[1] = { ...live[1], p: [live[0].p[0] + 0.5, live[0].p[1], live[0].p[2], 0] }; }
  first = false; nf++;
  const fp = live.map(c => corners(c.p[0], c.p[1], c.p[2], c.size)), hit = [];
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    if (Math.hypot(live[i].p[0] - live[j].p[0], live[i].p[1] - live[j].p[1]) > 8) continue;
    const d = overlap(fp[i], fp[j]); if (d > 0.02) hit.push({ a: live[i].id, b: live[j].id, depth_m: +d.toFixed(2) });
  }
  const off = live.filter(c => offRoad(c.p[0], c.p[1])).map(c => ({ id: c.id, x: +c.p[0].toFixed(1), z: +c.p[1].toFixed(1) }));
  if (hit.length) nPairFrames++; if (off.length) nOff++;
  if (hit.length || off.length) rows.push({ f, overlaps: hit, off_road: off });
}
console.log(`car_collide ${path.basename(runner)} frames ${f0}-${f1} step ${step}: ${nf} frames, ${cars.length} cars, ${segs.length} road segments (margin ${margin} m)`);
for (const r of rows.slice(0, 40)) console.log(`f${r.f}${r.overlaps.length ? ' OVERLAP ' + r.overlaps.map(o => `${o.a}/${o.b} ${o.depth_m} m`).join(', ') : ''}${r.off_road.length ? ' OFF-ROAD ' + r.off_road.map(o => `${o.id}@${o.x},${o.z}`).join(', ') : ''}`);
if (rows.length > 40) console.log(`... ${rows.length - 40} more frames`);
console.log(`RESULT ${nPairFrames} frames with overlaps, ${nOff} frames with off-road cars`);
if (plant) { console.log(nPairFrames > 0 ? 'PLANT CAUGHT' : 'PLANT MISSED'); process.exit(nPairFrames > 0 ? 0 : 1); }
process.exit(nPairFrames || nOff ? 1 : 0);
