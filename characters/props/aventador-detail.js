import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const isObj = o => o !== null && typeof o === 'object' && !Array.isArray(o);
const V = o => (isObj(o) && 'value' in o ? o.value : o);
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - t * 2); };

export const PLANES = {
  side: { uv: p => [p.z, p.y], facing: n => Math.abs(n.x) },
  top: { uv: p => [p.z, Math.abs(p.x)], facing: n => n.y },
  front: { uv: p => [Math.abs(p.x), p.y], facing: n => n.z },
  rear: { uv: p => [Math.abs(p.x), p.y], facing: n => -n.z },
};

export function pathDist(q, P) {
  let best = { d: Infinity, s: 0, at: 0 }, run = 0;
  const len = P.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - P[i][0], p[1] - P[i][1]), 0) || 1;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], e = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...e) || 1, w = [q[0] - a[0], q[1] - a[1]];
    const t = Math.max(0, Math.min(1, (w[0] * e[0] + w[1] * e[1]) / (L * L))), c = [a[0] + e[0] * t - q[0], a[1] + e[1] * t - q[1]], d = Math.hypot(...c);
    if (d < best.d) best = { d, s: Math.sign(e[0] * w[1] - e[1] * w[0]) || 1, at: (run + t * L) / len };
    run += L;
  }
  return { d: best.d * best.s, along: best.at, len };
}

export function sdPoly(q, P) {
  let d = Infinity, s = 1;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const e = [P[j][0] - P[i][0], P[j][1] - P[i][1]], w = [q[0] - P[i][0], q[1] - P[i][1]], t = Math.max(0, Math.min(1, (w[0] * e[0] + w[1] * e[1]) / (e[0] * e[0] + e[1] * e[1])));
    d = Math.min(d, Math.hypot(w[0] - e[0] * t, w[1] - e[1] * t));
    const c = [q[1] >= P[i][1], q[1] < P[j][1], e[0] * w[1] > e[1] * w[0]]; if (c.every(Boolean) || c.every(x => !x)) s = -s;
  }
  return s * d;
}

export const PROFILES = {
  ridge: (s, v) => { const r = Math.hypot(s, v.bevel) - v.bevel; return v.depth * Math.max(0, 1 - r / v.fall); },
  groove: (s, v) => -PROFILES.ridge(s, v),
  step: (s, v) => -v.depth * sm(-v.bevel, v.bevel, -s) * (1 - sm(v.bevel, v.fall, -s)),
  pocket: (s, v) => -v.depth * sm(-v.bevel, v.bevel, -s),
};

export function creaseOffset(c, p, n) {
  const v = V(c), P = PLANES[c.plane], w = sm(v.minFacing, v.minFacing + v.facingBlend, P.facing(n));
  if (w <= 0) return 0;
  const q = P.uv(p);
  if (c.kind === 'pocket') { const s = sdPoly(q, v.poly); return Math.abs(s) > v.bevel * 2 && s > 0 ? 0 : w * PROFILES.pocket(s, v); }
  const r = pathDist(q, v.path);
  if (Math.abs(r.d) > v.fall + v.bevel) return 0;
  const taper = sm(0, v.taper, r.along * r.len) * sm(0, v.taper, (1 - r.along) * r.len);
  return w * taper * PROFILES[c.kind](r.d, v);
}

const faceNormals = (pos, I) => { const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), out = new Float32Array(I.length); for (let t = 0; t < I.length; t += 3) { a.fromBufferAttribute(pos, I[t]); b.fromBufferAttribute(pos, I[t + 1]).sub(a); c.fromBufferAttribute(pos, I[t + 2]).sub(a); b.cross(c).toArray(out, t); } return out; };

export function applyCreases(geo, creases, { geoBevel, foldPasses, foldKeep }) {
  if (!creases?.length) return geo;
  const soft = creases.map(c => ({ ...c, value: { ...V(c), bevel: Math.max(V(c).bevel, geoBevel) } }));
  const pos = geo.attributes.position, nor = geo.attributes.normal, I = geo.index.array, p = new THREE.Vector3(), n = new THREE.Vector3();
  const off = new Float32Array(pos.count), dir = new Float32Array(pos.count * 3), root = new Int32Array(pos.count), first = new Map(), before = geo.clone(); before.computeVertexNormals();
  const base = pos.array.slice(), f0 = faceNormals(pos, I);
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i)},${pos.getY(i)},${pos.getZ(i)}`, j = first.get(key);
    if (j !== undefined) { root[i] = j; continue; }
    first.set(key, i); root[i] = i; p.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i);
    if (!Number.isFinite(n.x) || n.lengthSq() < 0.5) continue;
    let o = 0; for (const c of soft) o += creaseOffset(c, p, n);
    off[i] = Number.isFinite(o) ? o : 0; n.toArray(dir, i * 3);
  }
  const place = () => { for (let i = 0; i < pos.count; i++) { const r = root[i], o = off[r]; pos.setXYZ(i, base[i * 3] + dir[r * 3] * o, base[i * 3 + 1] + dir[r * 3 + 1] * o, base[i * 3 + 2] + dir[r * 3 + 2] * o); } };
  for (let k = 0; k <= foldPasses; k++) {
    place(); const f1 = faceNormals(pos, I), hit = new Set();
    for (let t = 0; t < I.length; t += 3) if (f0[t] * f1[t] + f0[t + 1] * f1[t + 1] + f0[t + 2] * f1[t + 2] <= 0 && f1[t] * f1[t] + f1[t + 1] * f1[t + 1] + f1[t + 2] * f1[t + 2] > 0) for (const v of [I[t], I[t + 1], I[t + 2]]) hit.add(root[v]);
    if (!hit.size) break;
    for (const r of hit) off[r] = k === foldPasses ? 0 : off[r] * foldKeep;
  }
  place();
  const after = geo.clone(); after.computeVertexNormals();
  const nb = before.attributes.normal, na = after.attributes.normal;
  for (let i = 0; i < pos.count; i++) { n.fromBufferAttribute(nor, i); n.x += na.getX(i) - nb.getX(i); n.y += na.getY(i) - nb.getY(i); n.z += na.getZ(i) - nb.getZ(i); if (n.lengthSq() > 1e-8) { n.normalize(); nor.setXYZ(i, n.x, n.y, n.z); } }
  pos.needsUpdate = true; nor.needsUpdate = true;
  geo.userData.creaseOffset = off;
  return geo;
}

const vec = a => new THREE.Vector3(...a);
export function roundPoly(pts, r, segs, share) {
  if (!r || !segs) return pts;
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), d = Math.min(r, la * share, lb * share);
    const A = [p[0] + (a[0] - p[0]) * d / la, p[1] + (a[1] - p[1]) * d / la], B = [p[0] + (b[0] - p[0]) * d / lb, p[1] + (b[1] - p[1]) * d / lb];
    for (let k = 0; k <= segs; k++) { const t = k / segs, u = 1 - t; out.push([u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]); }
  }
  return out;
}
const corner = (v, pts) => roundPoly(pts, v.corner?.r, v.corner?.segs, v.corner?.share);
const shapeOf = (pts, holes = []) => { const s = new THREE.Shape(pts.map(q => new THREE.Vector2(...q))); for (const h of holes) s.holes.push(new THREE.Path(h.map(q => new THREE.Vector2(...q)))); return s; };

export const BUILDERS = {
  extrude: v => {
    const { size, thick, segs } = v.bevel, g = new THREE.ExtrudeGeometry(shapeOf(corner(v, v.shape), (v.holes || []).map(h => corner(v, h))), { depth: v.depth, bevelEnabled: size > 0, bevelSize: size, bevelThickness: thick, bevelSegments: segs, curveSegments: v.curve ?? 4 });
    g.translate(0, 0, -v.depth / 2); return g;
  },
  box: v => new RoundedBoxGeometry(...v.half.map(h => h * 2), v.segs, v.round),
  lathe: v => new THREE.LatheGeometry(v.profile.map(q => new THREE.Vector2(...q)), v.segs),
  sweep: v => {
    const curve = new THREE.CatmullRomCurve3(v.path.map(vec), false, 'centripetal'), pts = curve.getSpacedPoints(v.steps), up = vec(v.up), prof = v.profile, P = prof.length, pos = [], idx = [];
    const t = new THREE.Vector3(), u = new THREE.Vector3(), l = new THREE.Vector3();
    pts.forEach((c, i) => { curve.getTangentAt(i / v.steps, t); u.copy(up).addScaledVector(t, -up.dot(t)).normalize(); l.copy(t).cross(u); for (const [a, b] of prof) pos.push(c.x + l.x * a + u.x * b, c.y + l.y * a + u.y * b, c.z + l.z * a + u.z * b); });
    for (let i = 0; i < v.steps; i++) for (let j = 0; j < P; j++) { const a = i * P + j, b = i * P + (j + 1) % P; idx.push(a, b, a + P, b, b + P, a + P); }
    const tri = THREE.ShapeUtils.triangulateShape(prof.map(q => new THREE.Vector2(...q)), []);
    for (const [end, flip] of [[0, true], [v.steps * P, false]]) for (const [a, b, c] of tri) idx.push(...(flip ? [end + a, end + c, end + b] : [end + a, end + b, end + c]));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    return orientOut(g);
  },
  tube: v => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v.path.map(vec), !!v.closed, 'centripetal'), v.tubular, v.r, v.radial, !!v.closed),
};

function orientOut(g) {
  const p = g.attributes.position, I = g.index.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let vol = 0; for (let k = 0; k < I.length; k += 3) { a.fromBufferAttribute(p, I[k]); b.fromBufferAttribute(p, I[k + 1]); c.fromBufferAttribute(p, I[k + 2]); vol += a.dot(b.cross(c)); }
  if (vol < 0) { for (let k = 0; k < I.length; k += 3) [I[k + 1], I[k + 2]] = [I[k + 2], I[k + 1]]; g.index.needsUpdate = true; }
  g.computeVertexNormals();
  return g;
}

export function surfaceProbe(mesh, far) {
  const rc = new THREE.Raycaster(), hit = (o, d) => { rc.set(o, d); const h = rc.intersectObject(mesh, false)[0]; return h ? h.point : null; };
  return {
    side: (z, y) => hit(new THREE.Vector3(far, y, z), new THREE.Vector3(-1, 0, 0))?.x ?? 0,
    top: (z, x) => hit(new THREE.Vector3(x, far, z), new THREE.Vector3(0, -1, 0))?.y ?? 0,
    front: (x, y) => hit(new THREE.Vector3(x, y, far), new THREE.Vector3(0, 0, -1))?.z ?? 0,
    rear: (x, y) => hit(new THREE.Vector3(x, y, -far), new THREE.Vector3(0, 0, 1))?.z ?? 0,
  };
}

export function snapPoint(at, snap, probe) {
  const [x, y, z] = at;
  if (snap === 'side') return [probe.side(z, y) + x, y, z];
  if (snap === 'top') return [x, probe.top(z, x) + y, z];
  if (snap === 'front') return [x, y, probe.front(x, y) + z];
  if (snap === 'rear') return [x, y, probe.rear(x, y) + z];
  return at;
}

export function partPlacements(v, probe) {
  const rep = v.repeat || { count: 1, step: [0, 0, 0] }, out = [];
  for (let k = 0; k < rep.count; k++) {
    const at = snapPoint((v.at || [0, 0, 0]).map((a, i) => a + rep.step[i] * k), v.snap, probe), rot = (v.rot || [0, 0, 0]).map((r, i) => r + (rep.rotStep?.[i] || 0) * k);
    out.push({ at, rot });
  }
  return out;
}

export function partGeometry(part, probe, D) {
  const v0 = V(part), v = v0.fromStroke === undefined ? v0 : { ...v0, path: strokePath(D, v0) };
  if ((part.kind === 'tube' || part.kind === 'sweep') && v.snap) return BUILDERS[part.kind]({ ...v, path: v.path.map(q => snapPoint(q, v.snap, probe)) });
  return BUILDERS[part.kind](v);
}

export function buildParts(D, parts, { probe, materialOf, inkedOf, add }) {
  const out = [];
  for (const part of parts) {
    if (!isOnD(D, part.when)) continue;
    const v = V(part), geo = partGeometry(part, probe, D), mat = materialOf(v.material);
    const list = (part.kind === 'tube' || part.kind === 'sweep') && v.snap ? [{ at: [0, 0, 0], rot: [0, 0, 0] }] : partPlacements(v, probe);
    for (const pl of list) for (const s of v.mirror ? [1, -1] : [1]) {
      const m = v.ink === false ? new THREE.Mesh(geo, mat) : inkedOf(geo, mat), holder = new THREE.Group();
      m.castShadow = true; m.receiveShadow = true;
      m.position.set(...pl.at); m.rotation.set(...pl.rot, v.order || 'XYZ'); holder.scale.x = s; holder.add(m);
      add(v.parent || 'body', holder, part.id, m);
      out.push(m);
    }
  }
  return out;
}

export function ySpokeRim(w, D) {
  const Wh = D.wheels, Rr = w.rim - V(Wh.rimLipM), n = V(Wh.spokes), Y = V(Wh.ySpoke), lip = V(Wh.rimLipM);
  const opts = d => ({ depth: d, bevelEnabled: true, bevelSize: Y.bevel.size, bevelThickness: Y.bevel.thick, bevelSegments: Y.bevel.segs, curveSegments: Y.curve });
  const ring = new THREE.Shape(); ring.absarc(0, 0, Rr, 0, Math.PI * 2, false); const hole = new THREE.Path(); hole.absarc(0, 0, Rr - lip * Y.lipScale, 0, Math.PI * 2, true); ring.holes.push(hole);
  const hub = new THREE.Shape(); hub.absarc(0, 0, V(Wh.hubR), 0, Math.PI * 2, false);
  const parts = [new THREE.ExtrudeGeometry(ring, opts(Y.lipDepth)), new THREE.ExtrudeGeometry(hub, opts(Y.hubDepth))];
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * Math.PI * 2, pts = Y.pts.map(([r, a]) => new THREE.Vector2(Math.cos(a0 + a) * r * Rr, Math.sin(a0 + a) * r * Rr));
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(roundPoly(pts.map(q => [q.x, q.y]), Y.corner.r, Y.corner.segs, Y.corner.share).map(q => new THREE.Vector2(...q))), opts(Y.depth)); parts.push(g);
  }
  for (let k = 0; k < Y.nuts; k++) { const a = (k / Y.nuts) * Math.PI * 2 + Math.PI / Y.nuts, c = new THREE.CylinderGeometry(Y.nutR, Y.nutR, Y.nutH, 6); c.rotateX(Math.PI / 2); c.translate(Math.cos(a) * Y.nutRing, Math.sin(a) * Y.nutRing, Y.hubDepth + Y.nutH / 2); parts.push(c.toNonIndexed()); }
  const face = mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g)));
  face.rotateY(Math.PI / 2); face.computeVertexNormals();
  return face;
}

export function chamferDisc(r, thick, ch, seg) {
  const h = thick / 2, g = new THREE.LatheGeometry([[0, -h], [r - ch, -h], [r, -h + ch], [r, h - ch], [r - ch, h], [0, h]].map(q => new THREE.Vector2(...q)), seg);
  g.rotateZ(Math.PI / 2);
  return g;
}

export function caliperGeo(w, D) {
  const C = V(D.wheels.caliper), Rr = w.rim - V(D.wheels.rimLipM), s = new THREE.Shape();
  s.absarc(0, 0, Rr * C.outer, C.from, C.to, false); s.absarc(0, 0, Rr * C.inner, C.to, C.from, true);
  const g = new THREE.ExtrudeGeometry(s, { depth: C.thick, bevelEnabled: true, bevelSize: C.bevel.size, bevelThickness: C.bevel.thick, bevelSegments: C.bevel.segs, curveSegments: C.curve });
  g.translate(0, 0, -C.thick / 2); g.rotateY(Math.PI / 2);
  return g;
}

export function bulgeTyre(w, D) {
  const T = V(D.wheels.tyreProfile), W = w.width, R = w.radius, Ri = w.rim + V(D.wheels.beadInM);
  const g = new THREE.LatheGeometry(T.pts.map(([u, y]) => new THREE.Vector2(Ri + (R - Ri) * u, y * W / 2)), V(D.wheels.radial));
  g.rotateZ(Math.PI / 2);
  return g;
}

const isOnD = (D, when) => !when || Object.entries(when).every(([k, v]) => V(D.body?.[k]) === v);
export function creasesOf(D) {
  const X = D.detail, R = D.features.regions, out = [];
  for (const c of X.creases) if (isOnD(D, c.when)) {
    const v = V(c);
    if (v.fromRegion === undefined) { out.push(c); continue; }
    const r = R[v.fromRegion]; if (!isOnD(D, r.when)) continue;
    out.push({ ...c, plane: r.plane, value: { ...v, poly: r.value } });
  }
  return out;
}

export function strokePath(D, v) {
  const s = D.features.strokes[v.fromStroke].value;
  return s.map(([a, b]) => (v.snap === 'front' || v.snap === 'rear' ? [a, b, v.offset] : v.snap === 'side' ? [v.offset, b, a] : [b, v.offset, a]));
}
