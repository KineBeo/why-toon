// engine/props.js — the background street-props kit: 7 props in ONE shape language, as data (sizes, bevel, palette) plus the builder.
// Each kind is built once as one merged geometry with vertex colours and drawn as ONE InstancedMesh (+ one ink hull): the cost of a street is
// (kinds x 2) draw calls however many props it holds. Sizes are real centimetres with a source; SHAPE and the palette are held to RANGES by
// validateProps() (tools/test.mjs), and the black-and-white test (tools/boards.mjs bgprops) measures that no prop out-draws the hero.
import { MATERIALS } from './materials.js';
export const PROP_RANGES = {
  bevelCm:    { min: 1.5, max: 6,   unit: 'cm',   src: 'every edge of every prop is rounded by this much: under 1.5 cm the bevel is below 2 px at 10 m on the film\'s 854 px frame (0.9 cm per px) and cuts the shadow band; over 6 cm a 15 cm kerb stops looking like stone' },
  minStrokeCm:{ min: 8,   max: 16,  unit: 'cm',   src: 'the thinnest drawn member (pole, rail): 0.9 cm per px at 10 m on 854 px, so 8 cm = 9 px, the ink hull still has a body' },
  chunk:      { min: 1,   max: 1.25, unit: 'x',   src: 'proportion boost on thickness only (never on height): the toon world draws things chunkier than catalogue sizes; above 1.25 a bollard reads as a toy' },
  palSatMax:  { min: 0,   max: 0.40, unit: 'HSV saturation', src: 'STYLE.md §3 median saturation 0.45 is for the hero and the place accents; background props stay under 0.40 so they sit back in colour as well as in grey' },
  palLuma:    { min: 80,  max: 175, unit: 'luma 0-255', src: 'a main colour in the mid-grey band: darker than 80 is a dark slot against the haze and the pale deck (the slate #4f5a62 lamp, luma 88, measured 1.16 x the hero in the black-and-white test, bar 0.9); lighter than 175 matches the cream hero (luma 220 in the render)' },
  palValueMax:{ min: 0,   max: 0.76, unit: 'HSV value', src: 'the hero cream taxi is value 0.93; a prop colour above 0.76 competes with it (the lightest prop colour used is the cream #b9a98a, 0.73; a bright saturated bin is value 1.0)' },
  heightCm:   { min: 20,  max: 700, unit: 'cm',   src: 'a kerb is 25 cm, a street lamp 6 m' },
};
export const SHAPE = { bevelCm: 2.5, minStrokeCm: 10, chunk: 1.12, src: 'shared by every prop: edge bevel, thinnest member, thickness boost. Values from the neckar-bridge props (0.8-2 cm ink, 10-30 cm members) and PROP_RANGES' };
// hex = the prop's main colour, hex2 = its second colour; material = the locked group of engine/materials.js it is drawn with
export const PROPS = {
  lamp:    { label: 'street lamp', material: 'cloth', hex: '#8a949a', hex2: '#b8ad90', cm: { h: 600, pole: 12, arm: 90 }, src: 'estimate: 6 m side-street lamp mast (DIN EN 40 classes start at 5 m); not sourced this session' },
  bin:     { label: 'litter bin', material: 'cloth', hex: '#8fab92', hex2: '#8f9aa0', cm: { h: 75, d: 42 }, src: 'estimate: a 50-60 litre street bin, about 40 cm across and 75 cm tall; not sourced this session' },
  sign:    { label: 'sign post', material: 'cloth', hex: '#8b8f94', hex2: '#b8a98a', cm: { h: 250, pole: 7.6, disc: 60 }, src: '76 mm round pole [Bauhaus Schake Absperrpfosten listings: 60 and 76 mm tubes]; disc 60 cm and height 2.5 m estimate (StVO sign size 1; lower edge over a footway at least 2 m), not sourced this session' },
  bollard: { label: 'bollard', material: 'cloth', hex: '#a69d8a', hex2: '#a67a70', cm: { h: 90, d: 7.6 }, src: 'height above ground 900 mm, tube 76 mm [Bauhaus Schake Absperrpfosten listings, "Ueberflur 900 mm"]' },
  bench:   { label: 'bench', material: 'cloth', hex: '#a08568', hex2: '#8f9aa0', cm: { w: 180, d: 60, seat: 45, h: 85 }, src: 'estimate: a park bench 1.8 m long, seat 45 cm, back 85 cm; not sourced this session' },
  column:  { label: 'advertising column (Litfasssaeule)', material: 'cloth', hex: '#6a8575', hex2: '#b9a98a', cm: { h: 250, d: 100, cap: 30 }, src: 'diameter 1005 mm, steel [Ziegler Metall EGERO data sheet]; standard heights 2.00 and 2.50 m [catalogue listing]; a column stood on Stuttgart streets since the 1850s (Litfass, Berlin 1855)' },
  kerb:    { label: 'kerb segment', material: 'stone', hex: '#a9a699', hex2: '#a9a699', cm: { l: 100, w: 15, h: 25 }, src: 'Hochbordstein 15 x 25 x 100 cm [Hamburg guideline 12/15 x 25 x 100; kann / Heinze catalogue HB 150 x 250]; DIN 483 concrete kerbs' },
};
const hsv = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b); return { s: mx ? (mx - mn) / mx : 0, v: mx }; };
const lumaOf = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return .299 * r + .587 * g + .114 * b; };
export function validateProps(P = PROPS, S = SHAPE, R = PROP_RANGES) {
  const e = [], chk = (k, v, where) => { const r = R[k]; if (!(v >= r.min && v <= r.max)) e.push(`${where} = ${v} is outside ${r.min}-${r.max} ${r.unit}: ${r.src}`); };
  if (Object.keys(P).length < 5 || Object.keys(P).length > 8) e.push('props: 5 to 8 kinds');
  for (const k of ['bevelCm', 'minStrokeCm', 'chunk']) chk(k, S[k], `SHAPE.${k}`);
  for (const [n, p] of Object.entries(P)) {
    for (const h of ['hex', 'hex2']) { if (!/^#[0-9a-f]{6}$/i.test(p[h] || '')) { e.push(`props.${n}.${h}: a #rrggbb colour`); continue; } const c = hsv(p[h]); chk('palSatMax', +c.s.toFixed(3), `props.${n}.${h} saturation`); chk('palValueMax', +c.v.toFixed(3), `props.${n}.${h} value`); if (h === 'hex') chk('palLuma', +lumaOf(p[h]).toFixed(1), `props.${n}.${h} luma`); }
    if (!MATERIALS[p.material]) e.push(`props.${n}.material "${p.material}" is not a locked material group`);
    if (!p.src) e.push(`props.${n}.src: say where the size comes from`);
    chk('heightCm', p.cm.h ?? p.cm.l, `props.${n} height`);
  }
  return e;
}

// ———— geometry (needs three): every part is a bevelled box or a lathe, merged with vertex colours
export async function loadKit(THREE) {
  const { RoundedBoxGeometry } = await import('three/addons/geometries/RoundedBoxGeometry.js');
  const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
  const m = cm => cm / 100, bev = m(SHAPE.bevelCm), stroke = cm => m(Math.max(cm, SHAPE.minStrokeCm)), thick = cm => m(cm) * SHAPE.chunk;
  const paint = (g, hex) => { g = g.index ? g.toNonIndexed() : g; const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  // a box standing on y = 0 centred in x / z at (x, z); bevel never more than 40 % of its thinnest side
  const box = (w, h, d, x, y, z, hex) => { const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(bev, Math.min(w, h, d) * .4)); g.translate(x, y + h / 2, z); return paint(g, hex); };
  // a lathe from [radius, y] points (chamfered ends are in the profile)
  const lathe = (pts, hex, x = 0, z = 0) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 28); g.translate(x, 0, z); return paint(g, hex); };
  const cyl = (r, h, y0, hex, x = 0, z = 0) => { const c = Math.min(bev, r * .5, h * .4); return lathe([[0.0001, y0], [r - c, y0], [r, y0 + c], [r, y0 + h - c], [r - c, y0 + h], [0.0001, y0 + h]], hex, x, z); };
  const build = {
    lamp: p => { const c = p.cm, r = stroke(c.pole) / 2, H = m(c.h), A = m(c.arm);
      return [cyl(r * 1.9, m(30), 0, p.hex2), cyl(r, H, 0, p.hex), box(A, m(10), m(10), A / 2, H - m(10), 0, p.hex), (() => { const g = new THREE.SphereGeometry(m(16), 20, 14); g.scale(1, .8, 1); g.translate(A, H - m(8), 0); return paint(g, p.hex2); })()]; },
    bin: p => { const c = p.cm, r = thick(c.d) / 2, H = m(c.h);
      return [lathe([[.0001, 0], [r * .8, 0], [r * .9, m(4)], [r, m(10)], [r, H - m(8)], [r * 1.05, H - m(4)], [r * 1.05, H], [r * .9, H], [.0001, H - m(3)]], p.hex), cyl(r * 1.08, m(7), H - m(22), p.hex2)]; },
    sign: p => { const c = p.cm, r = stroke(c.pole) / 2, H = m(c.h), R = m(c.disc) / 2;
      const d = new THREE.CylinderGeometry(R, R, m(5), 28); d.rotateX(Math.PI / 2); d.translate(0, H - R + m(4), r + m(3)); return [cyl(r, H - m(4), 0, p.hex), paint(d, p.hex2)]; },
    bollard: p => { const c = p.cm, r = thick(c.d) / 2, H = m(c.h);
      return [cyl(r, H, 0, p.hex), cyl(r * 1.04, m(10), H - m(24), p.hex2)]; },
    bench: p => { const c = p.cm, W = m(c.w), D = m(c.d), S = m(c.seat), Hh = m(c.h), t = m(6), leg = stroke(8);
      const parts = [box(W, t, D * .62, 0, S - t, 0, p.hex), box(W, m(22), t, 0, Hh - m(22), -D * .27, p.hex)];
      for (const s of [-1, 1]) parts.push(box(leg, S - t, D * .8, s * (W / 2 - m(14)), 0, 0, p.hex2)); return parts; },
    column: p => { const c = p.cm, R = thick(c.d) / 2, H = m(c.h), Cp = m(c.cap);
      return [cyl(R * 1.08, m(18), 0, p.hex2), cyl(R, H - m(18) - Cp * .5, m(18), p.hex), lathe([[.0001, H - Cp], [R * 1.04, H - Cp], [R * 1.04, H - Cp * .72], [R * .6, H - Cp * .3], [R * .18, H], [.0001, H + m(3)]], p.hex2)]; },
    kerb: p => { const c = p.cm; return [box(m(c.l), m(c.h), thick(c.w), 0, 0, 0, p.hex)]; },
  };
  const geos = {}, size = {};
  for (const k of Object.keys(PROPS)) { const g = mergeGeometries(build[k](PROPS[k]), false); g.computeBoundingBox(); geos[k] = g; const b = g.boundingBox; size[k] = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z); }
  return { geos, size };
}
// one InstancedMesh per kind (+ its ink hull). plan: { kind: [[x, y, z, rotY], ...] }; look = the engine look
export function placeKit(THREE, look, kit, plan, parent, opts = {}) {
  const naive = opts.naive ?? false, out = {}, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
  for (const [k, list] of Object.entries(plan)) {
    if (!list.length) continue; const P = PROPS[k];
    if (naive) { const mat = look.material(P.material, '#ffffff', { vertexColors: true }); out[k] = list.map(([x, y, z, r]) => { const o = new THREE.Mesh(kit.geos[k], mat); o.position.set(x, y, z); o.rotation.y = r || 0; o.castShadow = o.receiveShadow = true; o.userData.kind = 'bg:' + k; look.inked(o, look.inkFor(P.material, kit.size[k])); parent.add(o); return o; }); continue; }
    const mesh = new THREE.InstancedMesh(kit.geos[k], look.material(P.material, '#ffffff', { vertexColors: true }), list.length);
    list.forEach(([x, y, z, r], i) => { Q.setFromAxisAngle(V.set(0, 1, 0), r || 0); M.compose(V.set(x, y, z), Q, S); mesh.setMatrixAt(i, M); });
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.kind = 'bg:' + k; look.inked(mesh, look.inkFor(P.material, kit.size[k])); parent.add(mesh); out[k] = mesh;
  }
  return out;
}
