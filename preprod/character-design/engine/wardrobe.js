// Costume builders that read every dimension from the part's `sizes` (parts/<slot>/<id>.json): hair shapes, a flat cap,
// a knit or zip garment (optionally with lapels, buttons, pocket flaps, sleeves, a shoulder seam and waist folds), a necktie, round glasses, a moustache. No size or colour lives here; only tessellation counts
// (RESOLUTION, declared GEOMETRY in tools/literal-rules.json) and unit conversions.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { peakAbove, liftAbove } from './clearance.js';
import { pushOut, legCapsules } from './secondary.js';

const DEG = Math.PI / 180, TAU = Math.PI * 2;
const RESOLUTION = { linerAround: 48, linerDrop: 0.45, linerInset: 0.98, linerShade: 0.5, linerFaceOpen: 0, crownAround: 160, crownUp: 6, crownTip: [12, 8], capeAround: 64, capeRows: 40, capeHem: 64, hairAround: 160, hairOut: 40, capCrown: [48, 24], capPeak: 24, capButton: [10, 8], garmentAround: 64, garmentRows: 20, ribRows: 4, trim: [4, 6], zipAlong: 12, collar: [8, 40], pocketRound: 2, tieSteps: 3, glassRing: [8, 32], glassArm: [16, 6], bridge: [12, 6], lobeAlong: 14, lobeAround: 7, garmentFoldRows: 96, pencilSides: 8, lapelRows: 8, lapelCols: 3, button: [10, 8], flapRound: 2, sleeveTube: [14, 10], cuffTube: [4, 10], capBand: 4, capSeam: 12, capNape: [32, 6], collarFlap: [4, 4], lobePoints: 7, glint: 12, nosePad: [8, 6], clip: 2, lockRows: 40, sideburn: [10, 4], kitRound: 2, kitSphere: [16, 12], kitCyl: 24, kitTorus: [8, 32], kitDome: [32, 16], kitTube: [24, 6], kitRoundShare: 0.25 };

// AC-7 G4 HAT-GAP: one liner for every headwear: a closed skirt (a cone, both sides drawn) from the hat's lower rim, down and in to the head surface (head radii, the head is a unit sphere),
// in the hat's own colour shaded by RESOLUTION.linerShade, so no background can pass between the rim and the head. parent is the hat's group, lowY the height of the rim above the head centre.
// AC-7 G15 DARK-BAND: the liner leaves the face sector open (RESOLUTION.linerFaceOpen radians each side of +z, the face direction), so no half-dark skirt hangs over the
// forehead and the eyes; sides and back stay closed for G4. The default 0 is the full ring (the approved film casts keep it, 0 px); the 8 roles open it with headwear params.linerFaceOpen in roles/*.json.
export function headLiner({ parent, lowY, rimRadius, depthScale = 1, toon, color, keep, faceOpen = RESOLUTION.linerFaceOpen, off = false }) {
  if (off) return new THREE.Object3D();   // hat chop: the hat ends at its rim, no skirt below it
  const yTo = lowY - RESOLUTION.linerDrop, rTo = Math.sqrt(Math.max(0, 1 - yTo * yTo)) * RESOLUTION.linerInset;
  const geo = new THREE.LatheGeometry([new THREE.Vector2(rimRadius, 0), new THREE.Vector2(rTo, -RESOLUTION.linerDrop)], RESOLUTION.linerAround, faceOpen, 2 * Math.PI - 2 * faceOpen);
  const mesh = new THREE.Mesh(geo, toon(new THREE.Color(color).multiplyScalar(RESOLUTION.linerShade), { side: THREE.DoubleSide }));
  mesh.scale.z = depthScale; parent.add(keep(mesh)); return mesh;
}

// press (AC-6 G9, style/layering.json via engine/costume.js layerLook): hair nearer the crown pole than press.lo radians sinks to press.radius (head radii; below 1 it is inside the head, so hidden) or else onto the scalp (1 + surfaceHead), rising to its full volume over press.ramp, so none of it shows through the hat
export const pressed = (r, th, base, press) => { if (!press || th >= press.lo) return r; const t = Math.max(0, (th - press.lo + press.ramp) / press.ramp), s = t * t * (3 - 2 * t), b = press.radius ?? base; return b + (r - b) * s; };

const gauss = (x, m, s) => Math.exp(-(((x - m) / s) ** 2));

function gridGeometry(rows, cols, at, withUv = false) {
  const pos = [], idx = [], uv = withUv ? [] : null;
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { const p = at(i / rows, j / cols); pos.push(p.x, p.y, p.z); uv?.push(1 - i / rows, j / cols); }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = (i + 1) * (cols + 1) + j; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  if (uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));   // wear decals (AC-6 G11): u along the rows from the top, v round
  return geo;
}

function sweep(curve, radiusAt, along, sides) {
  const fr = curve.computeFrenetFrames(along, false), pos = [], idx = [];
  for (let i = 0; i <= along; i++) {
    const t = i / along, p = curve.getPointAt(t), r = radiusAt(t), n = fr.normals[i], b = fr.binormals[i];
    for (let j = 0; j <= sides; j++) { const a = TAU * j / sides, c = Math.cos(a), s = Math.sin(a); pos.push(p.x + r * (c * n.x + s * b.x), p.y + r * (c * n.y + s * b.y), p.z + r * (c * n.z + s * b.z)); }
  }
  for (let i = 0; i < along; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = (i + 1) * (sides + 1) + j; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

// A stretch of a curve between two arc-length fractions, so a tube can follow part of an arm.
class Span extends THREE.Curve {
  constructor(base, from, to) { super(); this.base = base; this.from = from; this.to = to; }
  getPoint(t, target = new THREE.Vector3()) { return this.base.getPointAt(this.from + (this.to - this.from) * t, target); }
}

const reshape = (piece, geo) => { const old = piece.userData.mesh.geometry; piece.userData.mesh.geometry = geo; piece.userData.hull.geometry = geo; old.dispose(); };

const profileOf = prof => y => { let i = 1; while (i < prof.length - 1 && prof[i].y < y) i++; const a = prof[i - 1], b = prof[i], t = Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y))); return a.x + (b.x - a.x) * t; };

const onFace = (x, y, radius) => new THREE.Vector3(x, y, Math.sqrt(Math.max(0, radius * radius - x * x - y * y)));

// hat chop (AC-7 v6): the angle from the pole where the hair leaves the hat's rim plane at azimuth ph; hair nearer the pole is inside the hat and is not built.
// hat = { c, s, k, steps } from layerLook; the plane is y*c + z*s = k in head units; the hair radius at angle th is the hair's own thickness profile.
// hair edge reaches the rim: where the hair's own edge sits above the rim plane (temples, nape) the hair is kept hat.reach below the plane so no skin gap shows
export const hatReach = (hat, lo, tm) => (tm > 0 && lo >= tm ? lo + hat.reachDeg * DEG : tm);
export const hatLineAt = (hat, Z, ph, tm) => {
  const out = th => (1 + Z.surfaceHead + Z.thicknessHead * (1 - Math.pow(th / tm, Z.thicknessExponent))) * (hat.c * Math.cos(th) + hat.s * Math.sin(th) * Math.cos(ph)) - hat.k;
  if (!(tm > 0) || out(0) <= 0) return 0;
  if (out(tm) > 0) return tm;
  let a = 0, b = tm;
  for (let i = 0; i < hat.steps; i++) { const m = (a + b) / 2; if (out(m) > 0) a = m; else b = m; }
  return b;
};
const hairEdge = (Z, cover) => ph => {
  const back = (1 - Math.cos(ph)) / 2;
  let t = Z.frontDeg + (Z.backDeg - Z.frontDeg) * Math.pow(back, Z.backExponent);
  t += Z.sideDeg * gauss(Math.abs(ph), Math.PI / 2, Z.sideWidthRad);
  t += Z.partDeg * gauss(ph, Z.partPhiRad, Z.partWidthRad);
  t += Z.templeDeg * (gauss(ph, Z.templePhiRad, Z.templeWidthRad) + gauss(ph, -Z.templePhiRad, Z.templeWidthRad));
  return Math.min(t * DEG, cover);
};

function hairShapeGeo(Z, cover, press, hat) {
  const NP = RESOLUTION.hairAround, NT = RESOLUTION.hairOut, edge = hairEdge(Z, cover);
  return gridGeometry(NP, NT, (a, b) => {
    const ph = -Math.PI + TAU * a, tm0 = edge(ph), lo = hat ? hatLineAt(hat, Z, ph, tm0) : 0, tm = hat ? hatReach(hat, lo, tm0) : tm0, th = hat ? lo + (tm - lo) * b : tm * b, u = hat && tm0 > 0 ? Math.min(1, th / tm0) : b;
    const lift = Z.fringeLiftHead * gauss(ph, Z.partPhiRad, Z.partWidthRad) * Math.sin(Math.PI * u) * gauss(u, Z.fringeAtU, Z.fringeWidthU);
    const curl = Z.curlHead * Math.sin(Z.curlsAround * ph) * Math.sin(Z.curlsUp * Math.PI * u) * Math.sin(Math.PI * u);
    const lock = Z.lockDepth * (Math.abs(Math.sin(Z.lockCount * ph / 2)) - 1) * Math.sin(Math.PI * u);
    const r = pressed(1 + Z.thicknessHead * (1 - Math.pow(u, Z.thicknessExponent)) + Z.surfaceHead + lift + curl + lock, th, 1 + Z.surfaceHead, press);
    return new THREE.Vector3(r * Math.sin(th) * Math.sin(ph), r * Math.cos(th), r * Math.sin(th) * Math.cos(ph));
  });
}

// a tapered strip of hair in front of each ear: it starts inside the hair mass (sideburnOverlap above the hairline), narrows to a point and sinks into the skin
function sideburnGeo(Z, s, cover, press) {
  const edge = hairEdge(Z, cover), start = edge(s * Z.sideburnPhiRad) - Z.sideburnOverlap;
  return gridGeometry(RESOLUTION.sideburn[0], RESOLUTION.sideburn[1], (a, b) => {
    const th = start + a * (Z.sideburnLength + Z.sideburnOverlap), ph = s * Z.sideburnPhiRad + (b - 1 / 2) * Z.sideburnWidth * (1 - Z.sideburnTaper * a), r = pressed(1 + Z.surfaceHead + Z.sideburnThickness * (1 - a), th, 1 + Z.surfaceHead, press);
    return new THREE.Vector3(r * Math.sin(th) * Math.sin(ph), r * Math.cos(th), r * Math.sin(th) * Math.cos(ph));
  });
}

export const HAIR_EXTRA = {
  hairShape: ({ egg, keep, toon, inked, O, cover, press, hat }, H) => {
    const cloth = toon(new THREE.Color(H.color), { side: THREE.DoubleSide });
    egg.add(keep(inked(hairShapeGeo(H.sizes, cover, press, hat), cloth, O.hair.thinMeshUnits, O.hair.thickMeshUnits)));
    if (H.sizes.sideburnLength !== 0) for (const s of [-1, 1]) egg.add(keep(inked(sideburnGeo(H.sizes, s, cover, press), cloth, O.hair.thinMeshUnits, O.hair.thickMeshUnits)));
  },
};

export const PIECES_EXTRA = {
  // AC-7 kit: a role's identity parts as a list of simple shapes (pouches, plates, stripes, a fur collar and its spots, jewels, pockets).
  // P.under names another builder here that is built first (a cape, a cap, a crown); items with on "under" go into the group it added to the head.
  // Item: { on: torso | head | under, shape: box | sphere | cyl | torus | cone | dome | tube, at, size, rot (radians), scale, c (slot name), ink (false: no outline), mirror (also at -x), surf (torso: sit on the body surface plus this outset, facing out), path (tube points) }.
  // Torso frame: x in body radii, y in torso height, z in body radii times body depth, sizes in metres at the reference body (times height / referenceHeight). Head frames: head radii.
  kit: (ctx, P) => {
    const { D, attach, egg, keep, toon, inked, O, prof, profR } = ctx, k = D.H / D.refH, ow = O.chestRig.pouch;
    // band: the torso's own outline between y0 and y1 (torso height), pushed out by outset (m) and scale, around arc [start, span] radians (a vest, a stripe, a belt, a hem)
    const band = (it, s) => { const y0 = D.torsoH * s[0], y1 = D.torsoH * s[1], pts = prof.filter(p => p.y >= y0 && p.y <= y1);
      const ends = [y0, y1].map(y => new THREE.Vector2(profR(y), y)), all = [ends[0], ...pts, ends[1]].map(p => new THREE.Vector2(p.x * (it.grow ?? 1) + s[2] * k, p.y));
      return new THREE.LatheGeometry(all, R.kitDome[0] * 2, it.arc?.[0] ?? 0, it.arc?.[1] ?? TAU); };
    const before = egg.children.length;
    if (P.under) PIECES_EXTRA[P.under](ctx, P);
    const under = egg.children.length > before ? egg.children[egg.children.length - 1] : egg;
    const R = RESOLUTION, mats = {};
    const mat = c => (mats[c] ||= toon(new THREE.Color(P[c]), { side: THREE.DoubleSide }));
    const geo = (sh, s, it, toV) => sh === 'band' ? band(it, it.size)
      : sh === 'box' ? new RoundedBoxGeometry(s[0], s[1], s[2], R.kitRound, s[3] ?? Math.min(s[0], s[1], s[2]) * R.kitRoundShare)
      : sh === 'sphere' ? new THREE.SphereGeometry(s[0], ...R.kitSphere)
      : sh === 'cyl' ? new THREE.CylinderGeometry(s[0], s[1], s[2], R.kitCyl, 1, !!it.open)
      : sh === 'torus' ? new THREE.TorusGeometry(s[0], s[1], ...R.kitTorus, s[2] ?? TAU)
      : sh === 'cone' ? new THREE.ConeGeometry(s[0], s[1], it.sides ?? R.kitCyl)
      : sh === 'dome' ? new THREE.SphereGeometry(s[0], ...R.kitDome, 0, TAU, 0, s[1] ?? Math.PI / 2)
      : new THREE.TubeGeometry(new THREE.CatmullRomCurve3(it.path.map(toV)), R.kitTube[0], s[0], R.kitTube[1], !!it.closed);
    // a head kit with params.liner { y, r, rotX } (the helmet's rim height and radius, head radii) gets the shared liner
    if (P.liner) { const L = new THREE.Group(); L.position.y = P.liner.y; L.rotation.x = P.liner.rotX ?? 0; egg.add(L); headLiner({ off: !!ctx.hat, faceOpen: P.linerFaceOpen, parent: L, lowY: P.liner.y, rimRadius: P.liner.r, toon, color: P.liner.color ?? mat('color').color, keep }); }
    for (const it0 of P.items) for (const side of it0.mirror ? [1, -1] : [1]) {
      const it = { ...it0, at: [(it0.at?.[0] ?? 0) * side, it0.at?.[1] ?? 0, it0.at?.[2] ?? 0], rot: [it0.rot?.[0] ?? 0, (it0.rot?.[1] ?? 0) * side, (it0.rot?.[2] ?? 0) * side] };
      // AC-7 G16 ATTACHED: surf (the outset from the body surface) is in the item's own units, body radii for units: 'body'; it was always metres (x k), so a
      // 0.1 outset meant for body radii pushed the soldier's pouches about 0.1 m off the carrier
      const torso = it.on === 'torso', u = torso ? (it.units === 'body' ? D.bodyR : k) : 1;
      const toV = p => torso ? new THREE.Vector3(p[0] * side * D.bodyR, p[1] * D.torsoH, p[2] * D.bodyR * D.bodyDepth) : new THREE.Vector3(p[0] * side, p[1], p[2]);
      const g = geo(it.shape, it.size.map(v => v * u), it, toV);
      const m = it.ink === false ? new THREE.Mesh(g, mat(it.c)) : inked(g, mat(it.c), ow.thinMeshUnits, ow.thickMeshUnits);
      if (it.shape === 'band') m.scale.z = D.bodyDepth;
      else if (it.shape !== 'tube') {
        if (torso) {
          const x = it.at[0] * D.bodyR, y = it.at[1] * D.torsoH;
          if (it.surf !== undefined) { const rz = profR(y) * D.bodyDepth, z = Math.sqrt(Math.max(0, rz * rz - x * x)) + it.surf * u; m.position.set(x, y, it.back ? -z : z); m.rotation.set(it.rot[0], Math.atan2(x, rz) * (it.back ? -1 : 1) + it.rot[1] + (it.back ? Math.PI : 0), it.rot[2]); }
          else { m.position.set(x, y, it.at[2] * D.bodyR * D.bodyDepth); m.rotation.set(...it.rot); }
        } else { m.position.set(...it.at); m.rotation.set(...it.rot); }
        if (it.scale) m.scale.set(...it.scale);
      }
      // kids: shapes in this shape's own frame (same units), e.g. the black spots on a fur collar
      for (const kd of it.kids || []) { const c = new THREE.Mesh(geo(kd.shape, kd.size.map(v => v * u), kd, toV), mat(kd.c)); c.position.set(...kd.at.map(v => v * u)); if (kd.rot) c.rotation.set(...kd.rot); m.add(c); }
      (torso ? attach.torso : it.on === 'under' ? under : egg).add(keep(m));
    }
  },
  flatCap: ({ egg, keep, toon, inked, O, faceLine, hat }, P) => {
    const Z = P.sizes, ow = O.flatCap, cloth = toon(new THREE.Color(P.color));
    const cap = new THREE.Group(); cap.position.set(0, Z.capY, Z.capZ); cap.rotation.x = Z.capTiltRad; egg.add(cap);
    const [around, rows] = RESOLUTION.capCrown, profile = [];
    for (let i = 0; i <= rows; i++) { const u = i / rows; profile.push(new THREE.Vector2(Math.max(Z.crownRadius * Math.pow(1 - Math.pow(u, Z.crownExponent), 1 / Z.crownExponent), Number.EPSILON), Z.crownHeight * u)); }
    const crown = inked(new THREE.LatheGeometry(profile, around), cloth, ow.crown.thinMeshUnits, ow.crown.thickMeshUnits);
    crown.scale.z = Z.depthRatio; crown.position.z = Z.crownShiftZ; cap.add(keep(crown));
    headLiner({ off: !!hat, faceOpen: P.linerFaceOpen, parent: cap, lowY: Z.capY, rimRadius: Z.crownRadius, depthScale: Z.depthRatio, toon, color: P.color, keep }).position.z = Z.crownShiftZ;
    const peakGeo = new THREE.CylinderGeometry(Z.peakRadius, Z.peakRadius, Z.peakThickness, RESOLUTION.capPeak, 1, false, -Z.peakSpanRad / 2, Z.peakSpanRad);
    if (Z.peakCurve !== 0) { const at = peakGeo.attributes.position; for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) - Z.peakCurve * Math.pow(Math.max(at.getZ(i), 0) / Z.peakRadius, 2)); peakGeo.computeVertexNormals(); }
    const peak = inked(peakGeo, toon(new THREE.Color(P.peak)), ow.peak.thinMeshUnits, ow.peak.thickMeshUnits);
    peak.position.set(0, Z.peakY, Z.peakZ); peak.rotation.x = Z.peakTiltRad; cap.add(keep(peak));
    const button = inked(new THREE.SphereGeometry(Z.buttonRadius, ...RESOLUTION.capButton), cloth, ow.crown.thinMeshUnits, ow.crown.thickMeshUnits);
    button.position.set(0, Z.crownHeight + Z.buttonLift, Z.crownShiftZ); cap.add(keep(button));
    const crownR = u => Z.crownRadius * Math.pow(1 - Math.pow(u, Z.crownExponent), 1 / Z.crownExponent);
    if (Z.bandHeight !== 0) {
      const ring = [];
      for (let i = 0; i <= RESOLUTION.capBand; i++) { const y = Z.bandHeight * i / RESOLUTION.capBand; ring.push(new THREE.Vector2(crownR(y / Z.crownHeight) + Z.bandOutset, y)); }
      const band = inked(new THREE.LatheGeometry(ring, around), toon(new THREE.Color(P.band)), ow.crown.thinMeshUnits, ow.crown.thickMeshUnits);
      band.scale.z = Z.depthRatio; band.position.z = Z.crownShiftZ; cap.add(keep(band));
    }
    if (Z.seamCount !== 0) for (let i = 0; i < Z.seamCount; i++) {
      const ph = TAU * i / Z.seamCount, pts = [];
      for (let j = 0; j <= RESOLUTION.capSeam; j++) { const u = j / RESOLUTION.capSeam, r = crownR(u); pts.push(new THREE.Vector3(r * Math.sin(ph), Z.crownHeight * u, r * Math.cos(ph) * Z.depthRatio + Z.crownShiftZ)); }
      cap.add(keep(inked(sweep(new THREE.CatmullRomCurve3(pts), () => Z.seamTube, pts.length * RESOLUTION.capSeam, RESOLUTION.trim[1]), cloth, ow.crown.thinMeshUnits, ow.crown.thickMeshUnits)));
    }
    // a full-disc brim (peakSpanRad a whole turn, to within a degree: the part files round 2 pi) has no front edge to tilt: tilting it about its pivot cocks the whole hat, so the hat is raised level instead
    if (Z.peakSpanRad >= TAU - DEG) liftAbove(egg, cap, peak, faceLine.browTop + Z.browGap); else peakAbove(egg, peak, faceLine.browTop + Z.browGap);
    if (Z.napeWidth !== 0) {
      cap.updateMatrix();
      const top = new THREE.Vector3(0, 0, Z.crownShiftZ - Z.crownRadius * Z.depthRatio).applyMatrix4(cap.matrix).y;
      const nape = gridGeometry(RESOLUTION.capNape[0], RESOLUTION.capNape[1], (a, b) => {
        const ph = Math.PI + (a - 1 / 2) * Z.napeWidth, y = top - Z.napeDrop * Math.cos(Math.PI * (a - 1 / 2)) * b, h = Math.sqrt(Math.max(0, Z.napeRadius * Z.napeRadius - y * y));
        return new THREE.Vector3(h * Math.sin(ph), y, h * Math.cos(ph));
      });
      egg.add(keep(inked(nape, toon(new THREE.Color(P.color), { side: THREE.DoubleSide }), ow.crown.thinMeshUnits, ow.crown.thickMeshUnits)));
    }
  },

  // A crown: an open band whose top edge rises into pointCount points (one at the front), a ball on every point and a gem on the front.
  // Head (egg) units; it is raised until its lowest point clears the brows. Outline weights: the straw hat's crown and band.
  crown: ({ egg, keep, toon, inked, O, faceLine }, P) => {
    const Z = P.sizes, ow = O.strawHat, gold = toon(new THREE.Color(P.color), { side: THREE.DoubleSide }), top = Z.bandHeight + Z.pointHeight;
    const holder = new THREE.Group(); holder.position.set(0, Z.crownY, Z.crownZ); holder.rotation.x = Z.crownTiltRad; egg.add(holder);
    const rAt = y => Z.bandRadius + (Z.topRadius - Z.bandRadius) * y / top;
    const tooth = ph => { const u = ((ph * Z.pointCount / TAU + 1 / 2) % 1 + 1) % 1; return Math.max(0, 1 - Math.abs(u - 1 / 2) * 2 / Z.pointWidth); };
    const ring = gridGeometry(RESOLUTION.crownUp, RESOLUTION.crownAround, (a, b) => { const ph = TAU * b, y = a * (Z.bandHeight + Z.pointHeight * Math.pow(tooth(ph), Z.pointSharpness)), r = rAt(y); return new THREE.Vector3(r * Math.sin(ph), y, r * Math.cos(ph) * Z.depthRatio); });
    const band = inked(ring, gold, ow.crown.thinMeshUnits, ow.crown.thickMeshUnits); holder.add(keep(band));
    headLiner({ off: P.noLiner === true, faceOpen: P.linerFaceOpen, parent: holder, lowY: Z.crownY, rimRadius: rAt(0), depthScale: Z.depthRatio, toon, color: P.color, keep });
    for (let i = 0; i < Z.pointCount; i++) {
      const ph = TAU * i / Z.pointCount, r = rAt(top), ball = inked(new THREE.SphereGeometry(Z.tipRadius, ...RESOLUTION.crownTip), gold, ow.band.thinMeshUnits, ow.band.thickMeshUnits);
      ball.position.set(r * Math.sin(ph), top + Z.tipRadius * Z.tipLift, r * Math.cos(ph) * Z.depthRatio); holder.add(keep(ball));
    }
    const gem = inked(new THREE.SphereGeometry(Z.gemRadius, ...RESOLUTION.crownTip), toon(new THREE.Color(P.gem)), ow.band.thinMeshUnits, ow.band.thickMeshUnits);
    gem.position.set(0, Z.gemY, rAt(Z.gemY) * Z.depthRatio); gem.scale.z = Z.gemFlatten; holder.add(keep(gem));
    liftAbove(egg, holder, band, faceLine.browTop + Z.browGap);
  },

  // A cape: a cloth that sits on the shoulders (a yoke from the neck out past the shoulder joints, so the arms hang inside it), then falls
  // to hemDrop of the hip height and widens to hemSpread of the shoulder half-width; open at the front by openRad. Torso units (y up from the
  // torso bottom); the shape follows the torso through every pose. Outline weights: the garment body and trim.
  cape: ({ D, attach, keep, toon, inked, O, swing }, P) => {
    const Z = P.sizes, ow = O.garment, k = D.H / D.refH, TH = D.torsoH;
    const yNeck = TH * Z.neckY, yShoulder = TH * Z.shoulderY, yHem = -D.hipY * Z.hemDrop;
    const rNeck = D.bodyR * Z.neckRadius, rShoulder = D.shoulderX * Z.topSpread, rHem = D.shoulderX * Z.hemSpread, yoke = Z.yokeShare;
    const span = TAU - Z.openRad, at = (a, b) => {
      const ph = Math.PI - span / 2 + span * b;
      let y, r;
      if (a < yoke) { const t = a / yoke; y = yNeck + (yShoulder - yNeck) * t; r = rNeck + (rShoulder - rNeck) * Math.sin(t * Math.PI / 2); }
      else { const t = (a - yoke) / (1 - yoke); y = yShoulder + (yHem - yShoulder) * t; r = rShoulder + (rHem - rShoulder) * Math.pow(t, Z.flareExponent); }
      const back = (1 - Math.cos(ph)) / 2;
      return new THREE.Vector3(r * Math.sin(ph), y + Z.hemDip * k * back * (a > yoke ? (a - yoke) / (1 - yoke) : 0), r * Math.cos(ph) * Z.depthRatio - D.bodyR * Z.backShift);
    };
    const cloth = inked(gridGeometry(RESOLUTION.capeRows, RESOLUTION.capeAround, at), toon(new THREE.Color(P.color), { side: THREE.DoubleSide }), ow.body.thinMeshUnits, ow.body.thickMeshUnits);
    attach.torso.add(keep(cloth));
    const trims = [];
    if (Z.hemTube > 0) {
      const pts = []; for (let i = 0; i <= RESOLUTION.capeHem; i++) pts.push(at(1, i / RESOLUTION.capeHem));
      trims.push(keep(inked(sweep(new THREE.CatmullRomCurve3(pts), () => Z.hemTube * k, RESOLUTION.capeHem, RESOLUTION.trim[1]), toon(new THREE.Color(P.trim)), ow.trim.thinMeshUnits, ow.trim.thickMeshUnits)));
      const edge = s => { const e = []; for (let i = 0; i <= RESOLUTION.capeHem; i++) e.push(at(i / RESOLUTION.capeHem, s)); return e; };
      for (const s of [0, 1]) trims.push(keep(inked(sweep(new THREE.CatmullRomCurve3(edge(s)), () => Z.hemTube * k, RESOLUTION.capeHem, RESOLUTION.trim[1]), toon(new THREE.Color(P.trim)), ow.trim.thinMeshUnits, ow.trim.thickMeshUnits)));
      for (const t of trims) attach.torso.add(t);
    }
    if (!P.secondary) return;
    // secondary (AC-6 G10): below the yoke each row turns back about the shoulder line by angle x its share of the fall (the hem most),
    // then every point is pushed out of the leg capsules (legR x (1 + collisionMargin)); the hem and edge trims follow the moved rows
    const rows = RESOLUTION.capeRows, cols = RESOLUTION.capeAround, geo = cloth.userData.mesh.geometry, rest = Float32Array.from(geo.attributes.position.array), toLocal = new THREE.Matrix4();
    swing(P.secondary, (th, rig) => {
      const pos = geo.attributes.position.array;
      for (let i = 0; i <= rows; i++) {
        const a = i / rows, f = a > yoke ? (a - yoke) / (1 - yoke) : 0, c = Math.cos(th * f), sn = Math.sin(th * f);
        for (let j = 0; j <= cols; j++) { const q = 3 * (i * (cols + 1) + j), dy = rest[q + 1] - yShoulder, dz = rest[q + 2]; pos[q] = rest[q]; pos[q + 1] = yShoulder + dy * c - dz * sn; pos[q + 2] = dy * sn + dz * c; }
      }
      attach.torso.updateMatrixWorld(true); toLocal.copy(attach.torso.matrixWorld).invert();
      pushOut(pos, legCapsules(rig, P.secondary.collisionMargin), toLocal, THREE);
      geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
      if (!trims.length) return;
      const pt = (i, j) => { const q = 3 * (i * (cols + 1) + j); return new THREE.Vector3(pos[q], pos[q + 1], pos[q + 2]); };
      const lines = [Array.from({ length: cols + 1 }, (_, j) => pt(rows, j)), Array.from({ length: rows + 1 }, (_, i) => pt(i, 0)), Array.from({ length: rows + 1 }, (_, i) => pt(i, cols))];
      lines.forEach((ln, n) => reshape(trims[n], sweep(new THREE.CatmullRomCurve3(ln), () => Z.hemTube * k, RESOLUTION.capeHem, RESOLUTION.trim[1])));
    }, [cloth, ...trims]);
  },

  garment: ({ D, attach, prof, keep, toon, inked, O, addLoose, onUpdate, wearOn }, P) => {
    const Z = P.sizes, ow = O.garment, k = D.H / D.refH, TH = D.torsoH;
    const y0 = TH * Z.bottomY, y1 = TH * Z.topY, outset = Z.outset * k;
    const profileAt = profileOf(prof);
    // a long coat (the part declares skirtFromY): below that height the shell stops following the torso egg, which closes at the crotch,
    // and hangs from the hip radius, flaring by skirtFlare per torso height, so it falls over the legs as a skirt instead of a stick
    const skirtY = Z.skirtFromY === undefined ? -Infinity : TH * Z.skirtFromY, hipR = profileAt(skirtY) * Z.fullness + outset;
    const radiusAt = y => y < skirtY ? hipR * (1 + Z.skirtFlare * (skirtY - y) / TH) : profileAt(y) * Z.fullness + outset;
    const halfV = D.bodyR * Z.neckHalfWidth, cut = x => TH * Z.neckDepth * Math.pow(Math.max(0, 1 - Math.abs(x) / halfV), Z.neckExponent);
    const topAt = ph => { const x = radiusAt(y1) * Math.sin(ph); return y1 - (Math.cos(ph) > 0 ? cut(x) : 0); };
    const cloth = toon(new THREE.Color(P.color), { side: THREE.DoubleSide }), worn = !!wearOn(cloth, 'garment', P.color);
    const foldAt = y => { let w = 0; for (let i = 0; i < Z.foldCount; i++) { const d = y / TH - Z.foldY - i * Z.foldSpacing; if (Math.abs(d) < Z.foldWidth / 2) w += Math.cos(Math.PI * d / Z.foldWidth); } return 1 - Z.foldDepth * w; };
    const folded = Z.foldDepth !== 0, shellAt = y => radiusAt(y) * (folded ? foldAt(y) : 1);
    const body = gridGeometry(folded ? RESOLUTION.garmentFoldRows : RESOLUTION.garmentRows, RESOLUTION.garmentAround, (a, b) => { const ph = -Math.PI + TAU * b, top = topAt(ph), y = y0 + (top - y0) * a, r = shellAt(y); return new THREE.Vector3(r * Math.sin(ph), y, r * Math.cos(ph)); }, worn);
    const shell = inked(body, cloth, ow.body.thinMeshUnits, ow.body.thickMeshUnits); shell.scale.z = D.bodyDepth; attach.torso.add(keep(shell));
    const trim = toon(new THREE.Color(P.trim), { side: THREE.DoubleSide });
    const ribTop = y0 + TH * Z.hemRibHeight, rib = [];
    for (let i = 0; i <= RESOLUTION.ribRows; i++) { const y = y0 + (ribTop - y0) * i / RESOLUTION.ribRows; rib.push(new THREE.Vector2(radiusAt(y) + Z.ribOutset * k, y)); }
    if (Z.hemRibHeight > 0) { const hem = inked(new THREE.LatheGeometry(rib, RESOLUTION.garmentAround), trim, ow.trim.thinMeshUnits, ow.trim.thickMeshUnits); hem.scale.z = D.bodyDepth; attach.torso.add(keep(hem)); }
    if (Z.neckTrimTube > 0) {
      const pts = [];
      for (let i = 0; i <= RESOLUTION.garmentAround; i++) { const ph = -Math.PI + TAU * i / RESOLUTION.garmentAround; if (Math.cos(ph) > 0) pts.push(new THREE.Vector3(radiusAt(topAt(ph)) * Math.sin(ph), topAt(ph), radiusAt(topAt(ph)) * Math.cos(ph) * D.bodyDepth + Z.ribOutset * k)); }
      const edge = inked(sweep(new THREE.CatmullRomCurve3(pts), () => Z.neckTrimTube * k, pts.length * RESOLUTION.trim[0], RESOLUTION.trim[1]), trim, ow.trim.thinMeshUnits, ow.trim.thickMeshUnits); attach.torso.add(keep(edge));
    }
    if (P.zip) {
      const from = y1 - TH * Z.neckDepth, pts = [0, 1, 2, 3].map(i => { const y = from + (y0 - from) * i / 3; return new THREE.Vector3(0, y, radiusAt(y) * D.bodyDepth + Z.ribOutset * k); });
      const zip = inked(sweep(new THREE.CatmullRomCurve3(pts), () => Z.zipTube * k, RESOLUTION.zipAlong, RESOLUTION.trim[1]), toon(new THREE.Color(P.zip)), ow.trim.thinMeshUnits, ow.trim.thickMeshUnits); attach.torso.add(keep(zip));
    }
    if (Z.collarTube > 0) {
      const ring = inked(new THREE.TorusGeometry(D.bodyR * Z.collarRadius, Z.collarTube * k, ...RESOLUTION.collar), toon(new THREE.Color(P.collar)), ow.trim.thinMeshUnits, ow.trim.thickMeshUnits);
      ring.rotation.x = Math.PI / 2; ring.position.y = y1 + Z.collarLift * k; ring.scale.set(1, D.bodyDepth, 1); attach.torso.add(keep(ring));
    }
    const surface = (x, y, lift) => new THREE.Vector3(x, y, Math.sqrt(Math.max(0, radiusAt(y) ** 2 - x * x)) * D.bodyDepth + lift * k);
    if (Z.lapelWidth !== 0) for (const s of [-1, 1]) {
      const rows = RESOLUTION.lapelRows, edge = [];
      for (let i = 0; i <= rows; i++) { const x = s * halfV * (1 - Math.pow(Z.lapelLength * i / rows, 1 / Z.neckExponent)); edge.push({ x, y: y1 - cut(x) }); }
      const out = edge.map((e, i) => { const a = edge[Math.max(0, i - 1)], b = edge[Math.min(rows, i + 1)], tx = b.x - a.x, ty = b.y - a.y, len = Math.hypot(tx, ty); return { x: -s * ty / len, y: s * tx / len }; });
      const panel = gridGeometry(rows, RESOLUTION.lapelCols, (a, b) => { const i = Math.round(a * rows), w = D.bodyR * Z.lapelWidth * b; return surface(edge[i].x + out[i].x * w, edge[i].y + out[i].y * w, Z.lapelOutset); });
      attach.torso.add(keep(inked(panel, toon(new THREE.Color(P.lapel), { side: THREE.DoubleSide }), ow.trim.thinMeshUnits, ow.trim.thickMeshUnits)));
    }
    if (Z.buttonCount !== 0) {
      const dome = new THREE.SphereGeometry(Z.buttonRadius * k, ...RESOLUTION.button), cap = toon(new THREE.Color(P.button));
      for (let i = 0; i < Z.buttonCount; i++) {
        const y = TH * (Z.buttonTopY + (Z.buttonBottomY - Z.buttonTopY) * (Z.buttonCount > 1 ? i / (Z.buttonCount - 1) : 0));
        const button = inked(dome, cap, ow.trim.thinMeshUnits, ow.trim.thickMeshUnits); button.position.copy(surface(0, y, Z.ribOutset)); attach.torso.add(keep(button));
      }
    }
    if (Z.seamTube !== 0) for (const s of [-1, 1]) {
      const start = Math.asin(Math.min(1, halfV / radiusAt(y1))), pts = [];
      for (let i = 0; i <= RESOLUTION.trim[0]; i++) { const ph = start + (Math.PI / 2 - start) * i / RESOLUTION.trim[0], r = radiusAt(y1); pts.push(new THREE.Vector3(s * r * Math.sin(ph), y1, r * Math.cos(ph) * D.bodyDepth + Z.ribOutset * k)); }
      const seam = inked(sweep(new THREE.CatmullRomCurve3(pts), () => Z.seamTube * k, pts.length * RESOLUTION.trim[0], RESOLUTION.trim[1]), toon(new THREE.Color(P.seam)), ow.trim.thinMeshUnits, ow.trim.thickMeshUnits); attach.torso.add(keep(seam));
    }
    if (Z.shirtCollar !== 0) {
      const reach = halfV * Z.shirtCollar, top = y1 + TH * Z.shirtCollarRise, shirt = toon(new THREE.Color(P.shirtCollar), { side: THREE.DoubleSide });
      const onShirt = (x, y) => new THREE.Vector3(x, y, Math.sqrt(Math.max(0, (profileAt(y) + Z.ribOutset * k) ** 2 - x * x)) * D.bodyDepth);
      for (const s of [-1, 1]) {
        const tip = Math.max(y1 - TH * Z.neckDepth * Z.shirtCollarDrop, y1 - cut(s * reach)), edgeAt = b => ({ x: s * reach, y: top + (tip - top) * b });
        const flap = gridGeometry(RESOLUTION.collarFlap[0], RESOLUTION.collarFlap[1], (a, b) => { const e = edgeAt(b); return onShirt(e.x * a, top + (e.y - top) * a); });
        attach.torso.add(keep(inked(flap, shirt, ow.trim.thinMeshUnits, ow.trim.thickMeshUnits)));
      }
    }
    if (Z.sleeveLength !== 0) {
      const radius = D.armR * Z.sleeveFullness, cuffFrom = Z.sleeveLength * (1 - Z.cuffHeight), arms = ['R', 'L'].map(side => ({ side, sleeve: inked(new THREE.BufferGeometry(), cloth, ow.body.thinMeshUnits, ow.body.thickMeshUnits), cuff: inked(new THREE.BufferGeometry(), trim, ow.trim.thinMeshUnits, ow.trim.thickMeshUnits) }));
      for (const a of arms) { addLoose(a.sleeve); addLoose(a.cuff); }
      onUpdate(rig => { for (const a of arms) { const arm = rig.CV[`arm_${a.side}`];
        reshape(a.sleeve, new THREE.TubeGeometry(new Span(arm, 0, cuffFrom), RESOLUTION.sleeveTube[0], radius, RESOLUTION.sleeveTube[1], false));
        reshape(a.cuff, new THREE.TubeGeometry(new Span(arm, cuffFrom, Z.sleeveLength), RESOLUTION.cuffTube[0], radius + Z.ribOutset * k, RESOLUTION.cuffTube[1], false)); } });
    }
    for (let i = 0; i < P.pockets; i++) {
      const s = i ? 1 : -1, y = TH * Z.pocketY, x = s * D.bodyR * Z.pocketX, z = Math.sqrt(Math.max(0, radiusAt(y) ** 2 - x * x)) * D.bodyDepth + Z.pocketOutset * k;
      const pocket = inked(new RoundedBoxGeometry(Z.pocketWidth * k, Z.pocketHeight * k, Z.pocketDepth * k, RESOLUTION.pocketRound, Z.pocketRound * k), toon(new THREE.Color(P.color)), ow.trim.thinMeshUnits, ow.trim.thickMeshUnits);
      pocket.position.set(x, y, z); pocket.rotation.y = Math.atan2(x, radiusAt(y)) * Z.pocketTurn; attach.torso.add(keep(pocket));
      if (Z.flapHeight !== 0) {
        const flap = inked(new RoundedBoxGeometry((Z.pocketWidth + 2 * Z.flapOverhang) * k, Z.flapHeight * k, Z.pocketDepth * k, RESOLUTION.flapRound, Z.pocketRound * k), trim, ow.trim.thinMeshUnits, ow.trim.thickMeshUnits);
        flap.position.copy(pocket.position); flap.position.y += (Z.pocketHeight / 2 + Z.flapOverhang - Z.flapHeight / 2) * k; flap.position.z += Z.pocketDepth * k; flap.rotation.y = pocket.rotation.y; attach.torso.add(keep(flap));
      }
    }
  },

  // A tailored jacket: the garment builder, then a welt pocket on the chest with a slide rule and a pencil standing in it.
  // The part file carries every garment size plus the pocket sizes below; no shared garment part carries them.
  suit: (ctx, P) => {
    PIECES_EXTRA.garment(ctx, P);
    const { D, attach, prof, keep, toon, inked, O } = ctx, Z = P.sizes, ow = O.suit, k = D.H / D.refH, TH = D.torsoH, profileAt = profileOf(prof);
    const radius = Z.fullness * profileAt(TH * Z.breastY) + Z.outset * k, x = Z.breastSide * D.bodyR * Z.breastX;
    const pocket = new THREE.Group();
    pocket.position.set(x, TH * Z.breastY, Math.sqrt(Math.max(0, radius * radius - x * x)) * D.bodyDepth + Z.weltOutset * k);
    pocket.rotation.y = Math.atan2(x, radius) * Z.breastTurn;
    attach.torso.add(pocket);
    const piece = (geo, colour, outline, parent, at) => { const m = inked(geo, toon(new THREE.Color(colour)), outline.thinMeshUnits, outline.thickMeshUnits); m.position.set(...at); parent.add(keep(m)); return m; };
    const stand = (dx, lean) => { const pivot = new THREE.Group(); pivot.position.set(dx * k, 0, 0); pivot.rotation.z = lean; pocket.add(pivot); return pivot; };
    const ruleLean = stand(Z.ruleDx, Z.ruleLeanRad), pencilLean = stand(Z.pencilDx, Z.pencilLeanRad);
    const rule = piece(new RoundedBoxGeometry(Z.ruleWidth * k, Z.ruleLength * k, Z.ruleDepth * k, RESOLUTION.pocketRound, Z.ruleRound * k), P.rule, ow.rule, ruleLean, [0, (Z.ruleLength / 2 - Z.ruleSink) * k, -Z.ruleBehind * k]);
    piece(new RoundedBoxGeometry(Z.ruleWidth * k * Z.cursorWidthRatio, Z.cursorHeight * k, Z.ruleDepth * k * Z.cursorDepthRatio, RESOLUTION.pocketRound, Z.cursorRound * k), P.cursor, ow.rule, rule, [0, (Z.cursorY - 1 / 2) * Z.ruleLength * k, 0]);
    piece(new THREE.CylinderGeometry(Z.pencilRadius * k, Z.pencilRadius * k, Z.pencilLength * k, RESOLUTION.pencilSides, 1), P.pencil, ow.pencil, pencilLean, [0, (Z.pencilLength / 2 - Z.pencilSink) * k, -Z.pencilBehind * k]);
    piece(new THREE.ConeGeometry(Z.pencilRadius * k, Z.pencilTip * k, RESOLUTION.pencilSides), P.tip, ow.pencil, pencilLean, [0, (Z.pencilLength - Z.pencilSink + Z.pencilTip / 2) * k, -Z.pencilBehind * k]);
    if (Z.tickCount > 0) for (let i = 0; i < Z.tickCount; i++) piece(new THREE.BoxGeometry(Z.ruleWidth * k * (i % 2 ? Z.tickShortRatio : Z.tickLongRatio), Z.tickHeight * k, Z.tickDepth * k), P.tick, ow.rule, rule, [Z.ruleWidth * k * (1 - (i % 2 ? Z.tickShortRatio : Z.tickLongRatio)) / 2, (Z.tickStart + i * Z.tickGap - 1 / 2) * Z.ruleLength * k, Z.ruleDepth * k / 2]);
    if (Z.ferruleHeight > 0) piece(new THREE.CylinderGeometry(Z.pencilRadius * k * Z.ferruleScale, Z.pencilRadius * k * Z.ferruleScale, Z.ferruleHeight * k, RESOLUTION.pencilSides, 1), P.ferrule, ow.pencil, pencilLean, [0, (Z.ferruleY * Z.pencilLength - Z.pencilSink) * k, -Z.pencilBehind * k]);
    if (Z.penLength > 0) {
      const penLean = stand(Z.penDx, Z.penLeanRad), top = (Z.penLength - Z.penSink) * k, z = -Z.penBehind * k;
      piece(new THREE.CylinderGeometry(Z.penRadius * k, Z.penRadius * k, Z.penLength * k, RESOLUTION.pencilSides * 2, 1), P.pen, ow.pencil, penLean, [0, (Z.penLength / 2 - Z.penSink) * k, z]);
      piece(new THREE.SphereGeometry(Z.penRadius * k, RESOLUTION.pencilSides * 2, RESOLUTION.pencilSides), P.pen, ow.pencil, penLean, [0, top, z]);
      piece(new THREE.CylinderGeometry(Z.penRadius * k * Z.penBandScale, Z.penRadius * k * Z.penBandScale, Z.penBandHeight * k, RESOLUTION.pencilSides * 2, 1), P.penMetal, ow.pencil, penLean, [0, top - Z.penBandFromTop * k, z]);
      piece(new RoundedBoxGeometry(Z.penClipWidth * k, Z.penClipLength * k, Z.penClipDepth * k, RESOLUTION.pocketRound, Z.penClipDepth * k / 2), P.penMetal, ow.pencil, penLean, [0, top - Z.penClipLength * k / 2, z + (Z.penRadius + Z.penClipDepth / 2) * k]);
    }
    piece(new RoundedBoxGeometry(Z.weltWidth * k, Z.weltHeight * k, Z.weltDepth * k, RESOLUTION.pocketRound, Z.weltRound * k), P.welt, ow.welt, pocket, [0, 0, 0]);
  },

  necktie: ({ D, attach, prof, keep, toon, inked, O }, P) => {
    const Z = P.sizes, ow = O.necktie, TH = D.torsoH, R = D.bodyR, k = D.H / D.refH;
    const frontAt = y => { let best = prof[0]; for (const p of prof) if (Math.abs(p.y - y) < Math.abs(best.y - y)) best = p; return best.x * D.bodyDepth + Z.standoff * k; };
    const yKnot = TH * Z.knotY, yTip = yKnot - TH * Z.length, slope = (frontAt(yKnot) - frontAt(yTip)) / (yKnot - yTip);
    const tieMat = toon(new THREE.Color(P.color)), shape = new THREE.Shape(), kw = R * Z.knotWidth, bw = R * Z.bladeWidth, len = yKnot - yTip, tip = len * Z.tipShare;
    shape.moveTo(-kw / 2, 0); shape.lineTo(kw / 2, 0); shape.lineTo(bw / 2, -(len - tip)); shape.lineTo(0, -len); shape.lineTo(-bw / 2, -(len - tip)); shape.closePath();
    const blade = inked(new THREE.ExtrudeGeometry(shape, { depth: Z.thickness * k, bevelEnabled: false, steps: 1 }), tieMat, ow.blade.thinMeshUnits, ow.blade.thickMeshUnits);
    blade.position.set(0, yKnot - TH * Z.knotHeight, frontAt(yKnot - len / 2)); blade.rotation.x = Math.atan(slope); attach.torso.add(keep(blade));
    const knot = inked(new RoundedBoxGeometry(kw * Z.knotBulge, TH * Z.knotHeight, Z.thickness * k * Z.knotBulge, RESOLUTION.tieSteps, Z.knotRound * k), tieMat, ow.knot.thinMeshUnits, ow.knot.thickMeshUnits);
    knot.position.set(0, yKnot - TH * Z.knotHeight / 2, frontAt(yKnot) + Z.thickness * k); attach.torso.add(keep(knot));
    if (Z.clipWidth !== 0) {
      const theta = Math.atan(slope), y = TH * Z.clipY, down = (yKnot - TH * Z.knotHeight - y) / Math.cos(theta);
      const clip = inked(new RoundedBoxGeometry(R * Z.clipWidth, Z.clipHeight * k, Z.clipDepth * k, RESOLUTION.clip, Z.clipDepth * k / 2), toon(new THREE.Color(P.clip)), ow.knot.thinMeshUnits, ow.knot.thickMeshUnits);
      clip.position.set(0, y, frontAt(yKnot - len / 2) - down * Math.sin(theta) + Z.thickness * k + Z.clipDepth * k / 2); clip.rotation.x = theta; attach.torso.add(keep(clip));
    }
    if (Z.collarSize > 0) {
      const flap = s => { const f = new THREE.Shape(); f.moveTo(0, 0); f.lineTo(s * R * Z.collarSize, 0); f.lineTo(s * R * Z.collarSize * Z.collarSpread, -TH * Z.collarSize); f.closePath(); return f; };
      for (const s of [-1, 1]) {
        const mesh = inked(new THREE.ExtrudeGeometry(flap(s), { depth: Z.thickness * k, bevelEnabled: false, steps: 1 }), toon(new THREE.Color(P.collar), { side: THREE.DoubleSide }), ow.knot.thinMeshUnits, ow.knot.thickMeshUnits);
        mesh.position.set(s * kw / 2, yKnot + TH * Z.collarRise, frontAt(yKnot) - Z.thickness * k); mesh.rotation.x = Math.atan(slope); attach.torso.add(keep(mesh));
      }
    }
  },

  glasses: ({ egg, keep, toon, inked, O, SH, faceLine }, P) => {
    const Z = { ...P.sizes, eyeX: faceLine.eyeX + P.sizes.eyeXTrim, eyeY: faceLine.eyeY + P.sizes.eyeYTrim }, ow = O.glasses, frame = toon(new THREE.Color(P.color)), radius = SH.head.faceShellRadius + Z.standoff;
    for (const s of [-1, 1]) {
      const at = onFace(s * Z.eyeX, Z.eyeY, radius);
      const ring = inked(new THREE.TorusGeometry(Z.ringRadius, Z.ringTube, ...RESOLUTION.glassRing), frame, ow.rim.thinMeshUnits, ow.rim.thickMeshUnits);
      ring.position.copy(at); ring.lookAt(at.clone().multiplyScalar(2)); egg.add(keep(ring));
      if (Z.glintSize !== 0) {
        const tint = new THREE.Color(P.glint).lerp(new THREE.Color(P.lens), 1 - Z.glintAlpha), mid = s > 0 ? Z.glintAngle : Math.PI - Z.glintAngle, inner = Z.ringRadius * Z.glintReach;
        const crescent = gridGeometry(RESOLUTION.glint, 1, (a, b) => { const t = mid + (a - 1 / 2) * Z.glintSpanRad, r = inner + b * Z.glintSize * Math.sin(Math.PI * a); return new THREE.Vector3(r * Math.cos(t), r * Math.sin(t), Z.glintLift); });
        ring.add(keep(new THREE.Mesh(crescent, toon(tint, { side: THREE.DoubleSide }))));
      }
      if (Z.nosePad !== 0) {
        const ball = new THREE.SphereGeometry(Z.nosePad, ...RESOLUTION.nosePad), at = onFace(s * (Z.eyeX - Z.ringRadius * Math.cos(Z.nosePadAngle)), Z.eyeY - Z.ringRadius * Math.sin(Z.nosePadAngle), radius);
        ball.translate(at.x, at.y, at.z); egg.add(keep(inked(ball, toon(new THREE.Color(P.pad)), ow.arm.thinMeshUnits, ow.arm.thickMeshUnits)));
      }
      const a0 = Math.asin((Z.eyeX + Z.ringRadius) / radius), a1 = Z.armEndDeg * DEG;
      const arm = new THREE.CatmullRomCurve3([0, 1, 2, 3].map(i => { const a = a0 + (a1 - a0) * i / 3; return new THREE.Vector3(s * radius * Math.sin(a), Z.eyeY + Z.armDrop * i / 3, radius * Math.cos(a)); }));
      egg.add(keep(inked(sweep(arm, () => Z.armTube, RESOLUTION.glassArm[0], RESOLUTION.glassArm[1]), frame, ow.arm.thinMeshUnits, ow.arm.thickMeshUnits)));
    }
    const bridge = new THREE.CatmullRomCurve3([onFace(-(Z.eyeX - Z.ringRadius), Z.eyeY + Z.bridgeLift, radius), onFace(0, Z.eyeY + Z.bridgeLift + Z.bridgeArch, radius), onFace(Z.eyeX - Z.ringRadius, Z.eyeY + Z.bridgeLift, radius)]);
    egg.add(keep(inked(sweep(bridge, () => Z.bridgeTube, RESOLUTION.bridge[0], RESOLUTION.bridge[1]), frame, ow.arm.thinMeshUnits, ow.arm.thickMeshUnits)));
  },

  moustache: ({ egg, keep, toon, inked, O, SH }, P) => {
    const Z = P.sizes, ow = O.moustache, radius = SH.head.faceShellRadius + Z.standoff, fur = toon(new THREE.Color(P.color)), tufts = Math.max(Z.tuftCount, 1);
    for (const s of [-1, 1]) for (let i = 0; i < tufts; i++) {
      const spread = i - (tufts - 1) / 2, share = tufts > 1 ? Z.tuftShare : 1;
      const pts = Array.from({ length: RESOLUTION.lobePoints }, (_, j) => {
        const u = j / (RESOLUTION.lobePoints - 1), curl = Z.tipCurl * Math.pow(Math.max(0, (u - Z.tipStart) / (1 - Z.tipStart)), 2);
        return onFace(s * Z.halfWidth * u, Z.centreY - Z.droop * u * u + Z.lift * Math.sin(Math.PI * u) + curl + spread * Z.tuftGap * u, radius);
      });
      egg.add(keep(inked(sweep(new THREE.CatmullRomCurve3(pts), t => share * Z.thickness * (1 - Z.taper * t * t), RESOLUTION.lobeAlong, RESOLUTION.lobeAround), fur, ow.lobe.thinMeshUnits, ow.lobe.thickMeshUnits)));
    }
  },
};
