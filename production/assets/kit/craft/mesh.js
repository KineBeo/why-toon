// craft: mesh helpers in three axes (moved from hall/lib.js, castle.js and outdoor/outdoor.js, 02/12, unchanged): a placed
// mesh, turned profiles, extrusions and boxes with UVs in metres, a crossed-card flame, a triangle count, and settle (origin
// to the bottom centre of a built group).
import * as THREE from 'three';
import { v3 } from './math.js';

// ---------------------------------------------------------------- mesh helpers (three axes)
export function mesh(geo, m, at = [0, 0, 0], { rot = [0, 0, 0], s = [1, 1, 1], name = '', shadow = true } = {}) {
  const x = new THREE.Mesh(geo, m); x.position.set(...at); x.rotation.set(...rot); x.scale.set(...(typeof s === 'number' ? [s, s, s] : s)); x.castShadow = x.receiveShadow = shadow; if (name) x.name = name; return x;
}
// a turned profile [[r, y], ..] (bottom outside up, over the rim and down inside), v along the profile's length
export function lathe(pts, seg = 32) { return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), seg); }
// a shape in x/y extruded `depth` along +z, UVs from its x/y box (a face reads its whole map once)
export function extrude(shape, depth, { bevel = 0.01, curve = 12 } = {}) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: curve });
  const b = new THREE.Box3().setFromBufferAttribute(geo.attributes.position), uv = geo.attributes.uv, p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x || 1), (p.getY(i) - b.min.y) / (b.max.y - b.min.y || 1));
  return geo;
}
// a box whose UVs are in metres over `tile` (its faces tile one painted map at one scale)
export function boxUV(w, h, d, tile = 1) {
  const geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv, n = geo.attributes.normal, p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); const [a, b] = ax > 0.5 ? [p.getZ(i), p.getY(i)] : ay > 0.5 ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)]; uv.setXY(i, a / tile, b / tile); }
  return geo;
}
// a flame (three crossed cards, so it reads from every side), base at its origin
export function flameGeo(w, h) {
  const geos = [0, 1, 2].map(k => { const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2, 0); g.rotateY(k * Math.PI / 3); return g; });
  const out = new THREE.BufferGeometry(), pos = [], uv = [], ind = []; let o = 0;
  for (const g of geos) { pos.push(...g.attributes.position.array); uv.push(...g.attributes.uv.array); ind.push(...g.index.array.map(i => i + o)); o += g.attributes.position.count; }
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); out.setIndex(ind); return out;
}
// every piece's bounds measured and set: origin at the bottom centre; then the group turned from three axes (front +z)
// into the kit's frame (front -y is three +z: no turn needed; Blender z up is three y)
export function settle(g) { g.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(g, true), c = b.getCenter(v3()); for (const ch of g.children) ch.position.sub(v3(c.x, b.min.y, c.z)); return g; }
