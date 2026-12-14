// Frame: +y up the cup, origin in the middle of the base. Sizes come from props/coffee-cup.json dims (metres, each with a src);
// COLOURS, INK and LAYOUT hold the authored drawing.
import * as THREE from 'three';

const COLOURS = { cup: 0xf2efe8, sleeve: 0xa87a4f, lid: 0xe4e2dc };
const INK = { body: [0.0012, 0.0036] };
const LAYOUT = { segments: 20, sleeveFrom: 0.28, sleeveOutset: 0.003, lidLip: 0.003, lidOver: 0.0015 };

export function build(K, { toon, inked, spec }) {
  const D = Object.fromEntries(Object.entries(spec.dims).map(([k, v]) => [k, v.m])), g = new THREE.Group(); g.name = spec.name;
  const cupTop = D.height - D.lidHeight, radiusAt = y => D.bottomRadius + (D.topRadius - D.bottomRadius) * (y / cupTop);
  const lathe = (pts, colour) => { const m = inked(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), LAYOUT.segments), toon(colour), ...INK.body); g.add(m); return m; };
  const body = lathe([[0, 0], [D.bottomRadius, 0], [D.topRadius, cupTop], [0, cupTop]], COLOURS.cup);
  const s0 = cupTop * LAYOUT.sleeveFrom, s1 = s0 + D.sleeveHeight;
  lathe([[radiusAt(s0) + LAYOUT.sleeveOutset, s0], [radiusAt(s1) + LAYOUT.sleeveOutset, s1]], COLOURS.sleeve);
  lathe([[D.topRadius + LAYOUT.lidLip, cupTop - LAYOUT.lidOver], [D.topRadius + LAYOUT.lidLip, D.height - LAYOUT.lidLip], [D.topRadius - LAYOUT.lidLip, D.height], [0, D.height]], COLOURS.lid);
  g.userData.sockets = Object.fromEntries(Object.entries(spec.sockets).map(([k, v]) => [k, new THREE.Vector3(...v)]));
  g.userData.measure = g; g.userData.parts = { body: body.userData.mesh };
  g.userData.tris = 0; g.traverse(o => { if (o.isMesh && o.geometry.index) g.userData.tris += o.geometry.index.count / 3; });
  return g;
}
