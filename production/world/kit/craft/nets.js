// craft: a signed-distance field to a mesh (moved from hall/lib.js, castle.js and fx/allout-sculpt.js, 02/12, unchanged).
//   surfaceNets     one vertex per crossed cell, pulled onto the surface; the hall's sculpts
//   netsBudget      the finest cell that keeps the mesh under a triangle budget
//   sculptBudget    a fine net brought down to its budget by edge collapse
//   surfaceNetsVec  the first variant (castle's dragon head, the all-out puffs and rocks): the same mesh but for the last bit
//                   of each vertex (it sums the crossings in a Vector3 and divides by multiplying by 1 / count), kept apart so
//                   neither prop moves
import * as THREE from 'three';
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js';
import { v3 } from './math.js';

// ---------------------------------------------------------------- surface nets
// One vertex per cell the surface crosses (the mean of its edge crossings, pulled onto the surface along the gradient), a
// quad per crossed grid edge, normals from the field's gradient.
export function surfaceNets(f, lo, hi, h) {
  const n = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / h) + 1), idx = (i, j, k) => (k * n[1] + j) * n[0] + i, F = new Float32Array(n[0] * n[1] * n[2]), p = v3();
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) F[idx(i, j, k)] = f(p.set(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h));
  const vid = new Int32Array(F.length).fill(-1), pos = [], nor = [], ind = [], E = 1e-3, q = v3(), t1 = v3();
  const grad = (x, y, z, out) => out.set(f(t1.set(x + E, y, z)) - f(t1.set(x - E, y, z)), f(t1.set(x, y + E, z)) - f(t1.set(x, y - E, z)), f(t1.set(x, y, z + E)) - f(t1.set(x, y, z - E))).normalize();
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], ED = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const d = new Float32Array(8), g = v3();
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let m = 0; for (let c = 0; c < 8; c++) { d[c] = F[idx(i + C[c][0], j + C[c][1], k + C[c][2])]; if (d[c] < 0) m++; } if (m === 0 || m === 8) continue;
    let sx = 0, sy = 0, sz = 0, cnt = 0;
    for (const [a, b] of ED) { if ((d[a] < 0) === (d[b] < 0)) continue; const t = d[a] / (d[a] - d[b]); sx += C[a][0] + t * (C[b][0] - C[a][0]); sy += C[a][1] + t * (C[b][1] - C[a][1]); sz += C[a][2] + t * (C[b][2] - C[a][2]); cnt++; }
    q.set(lo[0] + (i + sx / cnt) * h, lo[1] + (j + sy / cnt) * h, lo[2] + (k + sz / cnt) * h);
    for (let it = 0; it < 2; it++) { grad(q.x, q.y, q.z, g); const dd = f(t1.copy(q)); q.addScaledVector(g, -dd); }
    vid[idx(i, j, k)] = pos.length / 3; pos.push(q.x, q.y, q.z); grad(q.x, q.y, q.z, g); nor.push(g.x, g.y, g.z);
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const a = F[idx(i, j, k)] < 0;
    for (const [ax, c1, c2] of [[0, [0, -1, 0], [0, 0, -1]], [1, [0, 0, -1], [-1, 0, 0]], [2, [-1, 0, 0], [0, -1, 0]]]) {
      const o = [i, j, k]; o[ax]++; if (o[ax] >= n[ax]) continue; const b = F[idx(...o)] < 0; if (a === b) continue;
      const qd = [[0, 0, 0], c1, [c1[0] + c2[0], c1[1] + c2[1], c1[2] + c2[2]], c2].map(([x, y, z]) => vid[idx(i + x, j + y, k + z)]); if (qd.some(v => v < 0)) continue;
      if (a) ind.push(qd[0], qd[1], qd[2], qd[0], qd[2], qd[3]); else ind.push(qd[0], qd[2], qd[1], qd[0], qd[3], qd[2]);
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setIndex(ind);
  return geo;
}
// the finest cell whose mesh stays under maxTris (the cell grows by the square root of the overshoot)
export function netsBudget(f, lo, hi, maxTris, h0) {
  let h = h0, geo = null;
  for (let it = 0; it < 8; it++) { geo = surfaceNets(f, lo, hi, h); const t = geo.index.count / 3; if (t <= maxTris) return geo; h *= Math.sqrt(t / maxTris) * 1.02; }
  return geo;
}
// a fine sculpt brought down to its budget by edge collapse (three's SimplifyModifier): the shape keeps its silhouette where a
// coarse grid would lose it; vertices are pulled back onto the surface and normals taken from the field's gradient
export function sculptBudget(f, lo, hi, maxTris, h = 0.006) {
  const fine = surfaceNets(f, lo, hi, h), t = fine.index.count / 3;
  if (t <= maxTris) return fine;
  // only the vertices a face uses (surface nets leaves cell vertices at the grid's edge with none: the collapse chokes on them)
  const I = fine.index.array, F = fine.attributes.position, map = new Int32Array(F.count).fill(-1), pos = [], ind = [];
  for (const i of I) { if (map[i] < 0) { map[i] = pos.length / 3; pos.push(F.getX(i), F.getY(i), F.getZ(i)); } ind.push(map[i]); }
  const src = new THREE.BufferGeometry(); src.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); src.setIndex(ind);
  const n = pos.length / 3; let keep = Math.round(maxTris / 2), geo = null;
  for (let it = 0; it < 4; it++) { geo = new SimplifyModifier().modify(src.clone(), n - keep); const got = geo.index.count / 3; if (got <= maxTris) break; keep = Math.floor(keep * maxTris / got * 0.98); }
  const P = geo.attributes.position, nor = new Float32Array(P.count * 3), q = v3(), t1 = v3(), g = v3(), E = 1e-3;
  const grad = (x, y, z) => g.set(f(t1.set(x + E, y, z)) - f(t1.set(x - E, y, z)), f(t1.set(x, y + E, z)) - f(t1.set(x, y - E, z)), f(t1.set(x, y, z + E)) - f(t1.set(x, y, z - E))).normalize();
  for (let i = 0; i < P.count; i++) {
    q.fromBufferAttribute(P, i); for (let it = 0; it < 2; it++) { grad(q.x, q.y, q.z); q.addScaledVector(g, -f(t1.copy(q))); }
    P.setXYZ(i, q.x, q.y, q.z); grad(q.x, q.y, q.z); nor.set([g.x, g.y, g.z], i * 3);
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.deleteAttribute('uv');
  return geo;
}
export const trisOf = g => { let t = 0; g.traverse(o => { if (o.isMesh) t += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return t; };

// surface nets' first variant (castle's dragon head, the all-out puffs, rocks and logs), over [lo, hi] at cell h
export function surfaceNetsVec(f, lo, hi, h) {
  const n = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / h) + 1), idx = (i, j, k) => (k * n[1] + j) * n[0] + i, F = new Float32Array(n[0] * n[1] * n[2]), p = v3();
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) F[idx(i, j, k)] = f(p.set(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h));
  const vid = new Int32Array(F.length).fill(-1), pos = [], nor = [], ind = [], E = 1e-3, q0 = v3();
  const grad = q => { const a = f(q0.set(q.x + E, q.y, q.z)) - f(q0.set(q.x - E, q.y, q.z)), b = f(q0.set(q.x, q.y + E, q.z)) - f(q0.set(q.x, q.y - E, q.z)), c = f(q0.set(q.x, q.y, q.z + E)) - f(q0.set(q.x, q.y, q.z - E)); return v3(a, b, c).normalize(); };
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], ED = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const d = C.map(([a, b, c]) => F[idx(i + a, j + b, k + c)]); let m = 0; for (const x of d) if (x < 0) m++; if (m === 0 || m === 8) continue;
    const s = v3(); let cnt = 0;
    for (const [a, b] of ED) { if ((d[a] < 0) === (d[b] < 0)) continue; const t = d[a] / (d[a] - d[b]); s.add(v3(C[a][0] + t * (C[b][0] - C[a][0]), C[a][1] + t * (C[b][1] - C[a][1]), C[a][2] + t * (C[b][2] - C[a][2]))); cnt++; }
    s.divideScalar(cnt); const q = v3(lo[0] + (i + s.x) * h, lo[1] + (j + s.y) * h, lo[2] + (k + s.z) * h);
    for (let it = 0; it < 2; it++) { const g = grad(q), dd = f(v3(q.x, q.y, q.z)); q.addScaledVector(g, -dd); }
    vid[idx(i, j, k)] = pos.length / 3; pos.push(q.x, q.y, q.z); const g = grad(q); nor.push(g.x, g.y, g.z);
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const a = F[idx(i, j, k)] < 0;
    for (const [ax, c1, c2] of [[0, [0, -1, 0], [0, 0, -1]], [1, [0, 0, -1], [-1, 0, 0]], [2, [-1, 0, 0], [0, -1, 0]]]) {
      const o = [i, j, k]; o[ax]++; if (o[ax] >= n[ax]) continue; const b = F[idx(...o)] < 0; if (a === b) continue;
      const q = [[0, 0, 0], c1, [c1[0] + c2[0], c1[1] + c2[1], c1[2] + c2[2]], c2].map(([x, y, z]) => vid[idx(i + x, j + y, k + z)]); if (q.some(v => v < 0)) continue;
      if (a) ind.push(q[0], q[1], q[2], q[0], q[2], q[3]); else ind.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setIndex(ind);
  return geo;
}

