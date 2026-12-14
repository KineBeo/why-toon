// A data-driven saloon builder (the 1969 Stuttgart taxi, Mercedes-Benz W115). Frame: +z forward, y up, +x the car's LEFT, origin on the road at the middle of the wheelbase.
// Every size is read from props/taxi.json design.<group>.<name>.value (metres, each with unit, range and src); LAYOUT holds the authored drawing choices (tessellation, ratios between sizes).
// Side profiles are polylines [z, y] extruded across the car; the glass house leans in (tumblehome) and every slab on it follows (hwCabin).
// The cockpit is hollow (two skins, a floor, a hood block and a boot block) so a seated body shows through the glass and the open door.
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { effectiveDesign } from './taxi-fit.js';

const LAYOUT = { arcSteps: 14, tyreSteps: 28, lugs: 5, lugRadiusShare: 0.62, lugSize: 0.022, glassInset: 0.004, gapLine: 0.006, benchHalf: 0.7, tyreShoulder: 0.1, tyreFlat: 0.58, sidewallBulge: 0.04, hubDish: 0.012,
  letterGap: 1, letterRows: 5, signInset: 0.002, signFootX: 0.35, wall: 0.06, wellTop: 0.7, floorThick: 0.05, doorwayInset: 0.02, frameOuter: 0.015, frameFront: 0.04, handleThick: 0.016, handleOut: 0.01,
  mirrorSize: [0.1, 0.07, 0.04], mirrorRise: 0.1, mirrorBack: 0.5, mirrorIn: 0.05, starLift: 0.075, plateRise: 0.7, indicatorDrop: 0.05, stripeDrop: 0.2, stripeThick: 0.012, stripeHeight: 0.05,
  bumperSpan: 0.97, windscreenPad: 0.03, glassPad: 0.02, sealLevel: 0.002 };
const FONT = { T: ['111', '010', '010', '010', '010'], A: ['010', '101', '111', '101', '101'], X: ['101', '101', '010', '101', '101'], I: ['1', '1', '1', '1', '1'] };
const WORD = 'TAXI';

export const values = o => (o && typeof o === 'object' && !Array.isArray(o) ? ('value' in o ? o.value : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, values(v)]))) : o);
export const tyreRadius = T => T.sectionWidth * T.aspect + T.rimDiameter / 2;
export const frontTip = D => D.dims.wheelbase / 2 + D.dims.overhangFront;
export const rearTip = D => frontTip(D) - D.dims.length;

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = g => { g.deleteAttribute('uv'); g.deleteAttribute('normal'); const m = mergeVertices(g, 1e-4); m.computeVertexNormals(); return m; };
// move every vertex through f(x, y, z); a mirror (flip) reverses the triangle winding
const warp = (g, f, flip = false) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(p.getX(i), p.getY(i), p.getZ(i))); if (flip) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } } g.computeVertexNormals(); return g; };
const yOnLine = (pts, z) => { for (let i = 0; i < pts.length - 1; i++) { const [z0, y0] = pts[i], [z1, y1] = pts[i + 1]; if ((z - z0) * (z - z1) <= 0) return y0 + (y1 - y0) * (z - z0) / (z1 - z0 || 1); } return pts.at(-1)[1]; };

export function build(K, { toon, inked, spec, rig, occupants = null }) {
  // the cabin is fitted to the people declared in spec.occupants: a build without their envelope is refused, so a cabin cannot be cut under them
  if (spec.occupants && !occupants) throw new Error('taxi: spec.occupants is declared but no occupant envelope was passed (engine/occupants.js occupantEnvelopes)');
  const D = occupants ? effectiveDesign(spec, occupants).E : values(spec.design), P = D.paint, I = D.ink, B = D.body, DR = D.door, FR = D.front, RE = D.rear, IN = D.cabinInterior, T = D.tyre;
  const V = spec.vehicle, parts = rig.userData.parts, lampMats = rig.userData.lampMats, W = D.dims.width / 2, L = LAYOUT;
  const solid = c => toon(new THREE.Color(c));
  const mats = Object.fromEntries(['body', 'chrome', 'tyre', 'interior', 'under', 'tail', 'indicator', 'plate', 'stripe', 'sign', 'letters'].map(k => [k, solid(P[k])]));
  const glassM = () => toon(new THREE.Color(P.glass), { transparent: true, opacity: P.glassOpacity, depthWrite: false, side: THREE.DoubleSide });
  const mesh = (geo, mat, to, ink, name) => { const m = inked(geo, mat, ink[0], ink[1]); m.name = name; to.add(m); return m; };
  const flat = (geo, mat, to, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; to.add(m); return m; };
  const BODYINK = [I.bodyThin, I.bodyThick], PARTINK = [I.partThin, I.partThick];

  const hwCabin = y => B.cabinHalfBelt - (B.cabinHalfBelt - B.cabinHalfRoof) * clamp((y - B.beltY) / (D.dims.height - B.beltY));
  const fit = (geo, nominal, half) => warp(geo, (x, y, z) => [Math.sign(x) * (Math.abs(x) + half(y) - nominal), y, z]);
  // a side profile [z, y] (with optional holes) extruded across x in [x0, x1], edges rounded by bevel
  const slab = (pts, x0, x1, bevel = 0, holes = []) => {
    const shape = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), depth = x1 - x0 - 2 * bevel;
    for (const h of holes) shape.holes.push(new THREE.Path(h.map(([z, y]) => new THREE.Vector2(z, y))));
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 4 });
    geo.translate(0, 0, -depth / 2); geo.rotateY(-Math.PI / 2); geo.translate((x0 + x1) / 2, 0, 0); return smooth(geo);
  };
  const box = (w, h, d, at) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(...at); return b; };

  // --- body shell: two skins (the driver side has the doorway cut), a floor, wheel wells, valances, hood block and boot block
  const zF = frontTip(D), zR = rearTip(D), Rt = tyreRadius(T), archR = Rt + T.archClearance, axles = [V.wheels.RL.at[2], V.wheels.FL.at[2]];
  const phi0 = Math.asin((B.underY - Rt) / archR);
  const arch = zc => Array.from({ length: L.arcSteps + 1 }, (_, i) => { const a = Math.PI - phi0 - (Math.PI - 2 * phi0) * i / L.arcSteps; return [zc + archR * Math.cos(a), Rt + archR * Math.sin(a)]; });
  const top = D.profiles.lowerTop, skinPts = [...top.slice(0, -1), [B.rearZ, B.underY], ...arch(axles[0]), ...arch(axles[1]), [B.frontZ, B.underY]];
  const doorway = [[DR.frontZ - L.doorwayInset, B.sillY + 0.04], [DR.frontZ - L.doorwayInset, B.beltY - 0.005], [DR.rearZ + L.doorwayInset, B.beltY - 0.005], [DR.rearZ + L.doorwayInset, B.sillY + 0.04]];
  mesh(slab(skinPts, W - L.wall, W, B.bevel / 2, [doorway]), mats.body, parts.body, BODYINK, 'taxi skin left');
  mesh(slab(skinPts, -W, -(W - L.wall), B.bevel / 2), mats.body, parts.body, BODYINK, 'taxi skin right');
  const inner = W - L.wall;
  flat(box(inner * 2, L.floorThick, zF * 2 - 0.4, [0, B.underY + L.floorThick / 2, 0]), mats.under, parts.body, 'floor');
  const hoodTop = [[B.frontZ, yOnLine(top, B.frontZ)], ...top.filter(([z]) => z < B.frontZ && z > B.windscreenBaseZ), [B.windscreenBaseZ, yOnLine(top, B.windscreenBaseZ)]];
  const bootTop = [[B.rearGlassBaseZ, yOnLine(top, B.rearGlassBaseZ)], ...top.filter(([z]) => z < B.rearGlassBaseZ && z > B.rearZ), [B.rearZ, yOnLine(top, B.rearZ)]];
  mesh(slab([...hoodTop, [B.windscreenBaseZ, L.wellTop], [B.frontZ, L.wellTop]], -inner, inner, B.bevel / 2), mats.body, parts.body, BODYINK, 'hood');
  mesh(slab([...bootTop, [B.rearZ, L.wellTop], [B.rearGlassBaseZ, L.wellTop]], -inner, inner, B.bevel / 2), mats.body, parts.body, BODYINK, 'boot');
  const wellEdge = axles[1] + archR, wellEdgeR = axles[0] - archR;
  mesh(box(inner * 2, L.wellTop - B.underY, B.frontZ - wellEdge, [0, (L.wellTop + B.underY) / 2, (B.frontZ + wellEdge) / 2]), mats.body, parts.body, BODYINK, 'front valance');
  mesh(box(inner * 2, L.wellTop - B.underY, wellEdgeR - B.rearZ, [0, (L.wellTop + B.underY) / 2, (B.rearZ + wellEdgeR) / 2]), mats.body, parts.body, BODYINK, 'rear valance');
  flat(box(inner * 2, L.wellTop - B.underY, wellEdge - B.windscreenBaseZ, [0, (L.wellTop + B.underY) / 2, (wellEdge + B.windscreenBaseZ) / 2]), mats.under, parts.body, 'front wells');
  flat(box(inner * 2, L.wellTop - B.underY, B.rearGlassBaseZ - wellEdgeR, [0, (L.wellTop + B.underY) / 2, (B.rearGlassBaseZ + wellEdgeR) / 2]), mats.under, parts.body, 'rear wells');

  // --- glass house with tumblehome; the side windows are holes through it
  const cab = D.profiles.cabin, holes = [D.profiles.sideGlassFront, D.profiles.sideGlassRear], nominal = B.cabinHalfBelt;
  for (const side of [1, -1]) mesh(fit(slab(cab, side * nominal - (side > 0 ? B.cabinWall : 0), side * nominal + (side < 0 ? B.cabinWall : 0), B.cabinBevel / 2, holes), nominal, hwCabin), mats.body, parts.body, BODYINK, 'taxi cabin wall');
  const under = D.dims.height - B.roofThick, roofPts = [cab[2], cab[3], cab[4], cab[5], [cab[5][0] + B.roofThick, under], [cab[2][0] - B.roofThick * 0.5, under]];
  mesh(fit(slab(roofPts, -nominal, nominal, B.cabinBevel / 2), nominal, hwCabin), mats.body, parts.body, BODYINK, 'taxi roof');
  // a side glass slab on the cabin face of one side, into a part whose origin is `origin`
  const sideGlass = (pts, side, origin) => warp(slab(pts, -DR.glassThickness + L.glassInset, L.glassInset), (x, y, z) => [side * (x + hwCabin(y)) - origin[0], y - origin[1], z - origin[2]], side < 0);
  const noOrigin = [0, 0, 0];
  for (const side of [1, -1]) flat(sideGlass(D.profiles.sideGlassRear, side, noOrigin), glassM(), parts.body, 'rear side glass');
  flat(sideGlass(D.profiles.sideGlassFront, -1, noOrigin), glassM(), parts.body, 'front right glass');
  // windscreen and rear glass: translucent quads on the raked faces
  const rake = (z0, y0, z1, y1, inset, name) => {
    const hw0 = hwCabin(y0) - inset, hw1 = hwCabin(y1) - inset, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-hw0, y0, z0, hw0, y0, z0, hw1, y1, z1, -hw1, y1, z1], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.computeVertexNormals();
    const n = new THREE.Vector3(0, z0 - z1, y1 - y0).normalize(); geo.translate(n.x * L.glassInset, n.y * L.glassInset, n.z * L.glassInset);
    flat(geo, glassM(), parts.body, name);
  };
  const inset = DR.glassThickness * 2;
  rake(cab[1][0] - L.windscreenPad, cab[1][1] + L.windscreenPad, cab[2][0] + L.glassPad, cab[2][1] - L.windscreenPad, inset, 'windscreen');
  rake(cab[6][0] + L.glassPad, cab[6][1] - L.glassPad, cab[7][0] - L.windscreenPad, cab[7][1] + L.glassPad * 2, inset, 'rear glass');

  // --- doors: the driver door hangs on the doorL pivot (its origin is the hinge line), the passenger door is fixed
  const hinge = V.pivots.doorL.at, gf = D.profiles.sideGlassFront;
  const lowerDoor = [[DR.frontZ, B.sillY], [DR.frontZ, B.beltY], [DR.rearZ, B.beltY], [DR.rearZ, B.sillY]];
  // the frame is four strips between the window opening and the opening grown by a thin border: the opening is never part of any strip, so no panel can cover it
  const frameOuter = [[gf[0][0] + L.frameFront, B.beltY], [gf[1][0] + L.frameFront, gf[1][1] + L.frameOuter], [DR.rearZ, gf[1][1] + L.frameOuter], [DR.rearZ, B.beltY]];
  const frameStrips = frameOuter.map((o, i) => { const n = (i + 1) % 4; return [o, frameOuter[n], gf[n], gf[i]]; });
  const doorSide = (side, to, origin, name) => {
    const panel = warp(slab(lowerDoor, W - DR.panelThickness + DR.proud, W + DR.proud, 0), (x, y, z) => [side * x - origin[0], y - origin[1], z - origin[2]], side < 0);
    const ring = warp(mergeGeometries(frameStrips.map(q => slab(q, -DR.panelThickness, 0, 0))), (x, y, z) => [side * (x + hwCabin(y) + L.glassInset) - origin[0], y - origin[1], z - origin[2]], side < 0);
    mesh(panel, mats.body, to, BODYINK, `${name} panel`); mesh(ring, mats.body, to, BODYINK, `${name} frame`);
    const handle = box(L.handleThick + L.handleOut, L.handleThick, DR.handleLength, [side * (W + DR.proud + L.handleOut / 2) - origin[0], DR.handleY - origin[1], DR.handleZ - origin[2]]);
    mesh(handle, mats.chrome, to, PARTINK, `${name} handle`);
  };
  doorSide(1, parts.doorL, hinge, 'driver door');
  doorSide(-1, parts.body, noOrigin, 'passenger door');
  flat(sideGlass(gf, 1, hinge), glassM(), parts.windowL, 'driver glass');
  for (const side of [1, -1]) for (const z of [DR.rearZ, DR.rearDoorZ]) flat(box(L.gapLine, B.beltY - B.sillY, L.gapLine, [side * (W + L.sealLevel), (B.beltY + B.sillY) / 2, z]), mats.letters, parts.body, 'shut line');

  // --- interior seen through the glass and the open door
  const sx = spec.sockets.seat[0], sz = spec.sockets.seat[2];
  const seat = (cx, cz) => { const c = box(IN.seatWidth, L.floorThick * 2, IN.seatDepth, [cx, IN.seatTopY - L.floorThick, cz]), b = box(IN.seatWidth, IN.seatBackH, IN.seatBackThick, [0, IN.seatBackH / 2, 0]); b.rotateX(IN.seatBackLeanRad); b.translate(cx, IN.seatTopY, cz - IN.seatDepth / 2); return mergeGeometries([c, b]); };
  mesh(seat(sx, sz), mats.interior, parts.body, PARTINK, 'driver seat');
  mesh(seat(-sx, sz), mats.interior, parts.body, PARTINK, 'passenger seat');
  mesh(mergeGeometries([box(L.benchHalf * 2, L.floorThick * 2, IN.seatDepth, [0, IN.seatTopY - L.floorThick, IN.benchZ]), box(L.benchHalf * 2, IN.seatBackH, IN.seatBackThick, [0, IN.seatTopY + IN.seatBackH / 2, IN.benchZ - IN.seatDepth / 2])]), mats.interior, parts.body, PARTINK, 'rear bench');
  { const rear = IN.dashZ - IN.dashDepth / 2, front = B.windscreenBaseZ; mesh(box(inner * 2, IN.dashHeight, front - rear, [0, IN.dashTopY - IN.dashHeight / 2, (front + rear) / 2]), mats.interior, parts.body, PARTINK, 'dashboard'); }
  if (parts.steeringWheel) {
    const S = V.steeringWheel, ring = new THREE.TorusGeometry(S.rimRadius, IN.wheelTube, 8, 28), hub = new THREE.CylinderGeometry(IN.wheelHub, IN.wheelHub, IN.wheelSpoke * 2, 12);
    hub.rotateX(Math.PI / 2);
    mesh(mergeGeometries([ring, box(S.rimRadius * 2, IN.wheelSpoke, IN.wheelSpoke, [0, 0, 0]), box(IN.wheelSpoke, S.rimRadius, IN.wheelSpoke, [0, -S.rimRadius / 2, 0]), hub]), mats.interior, parts.steeringWheel, PARTINK, 'steering wheel');
  }

  // --- front end: grille, headlamps (the lens colour is switched by the pose), indicators, star, bumpers, plates, tail lamps
  const lampOf = () => { const m = toon(new THREE.Color(V.lamps.head.off)); lampMats.head.push(m); return m; };
  const lampZ = B.frontZ + FR.lampDepth;
  mesh(box(FR.grilleWidth, FR.grilleHeight, FR.grilleDepth, [0, FR.grilleY, B.frontZ + FR.grilleDepth / 2 - L.sealLevel]), mats.chrome, parts.body, PARTINK, 'grille');
  for (let i = 1; i < 5; i++) flat(box(FR.grilleWidth * 0.86, FR.grilleHeight * 0.05, L.gapLine * 2, [0, FR.grilleY - FR.grilleHeight / 2 + FR.grilleHeight * i / 5, B.frontZ + FR.grilleDepth]), mats.under, parts.body, 'grille slat');
  for (const s of [1, -1]) {
    mesh(box(FR.lampBezelW, FR.lampBezelH, FR.lampDepth, [s * FR.lampX, FR.lampY, B.frontZ + FR.lampDepth / 2 - L.sealLevel]), mats.chrome, parts.body, PARTINK, 'headlamp bezel');
    for (const [dx, r, name] of [[-0.18, 1, 'headlamp lens'], [0.3, 0.5, 'fog lens']]) { const lens = new THREE.CylinderGeometry(FR.lampRadius * r, FR.lampRadius * r, L.gapLine * 3, 16); lens.rotateX(Math.PI / 2); lens.translate(s * (FR.lampX + FR.lampBezelW * dx), FR.lampY, lampZ + L.sealLevel); flat(lens, lampOf(), parts.body, name); }
    mesh(box(FR.indicatorW, FR.indicatorH, L.handleThick * 2, [s * FR.lampX, FR.lampY - FR.lampBezelH / 2 - L.indicatorDrop, B.frontZ]), mats.indicator, parts.body, PARTINK, 'indicator');
    mesh(box(RE.tailW, RE.tailH, L.handleThick * 2.5, [s * RE.tailX, RE.tailY, B.rearZ - L.handleThick]), mats.tail, parts.body, PARTINK, 'tail lamp');
  }
  { const arms = Array.from({ length: 3 }, (_, i) => { const b = box(FR.starRadius * 0.12, FR.starRadius * 2, FR.starRadius * 0.12, [0, 0, 0]); b.rotateZ(i * Math.PI / 3); return b; });
    const star = mergeGeometries([new THREE.TorusGeometry(FR.starRadius, FR.starRadius * 0.18, 6, 16), ...arms]); star.translate(0, B.hoodLipY + L.starLift + FR.starRadius, B.frontZ - L.handleThick * 2.5); mesh(star, mats.chrome, parts.body, PARTINK, 'star'); }
  for (const [z, sgn, name] of [[zF, 1, 'front bumper'], [zR, -1, 'rear bumper']]) {
    mesh(box(D.dims.width * L.bumperSpan, FR.bumperHeight, FR.bumperDepth, [0, FR.bumperY, z - sgn * FR.bumperDepth / 2]), mats.chrome, parts.body, PARTINK, name);
    flat(box(FR.plateW, FR.plateH, L.handleThick * 0.75, [0, FR.bumperY + FR.bumperHeight / 2 + FR.plateH * L.plateRise, z - sgn * FR.bumperDepth * 0.3]), mats.plate, parts.body, `${name} plate`);
  }
  for (const s of [1, -1]) flat(box(L.stripeThick, L.stripeHeight, DR.frontZ - B.rearZ, [s * (W + DR.proud + L.sealLevel), DR.handleY - L.stripeDrop, (DR.frontZ + B.rearZ) / 2]), mats.stripe, parts.body, 'side stripe');
  mesh(box(...L.mirrorSize, [W - L.mirrorIn, B.hoodCowlY + L.mirrorRise, B.windscreenBaseZ + L.mirrorBack]), mats.chrome, parts.body, PARTINK, 'wing mirror');

  // --- roof sign: an amber box on two feet with block letters on its front and rear faces
  { const S = D.roofSign, roofY = D.dims.height, y0 = roofY + S.foot, sg = box(S.width, S.height, S.depth, [0, y0 + S.height / 2, S.z]);
    mesh(sg, mats.sign, parts.body, BODYINK, 'taxi sign');
    for (const f of [-L.signFootX, L.signFootX]) flat(box(S.depth * 0.3, S.foot * 1.2, S.depth * 0.3, [f * S.width, roofY + S.foot / 2, S.z]), mats.chrome, parts.body, 'sign foot');
    const glyphs = [...WORD].map(c => FONT[c]), cols = glyphs.reduce((a, gph) => a + gph[0].length, 0) + (glyphs.length - 1) * L.letterGap, cells = [];
    let cx = -cols / 2;
    for (const gph of glyphs) { for (let r = 0; r < L.letterRows; r++) for (let c = 0; c < gph[0].length; c++) if (gph[r][c] === '1') cells.push([cx + c + 0.5, L.letterRows / 2 - r - 0.5]); cx += gph[0].length + L.letterGap; }
    for (const face of [1, -1]) flat(mergeGeometries(cells.map(([u, v]) => box(S.letterPixel, S.letterPixel, L.gapLine, [face * u * S.letterPixel, y0 + S.height / 2 + v * S.letterPixel, S.z + face * (S.depth / 2 + L.signInset)]))), mats.letters, parts.body, 'taxi letters');
  }

  // --- wheels: tyre (a lathe about the axle), hubcap, lug nuts so the spin reads
  const lathe = (pts, steps, flipTurn = 0) => { const geo = new THREE.LatheGeometry(pts.map(([r, a]) => new THREE.Vector2(r, a)), steps); geo.rotateZ(Math.PI / 2 + flipTurn); return smooth(geo); };
  const half = T.sectionWidth / 2, rimR = T.rimDiameter / 2, sh = L.tyreShoulder * half, mid = rimR + (Rt - rimR) * 0.45;
  const tyre = lathe([[rimR, -half * 0.9], [mid, -half - L.sidewallBulge * half], [Rt - sh, -half], [Rt, -half * L.tyreFlat], [Rt, half * L.tyreFlat], [Rt - sh, half], [mid, half + L.sidewallBulge * half], [rimR, half * 0.9]], L.tyreSteps);
  const cap = side => { const r = rimR * T.hubcapShare, geo = new THREE.LatheGeometry([[L.sealLevel / 2, L.hubDish * 2], [r * 0.3, L.hubDish * 2], [r, 0], [r, -L.hubDish]].map(([a, b]) => new THREE.Vector2(a, b)), 20); geo.rotateZ(-Math.PI / 2 * side); geo.translate(side * (half * 0.9 + L.hubDish), 0, 0); return smooth(geo); };
  for (const [name, w] of Object.entries(V.wheels)) {
    const side = Math.sign(w.at[0]), grp = new THREE.Group(), lr = rimR * L.lugRadiusShare * T.hubcapShare;
    mesh(tyre, mats.tyre, grp, PARTINK, 'tyre');
    mesh(cap(side), mats.chrome, grp, PARTINK, 'hubcap');
    const lugs = Array.from({ length: L.lugs }, (_, i) => { const a = i * Math.PI * 2 / L.lugs, l = new THREE.CylinderGeometry(L.lugSize, L.lugSize, L.gapLine * 2, 8); l.rotateZ(Math.PI / 2); l.translate(side * (half * 0.9 + L.hubDish * 2.2), Math.cos(a) * lr, Math.sin(a) * lr); return l; });
    flat(mergeGeometries(lugs), mats.letters, grp, 'lugs');
    parts[`wheel${name}`].add(grp);
  }
  rig.name = spec.name;
  rig.userData.measure = rig;
  let tris = 0; const seen = new Set();
  rig.traverse(o => { if (o.isMesh && !o.material.userData?.ink && !seen.has(o.geometry)) { seen.add(o.geometry); tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
  rig.userData.tris = tris;
  return rig;
}
