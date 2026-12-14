import * as THREE from 'three';

import { treeField, treePaint, leafMaterial, makeOrangeTree } from '../../world/kit/trees/orange-tree.js';

export { treeField, treePaint };

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), seg = (t, a, b) => clamp((t - a) / (b - a)), ss = t => { t = clamp(t); return t * t * (3 - 2 * t); };

export function build(K, { toon, inked, spec, world = null, rng = null }) {
  const { smax, netsBudget, paintVerts } = K, S = spec.sculpt, C = spec.chop, L = spec.look;
  const tree = makeOrangeTree(K, { seed: S.seed, rng: rng || world.rng, height: spec.realSize.length }), T = tree.field, paint = tree.paint;
  const s = tree.scale, F = tree.scaled.f;
  const face = new THREE.Vector3(Math.cos(C.faceRad), 0, Math.sin(C.faceRad)), h = C.heightM, k = Math.tan(C.openRad / 2), kn = Math.sqrt(1 + k * k);
  const side = new THREE.Vector3(-face.z, 0, face.x), q = new THREE.Vector3();
  const march = (o, d) => { let r = 0; while (F(q.set(o.x + d.x * r, h, o.z + d.z * r)) < 0 && r < 1) r += 0.0005; return r; };
  const c = new THREE.Vector3(0, h, 0);
  for (const d of [face, side]) c.addScaledVector(d, (march(c, d) - march(c, d.clone().negate())) / 2);
  const R = march(c, face.clone().negate()), Rf = march(c, face);
  const notchSd = (p, depth) => { const u = (p.x - c.x) * face.x + (p.z - c.z) * face.z, a = Rf - depth; return Math.max(a - u, (Math.abs(p.y - h) - (u - a) * k) / kn); };
  const carved = depth => p => depth > 0 ? Math.max(F(p), -notchSd(p, depth)) : F(p);
  const ground = p => Math.max(F(p), -p.y);
  const mat = world ? leafMaterial(K, world) : toon(0xffffff, { vertexColors: true });
  const paintS = (geo, f) => { const P = geo.attributes.position; for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) / s, P.getY(i) / s, P.getZ(i) / s);
    paintVerts(geo, p => f({ x: p.x * s, y: p.y * s, z: p.z * s }) / s, paint, { inkAt: L.paint.inkAt, step: L.paint.step, light: L.paint.light });
    for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) * s, P.getY(i) * s, P.getZ(i) * s); geo.computeBoundingBox(); geo.computeBoundingSphere(); return geo; };
  const ext = S.halfWidthM, top = spec.realSize.length + S.marginM;
  const mesh = geo => { const g = inked(geo, mat, L.ink[0], L.ink[1]); g.userData.mesh.castShadow = g.userData.mesh.receiveShadow = true; return g; };
  const stumpF = p => smax(ground(p), p.y - (h - C.bandM), C.capBlendM);
  const topF = p => smax(F(p), h + C.bandM - p.y, C.capBlendM);
  const lowW = C.trunkHalfM;
  const stump = mesh(paintS(netsBudget(stumpF, [-lowW, -S.marginM, -lowW], [lowW, h, lowW], C.trunkTris, C.cellM), stumpF));
  const topGeo = paintS(netsBudget(topF, [-ext, h, -ext], [ext, top, ext], S.crownTris, S.cellM), topF);
  const crown = mesh(topGeo);
  const root = new THREE.Group(), hinge = new THREE.Group(), sway = new THREE.Group(), upper = new THREE.Group();
  root.name = spec.name; root.add(stump, hinge); hinge.add(sway); sway.add(upper); upper.add(crown);
  const hingeAt = c.clone().addScaledVector(face, -R);
  hinge.position.copy(hingeAt); upper.position.copy(hingeAt).negate();
  const fallAxis = new THREE.Vector3(0, 1, 0).cross(face.clone().negate()).normalize();
  const fruitGeo = new THREE.SphereGeometry(spec.fruit.radiusM, 14, 10), fruitMat = toon(spec.fruit.color, {}), fr = (rng || world.rng)(spec.fruit.seed), fruits = new THREE.InstancedMesh(fruitGeo, fruitMat, spec.fruit.count);
  { const P = topGeo.attributes.position, N = topGeo.attributes.normal, d = new THREE.Object3D(); let n = 0, guard = 0;
    while (n < spec.fruit.count && guard++ < 1e5) { const i = Math.floor(fr() * P.count), ny = N.getY(i);
      if (ny > spec.fruit.maxNormalY || P.getY(i) < spec.fruit.minY || T.canopy({ x: P.getX(i) / s, y: P.getY(i) / s, z: P.getZ(i) / s }) > T.wood({ x: P.getX(i) / s, y: P.getY(i) / s, z: P.getZ(i) / s })) continue;
      d.position.set(P.getX(i) + N.getX(i) * spec.fruit.outM, P.getY(i) + N.getY(i) * spec.fruit.outM, P.getZ(i) + N.getZ(i) * spec.fruit.outM); d.updateMatrix(); fruits.setMatrixAt(n++, d.matrix); }
    fruits.count = n; fruits.castShadow = true; fruits.userData.subject = true; }
  upper.add(fruits);
  const bands = new Map(), bandGroup = new THREE.Group(), lowGroup = new THREE.Group();
  upper.add(bandGroup); root.add(lowGroup);
  const step = C.depthStepM, bandW = C.trunkHalfM;
  function band(depth) {
    const key = Math.round(depth / step);
    if (!bands.has(key)) {
      const d = key * step, f = carved(d);
      const lo = p => smax(smax(f(p), p.y - h, C.capBlendM), h - C.bandM - p.y, C.capBlendM), hi = p => smax(smax(f(p), h - p.y, C.capBlendM), p.y - h - C.bandM, C.capBlendM);
      const gl = mesh(paintS(netsBudget(lo, [-bandW, h - C.bandM - C.cellM, -bandW], [bandW, h + C.cellM, bandW], C.trunkTris, C.cellM), lo));
      const gh = mesh(paintS(netsBudget(hi, [-bandW, h - C.cellM, -bandW], [bandW, h + C.bandM + C.cellM, bandW], C.trunkTris, C.cellM), hi));
      bands.set(key, { lo: gl, hi: gh, depth: d });
    }
    return bands.get(key);
  }
  let shown = null;
  const SL = spec.fall.slide, slideOut = face.clone().multiplyScalar(-SL.outM), ramp = (u, a) => ss(seg(u, a, 1));
  const crownPos = topGeo.attributes.position, crown0 = crownPos.array.slice(), normal0 = topGeo.attributes.normal.array.slice(), fruit0 = fruits.instanceMatrix.array.slice();
  const rel = new THREE.Matrix4(), relInv = new THREE.Matrix4(), rootInv = new THREE.Matrix4(), v = new THREE.Vector3(), mid = new THREE.Vector3(), SQ = spec.fall.squash;
  const centre0 = new THREE.Vector3(); for (let i = 0; i < crown0.length; i += 3) centre0.add(v.set(crown0[i], crown0[i + 1], crown0[i + 2])); centre0.multiplyScalar(3 / crown0.length);
  let crushed = false;
  const press = (x, y, z, k, floor, out) => {
    v.set(x, y, z).applyMatrix4(rel); const w = ss(seg(v.distanceTo(hinge.position), SQ.fromM, SQ.toM)), ky = 1 - (1 - k) * w, kx = 1 + (1 / Math.sqrt(k) - 1) * w;
    v.set(mid.x + (v.x - mid.x) * kx, Math.max(floor, floor + (v.y - floor) * ky), mid.z + (v.z - mid.z) * kx).applyMatrix4(relInv); out[0] = v.x; out[1] = v.y; out[2] = v.z;
    return v.x !== x || v.y !== y || v.z !== z;
  };
  function crush(slide) {
    rootInv.copy(root.matrixWorld).invert(); rel.multiplyMatrices(rootInv, upper.matrixWorld); relInv.copy(rel).invert(); mid.copy(centre0).applyMatrix4(rel);
    const k = 1 - (1 - SQ.k) * ss(slide), floor = spec.fall.crushFloorM, A = crownPos.array, r = spec.fruit.radiusM, o3 = [0, 0, 0];
    let any = false;
    for (let i = 0; i < A.length; i += 3) { if (press(crown0[i], crown0[i + 1], crown0[i + 2], k, floor, o3)) any = true; A[i] = o3[0]; A[i + 1] = o3[1]; A[i + 2] = o3[2]; }
    if (any || crushed) { crownPos.needsUpdate = true; topGeo.computeBoundingSphere(); if (any) topGeo.computeVertexNormals(); else { topGeo.attributes.normal.array.set(normal0); topGeo.attributes.normal.needsUpdate = true; } }
    const F = fruits.instanceMatrix.array;
    for (let i = 0; i < fruits.count; i++) { const o = i * 16; press(fruit0[o + 12], fruit0[o + 13], fruit0[o + 14], k, floor + r, o3); F[o + 12] = o3[0]; F[o + 13] = o3[1]; F[o + 14] = o3[2]; }
    fruits.instanceMatrix.needsUpdate = true;
    crushed = any;
  }
  function pose({ notch = 0, angle = 0, sway: sw = 0, slide = 0 }) {
    const b = band(Math.max(0, notch));
    if (shown !== b) { lowGroup.clear(); bandGroup.clear(); lowGroup.add(b.lo); bandGroup.add(b.hi); shown = b; }
    hinge.quaternion.setFromAxisAngle(fallAxis, angle);
    hinge.position.copy(hingeAt).addScaledVector(slideOut, ramp(slide, 0)); hinge.position.y -= SL.downM * ramp(slide, SL.downFrom);
    sway.quaternion.setFromAxisAngle(fallAxis, sw);
    root.updateMatrixWorld(true);
    crush(slide);
  }
  pose({});
  root.userData = {
    sockets: Object.fromEntries(Object.entries(spec.sockets || {}).map(([n, v]) => [n, new THREE.Vector3(...v)])),
    measure: root, pose, band, field: { full: F, canopy: tree.scaled.canopy, notch: carved, top: topF, stump: stumpF },
    parts: { stump, crown, hinge, sway, upper, fruits, bandLow: () => shown.lo, bandHigh: () => shown.hi },
    hinge: hingeAt, fallAxis, face, trunkRadius: R, trunkFront: Rf, trunkCentre: c, notchApex: depth => c.clone().addScaledVector(face, Rf - depth), scale: s, notchY: h,
    tris: (stump.userData.mesh.geometry.index.count + topGeo.index.count) / 3,
  };
  return root;
}
