import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import design from './aventador.json' with { type: 'json' };
import { applyCreases, creasesOf, buildParts, chamferDisc, surfaceProbe, ySpokeRim, caliperGeo, bulgeTyre } from './aventador-detail.js';

const isObj = o => o !== null && typeof o === 'object' && !Array.isArray(o);
const V = o => (isObj(o) && 'value' in o ? o.value : o);
export const values = o => (isObj(o) ? ('value' in o && 'unit' in o ? o.value : Object.fromEntries(Object.entries(o).map(([k, x]) => [k, values(x)]))) : o);

export function mergeDesign(base, over) {
  if (!isObj(base) || !isObj(over)) return structuredClone(over);
  const out = structuredClone(base);
  for (const [k, v] of Object.entries(over)) if (k !== 'extends') out[k] = k in out ? mergeDesign(out[k], v) : structuredClone(v);
  return out;
}

export function resolveDesign(table, id) {
  const chain = [], seen = new Set();
  for (let at = id; at !== undefined; at = table[at].extends) {
    if (!(at in table)) throw new Error(`design "${at}" does not exist`);
    if (seen.has(at)) throw new Error(`design chain loops at "${at}"`);
    seen.add(at); chain.unshift(at);
  }
  return scaleDesign(chain.reduce((acc, k) => mergeDesign(acc, table[k]), {}));
}

export function scaleDesign(D) {
  const s = V(D.scale), keep = new Set(V(D.scaleKeep));
  const mul = (x, key) => (keep.has(key) ? x : typeof x === 'number' ? x * s : Array.isArray(x) ? x.map(y => mul(y, key)) : isObj(x) ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, mul(y, k)])) : x);
  const walk = (o, unit) => {
    if (Array.isArray(o)) return o.map(x => walk(x, unit));
    if (!isObj(o)) return o;
    const u = o.unit ?? unit, out = {};
    for (const [k, x] of Object.entries(o)) out[k] = k === 'value' && u === 'm' ? mul(x, k) : keep.has(k) ? x : walk(x, u);
    return out;
  };
  return walk(D, undefined);
}

export const baseDesign = () => resolveDesign({ [design.id]: design }, design.id);

const table = pts => { const t = [...pts].sort((a, b) => a[0] - b[0]), n = t.length, y = i => t[Math.max(0, Math.min(n - 1, i))][1]; return x => {
  if (x <= t[0][0]) return t[0][1];
  for (let i = 1; i < n; i++) if (x <= t[i][0]) {
    const u = (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0]), p0 = y(i - 2), p1 = y(i - 1), p2 = y(i), p3 = y(i + 1);
    return p1 + (p2 - p0) * u / 2 + (p0 - p1 * 2 - p1 / 2 + p2 * 2 - p3 / 2) * u * u + (p3 / 2 - p0 / 2 + (p1 - p2) * 3 / 2) * u * u * u; }
  return t[n - 1][1]; }; };

export const sdPoly = (q, P) => {
  let d = Infinity, s = 1;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const e = [P[j][0] - P[i][0], P[j][1] - P[i][1]], w = [q[0] - P[i][0], q[1] - P[i][1]], t = Math.max(0, Math.min(1, (w[0] * e[0] + w[1] * e[1]) / (e[0] * e[0] + e[1] * e[1])));
    d = Math.min(d, Math.hypot(w[0] - e[0] * t, w[1] - e[1] * t));
    const c = [q[1] >= P[i][1], q[1] < P[j][1], e[0] * w[1] > e[1] * w[0]]; if (c.every(Boolean) || c.every(x => !x)) s = -s;
  }
  return s * d;
};
const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - t * 2); };

export function wheelsOf(D) {
  const d = V(D.dims), T = D.tyres, r = t => (V(t.rimM) + V(t.widthM) * V(t.aspect) * 2) / 2;
  const f = { radius: r(T.front), width: V(T.front.widthM), rim: V(T.front.rimM) / 2, half: V(d.trackFront) / 2, z: V(d.wheelbase) / 2 };
  const b = { radius: r(T.rear), width: V(T.rear.widthM), rim: V(T.rear.rimM) / 2, half: V(d.trackRear) / 2, z: -V(d.wheelbase) / 2 };
  return { FL: { ...f, side: 1, steers: true }, FR: { ...f, side: -1, steers: true }, RL: { ...b, side: 1 }, RR: { ...b, side: -1 } };
}

export function rigSpecOf(D) {
  const W = wheelsOf(D), d = D.dims, R = D.rig, A = D.rigAngles, Y = D.dynamics, N = D.rigNames, sw = V(R.steeringWheel);
  return {
    id: D.id, name: D.name,
    about: `${D.name}: the rig the shot and the gate read. Generated from props/${D.id}.json by rigSpecOf (props/${D.id}.js); do not edit by hand (the gate's carcheck compares it with the design).`,
    realSize: { axis: 'z', length: V(d.length) },
    dims: Object.fromEntries(Object.entries(d).map(([k, v]) => [k, { m: V(v), src: v.src }])),
    sockets: V(R.sockets), socketParts: N.socketParts, socketEuler: V(A.socketEuler), gripPoints: N.gripPoints, collision: [], solids: V(R.solids), seatedReach: N.seatedReach,
    vehicle: {
      wheels: Object.fromEntries(Object.entries(W).map(([k, w]) => [k, { at: [w.side * w.half, w.radius, w.z], radius: w.radius, ...(w.steers ? { steers: true } : {}) }])),
      steeringWheel: { at: sw.at, tilt: V(A.steeringTilt), steeringRatio: V(Y.steeringRatio), rimRadius: sw.rimRadius },
      rollPerG: V(Y.rollPerG), pitchPerG: V(Y.pitchPerG), fx: V(D.fx),
    },
    allowedArchetypes: N.allowedArchetypes,
  };
}

export function sectionMaker(D) {
  const P = D.profiles, top = table(V(P.sideTop)), bot = table(V(P.sideBottom)), half = table(V(P.planHalfWidth)), fr = table(V(P.frontHalfWidth));
  const W = Object.values(wheelsOf(D)).filter(w => w.side > 0), clear = V(D.arches.clearanceM), inner = V(D.arches.innerM);
  const recesses = D.features.regions.filter(r => r.recessM && r.plane === 'side');
  const levels = V(D.mesh.levels);
  return z => {
    const yb = bot(z), yt = Math.max(top(z), yb), w = half(z);
    const archY = [], hAt = (y, below) => {
      let h = Math.min(w, fr(y));
      for (const a of W) { const R = a.radius + clear, dz = z - a.z; if (Math.abs(dz) < R) { const ya = a.radius + Math.sqrt(R * R - dz * dz); if (y < ya || (below && y <= ya)) h = Math.min(h, a.half - a.width / 2 - inner); } }
      for (const r of recesses) h -= V(r.recessM) * smoothstep(0, V(r.blendM), -sdPoly([z, y], r.value));
      return Math.max(h, 0);
    };
    for (const a of W) { const R = a.radius + clear, dz = z - a.z; if (Math.abs(dz) < R) { const ya = a.radius + Math.sqrt(R * R - dz * dz); if (ya > yb && ya < yt) archY.push(ya); } }
    const ys = Array.from({ length: levels + 1 }, (_, k) => yb + (yt - yb) * k / levels);
    const side = [];
    for (const y of [...ys, ...archY].sort((a, b) => a - b)) { if (archY.includes(y)) side.push([hAt(y, true), y]); side.push([hAt(y, false), y]); }
    return { yb, yt, pts: [[0, yb], ...side, [0, yt]] };
  };
}

const arcResample = (pts, n, hold) => {
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const tot = L[L.length - 1] || 1, out = [];
  for (let k = 0; k < n; k++) {
    const u = k / n, s = ((1 - hold) * u + hold * (1 - Math.cos(Math.PI * u)) / 2) * tot;
    let i = 1; while (i < L.length - 1 && L[i] < s) i++;
    const f = (s - L[i - 1]) / ((L[i] - L[i - 1]) || 1); out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]);
  }
  return out;
};

export function ringOf(sec, counts, M) {
  const p = sec.pts, last = p.length - 1;
  const half = [...arcResample(p.slice(0, 2), counts.bottom, M.hold), ...arcResample(p.slice(1, last), counts.side, M.hold), ...arcResample(p.slice(last - 1), counts.top, M.hold), p[last]];
  let ring = [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
  const n = ring.length, step = f => { ring = ring.map((q, i) => { const a = ring[(i - 1 + n) % n], b = ring[(i + 1) % n]; return [q[0] + f * ((a[0] + b[0]) / 2 - q[0]), q[1] + f * ((a[1] + b[1]) / 2 - q[1])]; }); };
  for (let k = 0; k < M.round; k++) { step(M.lambda); step(-M.lambda * M.inflate); }
  return ring;
}

const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), o = new THREE.Vector3();
const faceFlipped = (geo, t) => {
  const I = geo.index.array, P = geo.attributes.position.array, n = geo.attributes.normal.array, [a, b, c] = [I[t], I[t + 1], I[t + 2]];
  o.fromArray(P, a * 3); e1.fromArray(P, b * 3).sub(o); e2.fromArray(P, c * 3).sub(o); e1.cross(e2).normalize();
  let d = 0; for (const v of [a, b, c]) d += e1.x * n[v * 3] + e1.y * n[v * 3 + 1] + e1.z * n[v * 3 + 2];
  return d < 0;
};
export function orientNormals(geo, passes = Infinity) {
  const I = geo.index.array, n = geo.attributes.normal.array;
  for (let bad = true, k = 0; bad && k < passes; k++) {
    bad = false;
    for (let t = 0; t < I.length; t += 3) if (faceFlipped(geo, t)) { bad = true; for (const v of [I[t], I[t + 1], I[t + 2]]) o.fromArray(n, v * 3).add(e1).normalize().toArray(n, v * 3); }
  }
  return geo;
}

export function loft(D, div = 1, crease = true) {
  const M = D.mesh, make = sectionMaker(D), zs = V(D.profiles.sideTop).map(p => p[0]), zMax = Math.max(...zs), zMin = Math.min(...zs);
  const R = Math.round(V(M.rings) / div), c = V(M.ringCluster);
  const counts = { bottom: Math.max(2, Math.round(V(M.bottomPts) / div)), side: Math.round(V(M.sidePts) / div), top: Math.round(V(M.topPts) / div) };
  const opt = { hold: V(M.holdEdge), round: V(M.round), lambda: V(M.roundStep), inflate: V(M.inflate) };
  const ringZ = Array.from({ length: R }, (_, i) => { const u = i / (R - 1); return zMax - ((1 - c) * u + c * (1 - Math.cos(Math.PI * u)) / 2) * (zMax - zMin); });
  const rings = ringZ.map(z => ringOf(make(z), counts, opt)), N = rings[0].length;
  const along = f => { const prev = rings.map(r => r.map(q => [...q])); for (let i = 1; i < R - 1; i++) for (let j = 0; j < N; j++) for (const k of [1]) rings[i][j][k] = prev[i][j][k] + f * ((prev[i - 1][j][k] + prev[i + 1][j][k]) / 2 - prev[i][j][k]); };
  for (let k = 0; k < V(M.roundAlong); k++) { along(opt.lambda); along(-opt.lambda * opt.inflate); }
  const pos = [], idx = [];
  rings.forEach((ring, i) => ring.forEach(([x, y]) => pos.push(x, y, ringZ[i])));
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < N; j++) { const a = i * N + j, b = i * N + (j + 1) % N, c2 = a + N, d = b + N; idx.push(a, c2, b, b, c2, d); }
  for (const [i, flip] of [[0, false], [R - 1, true]]) {
    const base = pos.length / 3, ring = rings[i], cx = 0, cy = ring.reduce((s, q) => s + q[1], 0) / N;
    pos.push(cx, cy, ringZ[i]); ring.forEach(([x, y]) => pos.push(x, y, ringZ[i]));
    for (let j = 0; j < N; j++) { const a = base + 1 + j, b = base + 1 + (j + 1) % N; idx.push(...(flip ? [base, b, a] : [base, a, b])); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const passes = V(M.normalSmooth);
  if (passes > 0) {
    const sm = geo.clone(), sp = sm.attributes.position, nb = Array.from({ length: R * N }, (_, v) => { const i = Math.floor(v / N), j = v % N, out = [i * N + (j + 1) % N, i * N + (j - 1 + N) % N]; if (i > 0) out.push(v - N); if (i < R - 1) out.push(v + N); return out; });
    const relax = f => { const a = sp.array.slice(); for (let v = 0; v < R * N; v++) for (let k = 0; k < 3; k++) { let m = 0; for (const u of nb[v]) m += a[u * 3 + k]; sp.array[v * 3 + k] = a[v * 3 + k] + f * (m / nb[v].length - a[v * 3 + k]); } };
    for (let k = 0; k < passes; k++) { relax(opt.lambda); relax(-opt.lambda * opt.inflate); }
    sm.computeVertexNormals();
    const gn = geo.attributes.normal.array, sn = sm.attributes.normal.array, keep = V(M.normalKeepCos);
    const raw = gn.slice();
    for (let v = 0; v < R * N; v++) { const d = gn[v * 3] * sn[v * 3] + gn[v * 3 + 1] * sn[v * 3 + 1] + gn[v * 3 + 2] * sn[v * 3 + 2]; if (d >= keep) for (let k = 0; k < 3; k++) gn[v * 3 + k] = sn[v * 3 + k]; }
    for (let t = 0; t < idx.length; t += 3) if (faceFlipped(geo, t)) for (const v of [idx[t], idx[t + 1], idx[t + 2]]) for (let k = 0; k < 3; k++) gn[v * 3 + k] = raw[v * 3 + k];
    orientNormals(geo);
  }
  if (crease) orientNormals(applyCreases(geo, creasesOf(D), { geoBevel: V(D.detail.geoBevelM) / div, foldPasses: V(D.detail.foldPasses), foldKeep: V(D.detail.foldKeep) }), V(D.detail.orientPasses));
  return { geo, rings, ringZ, N, counts };
}

export function shellOf(D) {
  const { geo, ringZ, N } = loft(D, V(D.mesh.shellDiv), false), p = geo.attributes.position, inset = V(D.mesh.shellInsetM), z0 = Math.fround(Math.min(...ringZ)), z1 = Math.fround(Math.max(...ringZ));
  const cy = new Map(ringZ.map((z, i) => { let m = 0; for (let j = 0; j < N; j++) m += p.getY(i * N + j); return [p.getZ(i * N), m / N]; }));
  const raw = geo.clone(); raw.computeVertexNormals();
  const key = i => `${p.getX(i)},${p.getY(i)},${p.getZ(i)}`, keys = Array.from({ length: p.count }, (_, i) => key(i)), nSum = new Map();
  keys.forEach((k, i) => { const s = nSum.get(k) || nSum.set(k, new THREE.Vector3()).get(k); s.add(new THREE.Vector3().fromBufferAttribute(raw.attributes.normal, i)); });
  const P0 = Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i));
  const along = i => P0[i].clone().addScaledVector(nSum.get(keys[i]).clone().normalize(), -inset);
  const radial = i => { const { x, y, z } = P0[i], c = cy.get(z), r = Math.hypot(x, y - c), k = r > inset ? 1 - inset / r : 0; return new THREE.Vector3(x * k, c + (y - c) * k, z === z0 ? z + inset : z === z1 ? z - inset : z); };
  const useRadial = new Set(), I = geo.index.array, at = i => (useRadial.has(keys[i]) ? radial(i) : along(i)), face = (q, t) => q(I[t + 1]).sub(q(I[t])).cross(q(I[t + 2]).sub(q(I[t])));
  for (let grew = true; grew;) {
    grew = false;
    for (let t = 0; t < I.length; t += 3) if (face(at, t).dot(face(i => P0[i].clone(), t)) <= 0) for (const k of [0, 1, 2]) if (!useRadial.has(keys[I[t + k]])) { useRadial.add(keys[I[t + k]]); grew = true; }
  }
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...at(i).toArray());
  geo.computeVertexNormals();
  return orientNormals(geo);
}

export function doorPatch(D, L) {
  const door = D.features.door.value, zs = door.map(p => p[0]), z0 = Math.min(...zs), z1 = Math.max(...zs), span = V(D.mesh.doorRingsSpan);
  const H = L.counts.bottom + L.counts.side + L.counts.top + 1, ringsIn = L.ringZ.map((z, i) => i).filter(i => L.ringZ[i] >= z0 && L.ringZ[i] <= z1);
  const i0 = Math.max(0, ringsIn[0] - span), i1 = Math.min(L.ringZ.length - 1, ringsIn[ringsIn.length - 1] + span), j0 = L.counts.bottom, j1 = H - 1;
  const pos = [], nor = [], idx = [], w = j1 - j0 + 1, hinge = [V(D.doors.hingeY), V(D.doors.hingeZ)], P = L.geo.attributes.position, Nn = L.geo.attributes.normal;
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const v = i * L.N + j; pos.push(P.getX(v), P.getY(v) - hinge[0], P.getZ(v) - hinge[1]); nor.push(Nn.getX(v), Nn.getY(v), Nn.getZ(v)); }
  for (let i = 0; i < i1 - i0; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j, b = a + 1, c = a + w, d = c + 1; idx.push(a, c, b, b, c, d); }
  const right = new THREE.BufferGeometry(); right.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); right.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); right.setIndex(idx);
  return { geo: right, hinge };
}

export function tyreGeo(w, D) {
  const W = w.width, R = w.radius, sh = V(D.wheels.shoulderM), bead = V(D.wheels.beadInM), Ri = w.rim + bead;
  const g = new THREE.LatheGeometry([[Ri, -W / 2], [R - sh, -W / 2], [R, -W / 2 + sh], [R, W / 2 - sh], [R - sh, W / 2], [Ri, W / 2], [Ri, -W / 2]].map(([r, y]) => new THREE.Vector2(r, y)), V(D.wheels.radial));
  g.rotateZ(Math.PI / 2);
  return g;
}

export function rimGeo(w, D) {
  const Wh = D.wheels, Rr = w.rim - V(Wh.rimLipM), n = V(Wh.spokes), ha = V(Wh.spokeHalfAngle), hub = V(Wh.hubR), depth = V(Wh.faceDepth), seg = V(Wh.radial);
  const face = new THREE.Shape(); face.absarc(0, 0, Rr, 0, Math.PI * 2, false);
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * Math.PI * 2 + ha, a1 = ((k + 1) / n) * Math.PI * 2 - ha, hole = new THREE.Path();
    hole.absarc(0, 0, Rr - V(Wh.rimLipM), a0, a1, false); hole.absarc(0, 0, hub + V(Wh.rimLipM), a1, a0, true); face.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(face, { depth, bevelEnabled: false, curveSegments: seg / n });
  g.rotateY(Math.PI / 2);
  const barrel = new THREE.CylinderGeometry(Rr, Rr, w.width - V(Wh.dish), seg, 1, true); barrel.rotateZ(Math.PI / 2);
  const disc = chamferDisc(Rr * V(Wh.discRatio), V(Wh.discThickM), V(Wh.discChamferM), seg);
  const back = new THREE.CircleGeometry(Rr, seg); back.rotateY(Math.PI / 2);
  return { face: g, barrel, disc, back };
}

function emptyFeatures(F) { return { ...F, regions: [], strokes: [] }; }
const isOn = (D, when) => !when || Object.entries(when).every(([k, v]) => V(D.body?.[k]) === v);
export const activeFeatures = D => ({ ...D.features, regions: D.features.regions.filter(r => isOn(D, r.when)), strokes: D.features.strokes.filter(s => isOn(D, s.when)) });

export function buildAventador(K, { toon, inked, rig }, D, pack) {
  const car = toon.car, P = D.paint, M = { ...values(D.material), minPx: V(D.features.lod.minPx), gapPx: V(D.features.lod.gapPx), colors: Object.fromEntries(Object.entries(P).map(([k, v]) => [k, V(v)])) };
  const sizes = { regions: V(D.features.lod.maxRegions), pts: V(D.features.lod.maxPts), strokes: V(D.features.lod.maxStrokes) };
  const F = pack(activeFeatures(D), sizes), F0 = pack(emptyFeatures(D.features), sizes), parts = rig.userData.parts, ink = M.ink, made = [];
  const open = V(D.doors.openRad) > 0 ? 1 : 0;
  const add = (to, mesh, name) => { to.add(mesh); made.push(mesh); if (name) (mesh.userData.mesh || mesh).name = name; return mesh; };
  const mesh = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m; };

  const L = loft(D), skin = mesh(L.geo, car.surface({ role: 'skin', color: V(P.base), P: F, M, doorMode: 1 }));
  skin.name = 'aventador body';
  add(parts.body, skin);
  add(parts.body, new THREE.Mesh(L.geo, car.hull({ thin: ink.bodyThin, thick: ink.bodyThick, P: F, M, doorMode: open })));
  const shell = shellOf(D);
  add(parts.body, mesh(shell, car.surface({ role: 'gutter', color: V(P.gutter), P: F, M, doorMode: open })));
  add(parts.body, new THREE.Mesh(shell, car.surface({ role: 'tub', color: V(P.interior), P: F0, M, side: THREE.BackSide })));
  add(parts.body, new THREE.Mesh(shell, car.surface({ role: 'glass', color: V(P.glass), P: F, M, doorMode: 1, glass: true })));

  const dp = doorPatch(D, L);
  for (const side of [1, -1]) {
    const g = dp.geo.clone();
    if (side < 0) { g.scale(-1, 1, 1); g.index.array.reverse(); g.index.needsUpdate = true; }
    const pivot = new THREE.Group(); pivot.position.set(0, dp.hinge[0], dp.hinge[1]); pivot.rotation.x = V(D.doors.openRad); pivot.name = `door ${side > 0 ? 'left' : 'right'}`;
    const mats = [car.surface({ role: 'door', color: V(P.base), P: F, M, doorMode: 2 }), car.surface({ role: 'glass', color: V(P.glass), P: F, M, doorMode: 2, glass: true }), car.hull({ thin: ink.bodyThin, thick: ink.bodyThick, P: F, M, doorMode: 2 })];
    for (const m of mats) {
      const prev = m.onBeforeCompile, key = m.customProgramCacheKey;
      m.onBeforeCompile = s => { prev(s); s.uniforms.carPivot = { value: pivot.position }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 carPivot;').replace('vCarPos = position;', 'vCarPos = position + carPivot;'); };
      m.customProgramCacheKey = () => `${key()}-pivot`;
    }
    const [dm, dg, dh] = [mesh(g, mats[0]), new THREE.Mesh(g, mats[1]), new THREE.Mesh(g, mats[2])];
    pivot.add(dm, dg, dh); made.push(dm, dg);
    parts.body.add(pivot);
  }

  const paint0 = car.surface({ role: 'skin', color: V(P.base), P: F0, M }), trim = toon(new THREE.Color(V(P.trim)));
  const Lv = D.louvres, topZ = table(V(D.profiles.sideTop)), nL = V(Lv.count);
  const slat = new THREE.BoxGeometry(V(Lv.halfWidthM) * 2, V(Lv.thickM), V(Lv.chordM)), rise = (V(Lv.chordM) * Math.sin(V(Lv.tiltRad)) + V(Lv.thickM) * Math.cos(V(Lv.tiltRad))) / 2;
  for (let k = 0; k < (isOn(D, { engineCover: 'louvres' }) ? nL : 0); k++) {
    const z = V(Lv.zFrom) + (V(Lv.zTo) - V(Lv.zFrom)) * k / (nL - 1), s = add(parts.body, inked(slat, paint0, ink.partThin, ink.partThick), 'louvre');
    s.position.set(0, topZ(z) + V(Lv.liftM) + rise, z); s.rotation.x = V(Lv.tiltRad);
  }
  const Mi = D.mirrors, SG = V(D.segments), pod = new RoundedBoxGeometry(...V(Mi.half).map(h => h * 2), SG.roundBox, Math.min(...V(Mi.half)) / 2);
  for (const s of [1, -1]) {
    const at = V(Mi.at), root = V(Mi.stalk);
    add(parts.body, inked(pod, paint0, ink.partThin, ink.partThick), 'mirror').position.set(s * at[0], at[1], at[2]);
    const a = new THREE.Vector3(s * root[0], root[1], root[2]), b = new THREE.Vector3(s * (at[0] - V(Mi.half)[0]), at[1], at[2]), len = a.distanceTo(b);
    const st = add(parts.body, mesh(new THREE.CylinderGeometry(V(Mi.stalkR), V(Mi.stalkR), len, SG.stalk, 1, true), toon(new THREE.Color(V(P.mirrorArm)))), 'mirror stalk');
    st.position.copy(a).lerp(b, 0.5); st.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  }
  const mats = { paint: paint0, metal: car.metal({ color: V(P.rim), M }) }, matOf = k => (mats[k] ||= toon(new THREE.Color(V(P[k])))), probe = surfaceProbe(skin, V(D.detail.probeFarM));
  buildParts(D, D.detail.parts, { probe, materialOf: matOf, inkedOf: (g, m) => inked(g, m, ink.partThin, ink.partThick), add: (p, holder, id, m) => { parts[p].add(holder); made.push(m.userData?.mesh || m); (m.userData?.mesh || m).name = id; } });

  const W = wheelsOf(D), Wh = D.wheels, tyreM = toon(new THREE.Color(V(P.tyre))), wellM = toon(new THREE.Color(V(P.wheelWell)), { side: THREE.DoubleSide }), discM = toon(new THREE.Color(V(P.disc))), cache = {};
  for (const [name, w] of Object.entries(W)) {
    const key = `${w.radius}_${w.width}`; cache[key] ||= { tyre: bulgeTyre(w, D), rim: { ...rimGeo(w, D), face: ySpokeRim(w, D) }, caliper: caliperGeo(w, D), metal: car.metal({ color: V(P.rim), M, rimR: w.rim - V(Wh.rimLipM) }) };
    const g = new THREE.Group(), c = cache[key], faceX = w.side * (w.width / 2 - V(Wh.dish) - V(Wh.faceDepth));
    g.add(inked(c.tyre, tyreM, ink.partThin, ink.partThick));
    const face = inked(c.rim.face, c.metal, ink.partThin, ink.partThick); face.position.x = faceX; if (w.side < 0) face.position.x += V(Wh.faceDepth); face.scale.x = w.side; g.add(face);
    g.add(new THREE.Mesh(c.rim.barrel, wellM));
    const disc = g.add(new THREE.Mesh(c.rim.disc, discM)).children.at(-1); disc.position.x = faceX - w.side * (V(Wh.discGapM) + V(Wh.discThickM) / 2);
    const back = g.add(new THREE.Mesh(c.rim.back, wellM)).children.at(-1); back.position.x = -w.side * (w.width - V(Wh.dish)) / 2;
    parts[`wheel${name}`].add(g);
    const cal = inked(c.caliper, matOf(V(D.wheels.caliper).material), ink.partThin, ink.partThick); cal.position.x = faceX - w.side * V(D.wheels.caliper).insetM; cal.scale.x = w.side; cal.name = 'caliper';
    parts[`wheel${name}`].parent.add(cal); made.push(cal.userData.mesh);
    g.traverse(o => { if (o.isMesh && !o.material.userData?.ink) made.push(o); });
  }
  if (parts.steeringWheel) {
    const S = V(D.rig.steeringWheel), sw = new THREE.Group(), trimC = toon(new THREE.Color(V(P.trim)));
    sw.add(inked(new THREE.TorusGeometry(S.rimRadius, S.rimTube, SG.wheelTube, SG.wheelRing), trimC, ink.partThin, ink.partThick));
    const hub = new THREE.LatheGeometry(S.hub.map(([r, y]) => new THREE.Vector2(r, y)), SG.hub); hub.rotateX(Math.PI / 2); sw.add(new THREE.Mesh(hub, trimC));
    parts.steeringWheel.add(sw);
  }
  const d = V(D.dims), C = M.contact;
  rig.add(car.contact({ M, size: [V(d.width) + C.padM, V(d.length) + C.padM] }));

  rig.name = D.name;
  rig.userData.measure = skin;
  rig.userData.design = D;
  let tris = 0; const seen = new Set();
  rig.traverse(o => { if (o.isMesh && !o.material.userData?.ink && !seen.has(o.geometry)) { seen.add(o.geometry); tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
  rig.userData.tris = tris;
  return rig;
}

export function build(K, deps) {
  const D = deps.design || baseDesign();
  return buildAventador(K, deps, D, deps.toon.car.pack);
}
