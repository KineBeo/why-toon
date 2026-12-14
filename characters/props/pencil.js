// Frame: +z along the stick toward the tip, origin at the grip. Sizes come from props/pencil.json dims and sockets (metres);
// COLOURS, INK and LAYOUT hold the authored drawing. `stick` is shared with props/pen.js.
import * as THREE from 'three';

const COLOURS = { barrel: 0xe8b830, wood: 0xe6c9a0, lead: 0x2e2a32, end: 0xd96a6a };
const INK = { body: [0.0012, 0.0036] };
const LAYOUT = { segments: 8, coneShare: 0.2, leadShare: 0.3, endShare: 0.1 };

export function stick(spec, { toon, inked }, paint, layout) {
  const D = Object.fromEntries(Object.entries(spec.dims).map(([k, v]) => [k, v.m])), g = new THREE.Group(); g.name = spec.name;
  const z0 = spec.sockets.back[2], z1 = spec.sockets.tip[2], r = D.thickness / 2, cone = D.length * layout.coneShare, end = D.length * layout.endShare;
  const part = (geo, colour, z0p, len) => { geo.rotateX(Math.PI / 2); geo.translate(0, 0, z0p + len / 2); const m = inked(geo, toon(colour), ...INK.body); g.add(m); return m; };
  const barrel = part(new THREE.CylinderGeometry(r, r, D.length - cone - end, layout.segments), paint.barrel, z0 + end, D.length - cone - end);
  part(new THREE.CylinderGeometry(r, r, end, layout.segments), paint.end, z0, end);
  part(new THREE.CylinderGeometry(r * layout.leadShare, r, cone, layout.segments), paint.wood, z1 - cone, cone);
  part(new THREE.CylinderGeometry(r * layout.leadShare * layout.leadShare, r * layout.leadShare, cone * layout.leadShare, layout.segments), paint.lead, z1 - cone * layout.leadShare, cone * layout.leadShare);
  g.userData.sockets = Object.fromEntries(Object.entries(spec.sockets).map(([k, v]) => [k, new THREE.Vector3(...v)]));
  g.userData.measure = g; g.userData.parts = { body: barrel.userData.mesh };
  g.userData.tris = 0; g.traverse(o => { if (o.isMesh && o.geometry.index) g.userData.tris += o.geometry.index.count / 3; });
  return g;
}

export const build = (K, ctx) => stick(ctx.spec, ctx, COLOURS, LAYOUT);
