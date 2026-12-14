// Frame: origin = the middle of the sheet on the desk top (y = dims.deskTop in the world), +x across, +z toward the lens. Sizes come from props/road-map.json dims (metres, each with a src).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const COLOURS = { paper: 0xe8dcc0, street: 0x8a8f96, road: 0xc23b2a, cross: 0xc23b2a, river: 0x7da3b8, block: 0xd2c7ab };
const INK = { paper: [0.0008, 0.002], mark: [0.0004, 0.0012] };
const LAYOUT = { riverW: 0.05, blocks: [[-0.12, -0.2, 0.14, 0.1], [0.12, -0.2, 0.14, 0.1], [0.34, -0.2, 0.14, 0.1], [-0.12, 0.08, 0.14, 0.1], [0.12, 0.08, 0.14, 0.1], [0.34, 0.08, 0.14, 0.1], [0.12, 0.22, 0.14, 0.08], [0.34, 0.22, 0.14, 0.08], [-0.12, -0.04, 0.14, 0.05]], lift: 0.002, streetW: 0.012, crossLen: 0.11, crossW: 0.022, round: 0.002, streets: [[-0.28, 0.06, 0.32, 0, 0.62], [0.05, -0.2, 0, 0.5, 0.4], [-0.15, 0.22, -0.5, 0, 0.55]] };

export function build(K, { toon, inked, spec }) {
  const D = Object.fromEntries(Object.entries(spec.dims).map(([k, v]) => [k, v.m])), g = new THREE.Group(); g.name = spec.name;
  const box = (w, d, colour, at, ink, rotY = 0, h = LAYOUT.lift * 2) => { const m = inked(new RoundedBoxGeometry(w, h, d, 2, Math.min(LAYOUT.round, h / 2)), toon(colour), ...ink); m.position.set(...at); m.rotation.y = rotY; g.add(m); return m; };
  const top = D.deskTop;
  box(D.width, D.depth, COLOURS.paper, [0, top + LAYOUT.lift, 0], INK.paper, 0, LAYOUT.lift * 2);
  // city blocks (darker cream), a river (blue), then the streets and the new road on top
  for (const [bx, bz, bw, bd] of LAYOUT.blocks) box(bw, bd, COLOURS.block, [bx, top + LAYOUT.lift * 1.8, bz], INK.mark, 0, LAYOUT.lift);
  box(LAYOUT.riverW, D.depth * 0.98, COLOURS.river, [-0.33, top + LAYOUT.lift * 1.9, 0], INK.mark, 0.12, LAYOUT.lift);
  // grey side streets
  for (const [x, z, , , len] of LAYOUT.streets) { box(LAYOUT.streetW, len, COLOURS.street, [x, top + LAYOUT.lift * 2.5, z], INK.mark, 0, LAYOUT.lift); }
  for (const [x, z, , len] of [[0, -0.18, 0, 0.7], [0, 0.12, 0, 0.7]]) box(len, LAYOUT.streetW, COLOURS.street, [x, top + LAYOUT.lift * 2.5, z], INK.mark, 0, LAYOUT.lift);
  // the planned road: one thick red band across the sheet
  box(D.width * 0.82, D.roadWidth, COLOURS.road, [0, top + LAYOUT.lift * 3.5, -0.05], INK.mark, 0.06, LAYOUT.lift);
  // white centre dashes: this is a road
  for (let i = -3; i <= 3; i++) box(D.dashLen, 0.012, 0xf4f1ea, [i * 0.11, top + LAYOUT.lift * 4.5, -0.05 + i * 0.11 * Math.tan(0.06) * -1], INK.mark, 0.06, LAYOUT.lift);
  // the red X on the road
  for (const s of [1, -1]) box(LAYOUT.crossLen, LAYOUT.crossW, COLOURS.cross, [0.18, top + LAYOUT.lift * 5, -0.05], INK.mark, s * Math.PI / 4, LAYOUT.lift);
  g.userData.sockets = Object.fromEntries(Object.entries(spec.sockets).map(([k, v]) => [k, new THREE.Vector3(v[0], v[1] + top, v[2])]));
  g.userData.measure = g; g.userData.parts = {};
  g.userData.tris = 0; g.traverse(o => { if (o.isMesh && o.geometry.index) g.userData.tris += o.geometry.index.count / 3; });
  return g;
}
