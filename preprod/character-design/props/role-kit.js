// AC-7 role props (hoe, wrench, rolled plans, book, briefcase, sceptre): a prop drawn as a list of simple shapes.
// Shape: { s: box | cyl | sphere | torus | cone, at [x y z] m, size (box w h d round, cyl rTop rBottom length, sphere r, torus R tube, cone r length), rot [x y z] rad, c colour }.
// Cylinders and cones run along +z. Frame: origin at the grip, the props' own json says where +z goes.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const INK = [0.0012, 0.0036];
// the hand socket's +z points forward; the role props are drawn with +z running down the hand, so they turn a quarter about x
const TURN = [Math.PI / 2, 0, 0];
const SEG = { cyl: 16, sphere: [16, 12], torus: [8, 28], round: 2 };

export function kitProp(spec, { toon, inked }, shapes) {
  const g = new THREE.Group(); g.name = spec.name; g.rotation.set(...TURN); let first = null;
  for (const S of shapes) {
    const z = S.size, geo = S.s === 'box' ? new RoundedBoxGeometry(z[0], z[1], z[2], SEG.round, z[3] ?? Math.min(z[0], z[1], z[2]) * 0.2)
      : S.s === 'cyl' ? new THREE.CylinderGeometry(z[0], z[1], z[2], SEG.cyl).rotateX(Math.PI / 2)
      : S.s === 'cone' ? new THREE.ConeGeometry(z[0], z[1], SEG.cyl).rotateX(Math.PI / 2)
      : S.s === 'torus' ? new THREE.TorusGeometry(z[0], z[1], ...SEG.torus) : new THREE.SphereGeometry(z[0], ...SEG.sphere);
    const m = S.ink === false ? new THREE.Mesh(geo, toon(S.c)) : inked(geo, toon(S.c), ...INK);
    m.position.set(...(S.at || [0, 0, 0])); if (S.rot) m.rotation.set(...S.rot); g.add(m); first ||= m;
  }
  g.userData.sockets = Object.fromEntries(Object.entries(spec.sockets).map(([k, v]) => [k, new THREE.Vector3(...v)]));
  g.userData.measure = g; g.userData.parts = { body: first.userData?.mesh ?? first };
  g.userData.tris = 0; g.traverse(o => { if (o.isMesh && o.geometry.index) g.userData.tris += o.geometry.index.count / 3; });
  return g;
}
