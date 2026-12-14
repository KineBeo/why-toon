import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { HAIR_EXTRA, PIECES_EXTRA, pressed, headLiner, hatLineAt, hatReach } from './wardrobe.js';
import { makeSwing } from './secondary.js';

const DEG = Math.PI / 180, TAU = Math.PI * 2;
const TORSO_TURN = Math.PI;
const FRONT_U = 0.5;

const RESOLUTION = {
  texturePx: 1024, anisotropy: 8, camoSeed: 7,
  head: [72, 48], faceShellU: 40, hand: [20, 14], torsoRadial: 56, torsoRows: 28, limbTube: [18, 7],
  hairAround: 160, hairOut: 40, bandAround: 128, bandSection: 14,
  hatCrown: 40, hatBrim: 48, hatBand: 40, knot: [16, 12], tailAlong: 20, tailRadial: 6,
  kerchiefRing: [10, 32], kerchiefTip: 3, vest: 40, vestStrap: [16, 6], boot: [20, 14], handBand: [8, 20],
  pouchRound: 3, flapRound: 2, lathePoints: 16,
};
const MIN_TORSO_RADIUS = 0.0005;
const HAT_CROWN_PROFILE = [[0.001, 0.5], [0.55, 0.47], [0.78, 0.36], [0.86, 0.05], [0.9, 0]];
const BANDANA_TAIL_PATH = [[0, 0, 0], [0.12, -0.2, -0.1], [0.2, -0.45, -0.12], [0.24, -0.62, -0.06]];

const cv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = RESOLUTION.anisotropy; return t; };
function seeded(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

// AC-6 G11 wear decals (style/wear.json via dress.js: L.wear = { decals, amount, draw }): drawn over the cloth colour into a zone's
// texture in one frame: x = along the zone (0 at its top or root, 1 at its hem or end), y = round it (wrapping). Only a worn state reaches here.
const wearCanvas = (base, decals, wear) => cv(...wear.draw.canvasPx, (g, W, H) => { g.fillStyle = base; g.fillRect(0, 0, W, H); drawWear(g, W, H, decals, wear); });
// the torso texture runs round the body in x (FRONT_U at the front) and down in y, so its decals are drawn with the axes swapped
const torsoWear = (g, W, H, L) => { const ds = L.wear?.decals.filter(D => D.zone === 'torso') ?? []; if (ds.length) { g.save(); g.transform(0, 1, 1, 0, 0, 0); drawWear(g, H, W, ds, L.wear); g.restore(); } };
function drawWear(g, W, H, decals, { amount, draw: Q }) {
  const lerp = ([a, b], t) => a + (b - a) * t;
  for (const D of decals) {
    const r = seeded(D.seed), a = Math.min(1, D.alpha * amount), n = Math.round((D.count ?? 0) * amount), wrap = fn => { for (const dy of [-H, 0, H]) fn(dy); };
    g.save(); g.fillStyle = D.color; g.strokeStyle = D.color;
    if (D.kind === 'patch') for (let k = 0; k < n; k++) {
      const x = lerp(D.along, r()) * W, y = lerp(D.around ?? [0, 1], r()) * H, rx = lerp(D.radius, r()) * W, ry = lerp(D.aroundRadius, r()) * H, al = a * (1 - Q.patchAlphaJitter * r());
      wrap(dy => { g.save(); g.translate(x, y + dy); g.scale(1, ry / rx); const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
        gr.addColorStop(0, D.color); gr.addColorStop(1, D.color + '00'); g.globalAlpha = al; g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill(); g.restore(); });
    } else if (D.kind === 'band') {
      const gr = g.createLinearGradient(D.along[0] * W, 0, D.along[1] * W, 0); gr.addColorStop(0, D.color + '00'); gr.addColorStop(1, D.color);
      g.globalAlpha = a; g.fillStyle = gr; g.fillRect(D.along[0] * W, 0, (D.along[1] - D.along[0]) * W, H);
    } else if (D.kind === 'tear') for (let k = 0; k < n; k++) {
      const x = lerp(D.along, r()) * W, y0 = lerp(D.around ?? [0, 1], (k + Q.tearSpread * r()) / n) * H, len = lerp(D.length, r()) * H, half = (D.along[1] - D.along[0]) * W * Q.tearHalfWidth, N = Q.tearPoints;
      const top = [], bot = [];
      for (let i = 0; i <= N; i++) { const t = i / N, w = half * Math.sin(Math.PI * t) * (1 - Q.tearJitter * r()), y = y0 + len * t; top.push([x - w, y]); bot.push([x + w * (1 - Q.tearJitter * r()), y]); }
      const outline = [...top, ...[...bot].reverse()];
      wrap(dy => { g.globalAlpha = a; g.beginPath(); for (const [px, py] of outline) g.lineTo(px, py + dy); g.closePath(); g.fill(); g.strokeStyle = D.edge ?? D.color; g.lineWidth = D.edgePx ?? Q.threadPx; g.stroke();
        g.lineWidth = Q.threadPx; for (let i = 1; i < N; i += 2) { const [px, py] = top[i]; g.beginPath(); g.moveTo(px, py + dy); g.lineTo(px - half * Q.threadLength, py + dy + (r() - 0.5) * Q.threadJitterPx); g.stroke(); } });
    } else if (D.kind === 'fray') {
      const x0 = D.along[0] * W, x1 = D.along[1] * W, m = Math.round(D.teeth * Math.max(1, amount));
      g.globalAlpha = a; g.beginPath(); g.moveTo(W, -1);
      for (let i = 0; i <= 2 * m; i++) g.lineTo(x0 + (x1 - x0) * (i % 2 ? Q.frayRoot * r() : lerp(Q.frayTip, r())), i / (2 * m) * H);
      g.lineTo(W, H + 1); g.closePath(); g.fill();
    }
    g.restore();
  }
}
// a zone's cloth material takes the worn texture (needs the mesh to carry uv: along in u, round in v)
const wearOn = (L, mat, zone, color) => {
  const ds = L.wear?.decals.filter(D => D.zone === zone && !(D.skipBare && color === L.skin)) ?? [];
  if (ds.length) { mat.map = tex(wearCanvas(color, ds, L.wear)); mat.color.setRGB(1, 1, 1); mat.userData.wear = true; }
  return ds.length > 0;
};

// AC-6 G13 skin decals (style/skin.json via dress.js: L.skinMarks = { marks, kinds, draw }): drawn over the skin colour into the head sphere's
// texture, under the face decals. A mark's at is in the face decal frame (0..1 across the face shell); it is projected onto the unit sphere
// and drawn at that sphere uv (u round the head from -x, v up from the bottom pole). Only a cast with a skin field reaches here.
const sphereUv = ([x, y]) => { const px = 2 * x - 1, py = 2 * y - 1, pz = Math.sqrt(Math.max(0, 1 - px * px - py * py)); return [Math.atan2(pz, -px) / TAU, 1 - Math.acos(py) / Math.PI]; };
function skinCanvas(base, { marks, kinds, draw: Q }) {
  return cv(...Q.canvasPx, (g, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    for (const S of marks) {
      const K = kinds[S.kind], [u, v] = sphereUv(S.at), k = S.size ?? 1, s = K.sizePx * k;
      g.save(); g.translate(u * W, (1 - v) * H); g.globalAlpha = K.alpha; g.fillStyle = K.color; g.strokeStyle = K.color; g.lineCap = 'round'; g.lineWidth = (K.linePx ?? 1) * k;
      if (K.draw === 'dot') { g.beginPath(); g.arc(0, 0, s, 0, TAU); g.fill(); }
      else if (K.draw === 'scar') {
        g.beginPath(); g.moveTo(-s, -s * K.slope); g.lineTo(s, s * K.slope); g.stroke(); g.lineWidth = K.stitchLinePx * k;
        for (let i = 1; i < K.stitches; i++) { const t = (2 * i / K.stitches - 1) * s, c = K.stitchPx * k; g.beginPath(); g.moveTo(t + c * K.slope, t * K.slope - c); g.lineTo(t - c * K.slope, t * K.slope + c); g.stroke(); }
      } else if (K.draw === 'lines') for (let i = 0; i < K.lines; i++) {
        const y = (i - (K.lines - 1) / 2) * K.gapPx * k; g.beginPath(); g.moveTo(-s, y); g.quadraticCurveTo(0, y - K.bowPx * k, s, y); g.stroke();
      } else if (K.draw === 'star') {
        g.beginPath(); for (let i = 0; i < 2 * K.points; i++) { const r = i % 2 ? s * K.inner : s, a = i * Math.PI / K.points - Math.PI / 2; g.lineTo(r * Math.cos(a), r * Math.sin(a)); } g.closePath(); g.fill();
      }
      g.restore();
    }
  });
}
const skinMat = (toon, L) => { const m = toon(new THREE.Color(L.skin), {}, 'head'); if (L.skinMarks) { m.map = tex(skinCanvas(L.skin, L.skinMarks)); m.color.setRGB(1, 1, 1); m.userData.skin = true; } return m; };
// AC-6 G13 materials: a part may name its ramp (params.material: a key of look.ramps, e.g. leather, metal); no field = the builder's own ramp
const toonAs = (toon, kind) => (kind ? (c, o) => { const m = toon(c, o, kind); m.userData.material = kind; return m; } : toon);

function hairGeo(Z, cover, press, hat) {
  const NP = RESOLUTION.hairAround, NT = RESOLUTION.hairOut, pos = [], idx = [], deg = Math.PI / 180;
  const g = (x, m, s) => Math.exp(-(((x - m) / s) ** 2));
  const bumps = [1, 2, 3, 4].map(i => [Z[`bump${i}Deg`], Z[`bump${i}PhiRad`], Z[`bump${i}WidthRad`]]);
  const edge = ph => { const back = (1 - Math.cos(ph)) / 2; let t = Z.frontDeg + (Z.backDeg - Z.frontDeg) * Math.pow(back, Z.backExponent);
    t += bumps.reduce((sum, [amp, at, width]) => sum + amp * g(ph, at, width), 0); return Math.min(t * deg, cover); };
  for (let i = 0; i <= NP; i++) { const ph = -Math.PI + 2 * Math.PI * i / NP, tm0 = edge(ph), lo = hat ? hatLineAt(hat, Z, ph, tm0) : 0, tm = hat ? hatReach(hat, lo, tm0) : tm0;
    for (let j = 0; j <= NT; j++) { const th = hat ? lo + (tm - lo) * j / NT : tm * (j / NT), u = hat && tm0 > 0 ? Math.min(1, th / tm0) : j / NT;
      const r = 1 + Z.thicknessHead * (1 - u ** Z.thicknessExponent) + Z.waveHead * Math.sin(Z.wavesAround * ph + Z.wavePhaseRad) * Math.sin(Math.PI * u) + Z.surfaceHead;
      const rp = pressed(r, th, 1 + Z.surfaceHead, press);
      pos.push(rp * Math.sin(th) * Math.sin(ph), rp * Math.cos(th), rp * Math.sin(th) * Math.cos(ph)); } }
  for (let i = 0; i < NP; i++) for (let j = 0; j < NT; j++) { const a = i * (NT + 1) + j, b = (i + 1) * (NT + 1) + j; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); return geo;
}

function bandGeo(polarAt, halfAt, r0, thick) {
  const NP = RESOLUTION.bandAround, NS = RESOLUTION.bandSection, pos = [], idx = [];
  for (let i = 0; i <= NP; i++) { const ph = 2 * Math.PI * i / NP, tm = polarAt(ph), hw = halfAt(ph);
    for (let j = 0; j <= NS; j++) { const a = 2 * Math.PI * j / NS, th = tm + hw * Math.cos(a), r = r0 + thick * Math.sin(a) + 0.012 * Math.cos(a) ** 2;
      pos.push(r * Math.sin(th) * Math.sin(ph), r * Math.cos(th), r * Math.sin(th) * Math.cos(ph)); } }
  for (let i = 0; i < NP; i++) for (let j = 0; j < NS; j++) { const a = i * (NS + 1) + j, b = (i + 1) * (NS + 1) + j; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); return geo;
}

function costumeTexture(L) {
  const W = RESOLUTION.texturePx, Hh = RESOLUTION.texturePx, r = seeded(RESOLUTION.camoSeed);
  return tex(cv(W, Hh, (g) => {
    const S = L.shirt, Z = S.sizes, frontX = W * FRONT_U, hemTop = Hh * Z.hemV, beltY = Hh * Z.waistV;
    g.fillStyle = S.base; g.fillRect(0, 0, W, Hh);
    if (S.pattern === 'camo') {
      for (let k = 0; k < Z.blobCount; k++) { g.fillStyle = S.blobs[k % S.blobs.length]; const x = r() * W, y = r() * hemTop, s = W * (Z.blobSizeMin + r() * Z.blobSizeSpan);
        g.beginPath(); for (let a = 0; a < Z.blobSides; a++) { const ang = a / Z.blobSides * TAU, rr = s * (Z.blobRadiusMin + Z.blobRadiusSpan * r()); g.lineTo(x + Math.cos(ang) * rr * Z.blobAspect, y + Math.sin(ang) * rr); } g.closePath(); g.fill(); }
      g.strokeStyle = S.seamColor; g.lineWidth = W * Z.seamWidth; g.beginPath(); g.moveTo(frontX, Hh * Z.seamTop); g.lineTo(frontX, hemTop); g.stroke();
    } else if (S.pattern === 'check') {
      g.globalAlpha = Z.plaidAlpha; g.fillStyle = S.lines;
      for (let x = 0; x < W; x += W * Z.plaidSpacing) g.fillRect(x, 0, W * Z.plaidLine, Hh); for (let y = 0; y < Hh; y += Hh * Z.plaidSpacing) g.fillRect(0, y, W, Hh * Z.plaidLine); g.globalAlpha = 1;
      if (S.overalls) {
        const sw = W * Z.strapWidth;
        g.fillStyle = S.overalls; g.fillRect(W * Z.bibLeft, Hh * Z.bibTop, W * Z.bibWidth, Hh); g.fillRect(0, Hh * Z.legTop, W, Hh);
        g.fillStyle = S.straps; g.fillRect(W * Z.strapFrontLeftX, 0, sw, Hh * Z.strapFrontHeight); g.fillRect(W * Z.strapFrontRightEdge - sw, 0, sw, Hh * Z.strapFrontHeight);
        g.fillRect(W * Z.strapSideX, 0, sw, Hh * Z.strapFrontHeight); g.fillRect(W * Z.strapBackLeftX, 0, sw, Hh * Z.strapBackHeight); g.fillRect(W * Z.strapBackRightEdge - sw, 0, sw, Hh * Z.strapBackHeight);
        g.fillStyle = S.buttons; for (const x of [W * Z.strapFrontLeftX + W * Z.buttonInset, W * Z.strapFrontRightEdge - W * Z.buttonInset]) { g.beginPath(); g.arc(x, Hh * Z.buttonY, W * Z.buttonRadius, 0, TAU); g.fill(); }
        g.strokeStyle = S.stitchColor; g.setLineDash([W * Z.stitchOn, W * Z.stitchOff]); g.lineWidth = W * Z.stitchWidth; g.strokeRect(W * Z.pocketX, Hh * Z.pocketY, W * Z.pocketWidth, Hh * Z.pocketHeight); g.setLineDash([]);
      }
    }
    if (!S.overalls) { g.fillStyle = L.pants.color; g.fillRect(0, hemTop, W, Hh - hemTop); }
    if (L.belt) { const B = L.belt.sizes;
      g.fillStyle = L.belt.color; g.fillRect(0, beltY - W * B.bandHalfHeight, W, 2 * W * B.bandHalfHeight);
      g.fillStyle = L.belt.buckle; g.fillRect(frontX - W * B.buckleHalfWidth, beltY - W * B.buckleHalfHeight, 2 * W * B.buckleHalfWidth, 2 * W * B.buckleHalfHeight);
      g.fillStyle = L.belt.color; g.fillRect(frontX - W * B.tongueHalfWidth, beltY - W * B.tongueHalfHeight, 2 * W * B.tongueHalfWidth, 2 * W * B.tongueHalfHeight); }
    if (L.pants.seam) { const Q = L.pants.sizes; g.strokeStyle = L.pants.seamColor; g.lineWidth = W * Q.seamWidth; g.beginPath(); g.moveTo(frontX, beltY + W * Q.seamStart); g.lineTo(frontX, Hh); g.stroke(); }
    torsoWear(g, W, Hh, L);
  }));
}

const PIECES = {
  ...PIECES_EXTRA,
  bandana: ({ egg, keep, tails, toon, inked, O }, P) => {
    const Z = P.sizes, back = ph => (1 - Math.cos(ph)) / 2, ow = O.bandana;
    const band = inked(bandGeo(ph => (Z.bandPolarFrontDeg + Z.bandPolarBackRiseDeg * back(ph)) * DEG, ph => (Z.bandHalfFrontDeg + Z.bandHalfBackRiseDeg * back(ph)) * DEG, Z.bandRadius, Z.bandThickness), toon(new THREE.Color(P.color)), ow.band.thinMeshUnits, ow.band.thickMeshUnits);
    egg.add(keep(band));
    const knotAt = new THREE.Vector3(0, Math.cos(Z.knotPolarDeg * DEG), -Math.sin(Z.knotPolarDeg * DEG)).multiplyScalar(Z.knotDistance);
    const knot = inked(new THREE.SphereGeometry(Z.knotRadius, ...RESOLUTION.knot), toon(new THREE.Color(P.color)), ow.knot.thinMeshUnits, ow.knot.thickMeshUnits); knot.position.copy(knotAt); knot.scale.set(Z.knotScaleX, Z.knotScaleY, Z.knotScaleZ); egg.add(keep(knot));
    for (let k = 0; k < P.tails; k++) {
      const s = k ? 1 : -1, crv = new THREE.CatmullRomCurve3(BANDANA_TAIL_PATH.map(([x, y, z]) => new THREE.Vector3(s * x, y, z)));
      const tg = new THREE.TubeGeometry(crv, RESOLUTION.tailAlong, Z.tailRadius, RESOLUTION.tailRadial); tg.scale(1, 1, Z.tailFlatten);
      const tail = inked(tg, toon(new THREE.Color(P.color)), ow.tail.thinMeshUnits, ow.tail.thickMeshUnits); const piv = new THREE.Group(); piv.position.copy(knotAt); piv.add(tail); egg.add(keep(piv)); tails.push({ piv, s, restPitch: Z.tailRestPitchRad, restSplay: Z.tailRestSplayRad });
    }
  },
  // a grown crown (sizes.crownScale, set by the hat-over-hair rule in style/layering.json) is built outward-facing so it reads solid; without it the crown keeps the approved (inward-facing) build, so keep casts (farmhand) do not change
  strawHat: ({ egg, keep, toon, inked, O, swing, hat: chop }, P) => {
    const Z = P.sizes, ow = O.strawHat;
    const hat = new THREE.Group(); hat.position.set(0, Z.hatY, Z.hatZ); hat.rotation.x = Z.hatTiltRad; egg.add(hat);
    const straw = toon(new THREE.Color(P.color));
    const crown = inked(new THREE.LatheGeometry((Z.crownScale ? [...HAT_CROWN_PROFILE].reverse() : HAT_CROWN_PROFILE).map(([x, y]) => new THREE.Vector2(x, y)), RESOLUTION.hatCrown), straw, ow.crown.thinMeshUnits, ow.crown.thickMeshUnits); crown.scale.set(Z.crownScale ?? 1, Z.crownScaleY ?? 1, Z.crownScale ?? 1); hat.add(keep(crown));
    const brim = inked(new THREE.CylinderGeometry(Z.brimTopRadius, Z.brimBottomRadius, Z.brimThickness, RESOLUTION.hatBrim), straw, ow.brim.thinMeshUnits, ow.brim.thickMeshUnits); brim.position.y = Z.brimY; hat.add(keep(brim));
    const band = inked(new THREE.CylinderGeometry(Z.bandTopRadius, Z.bandBottomRadius, Z.bandHeight, RESOLUTION.hatBand, 1, true), toon(new THREE.Color(P.band), { side: THREE.DoubleSide }), ow.band.thinMeshUnits, ow.band.thickMeshUnits); band.position.y = Z.bandY; band.scale.set(Z.crownScale ?? 1, 1, Z.crownScale ?? 1); hat.add(keep(band));
    { const low = Z.brimY - Z.brimThickness / 2, liner = headLiner({ off: !!chop, faceOpen: P.linerFaceOpen, parent: hat, lowY: Z.hatY + low, rimRadius: Z.brimBottomRadius, toon, color: P.color, keep }); liner.position.y = low; }
    // secondary (AC-6 G10): the hat rocks about its pivot on the head, front edge up for a positive angle
    if (P.secondary) swing(P.secondary, th => { hat.rotation.x = Z.hatTiltRad - th; }, [hat]);
  },
  neckerchief: ({ D, attach, keep, toon, inked, O, swing }, P) => {
    const Z = P.sizes, ow = O.neckerchief;
    const nk = inked(new THREE.TorusGeometry(D.bodyR * Z.ringRadius, D.bodyR * Z.ringTube, ...RESOLUTION.kerchiefRing), toon(new THREE.Color(P.color)), ow.ring.thinMeshUnits, ow.ring.thickMeshUnits);
    nk.rotation.x = Math.PI / 2; nk.position.y = D.torsoH * Z.ringY; nk.scale.set(1, Z.ringSquashY, 1); attach.torso.add(keep(nk));
    const tri = inked(new THREE.ConeGeometry(D.bodyR * Z.tipRadius, D.bodyR * Z.tipHeight, RESOLUTION.kerchiefTip), toon(new THREE.Color(P.color)), ow.tip.thinMeshUnits, ow.tip.thickMeshUnits);
    tri.rotation.set(Math.PI + Z.tipTiltRad, 0, 0); tri.position.set(0, D.torsoH * Z.tipY, D.bodyR * Z.tipZ); tri.scale.z = Z.tipFlatten;
    if (!P.secondary) { attach.torso.add(keep(tri)); return; }
    // secondary (AC-6 G10): the tip hangs from a pivot at its top edge and swings out from the chest (a positive angle; range lo 0 is the chest)
    tri.updateMatrix(); const top = new THREE.Vector3(0, -D.bodyR * Z.tipHeight / 2, 0).applyMatrix4(tri.matrix);
    const piv = new THREE.Group(); piv.position.copy(top); tri.position.sub(top); piv.add(keep(tri)); attach.torso.add(piv);
    swing(P.secondary, th => { piv.rotation.x = -th; }, [tri]);
  },
  chestRig: ({ D, attach, prof, profR, keep, toon, inked, O }, P) => {
    const Z = P.sizes, ow = O.chestRig, k = D.H / D.refH;
    const y0 = D.torsoH * Z.bottomY, y1 = D.torsoH * Z.topY, vp = prof.filter(p => p.y >= y0 && p.y <= y1).map(p => new THREE.Vector2(p.x * Z.vestScale + Z.vestOutset * k, p.y));
    const vest = inked(new THREE.LatheGeometry(vp, RESOLUTION.vest, Z.vestArcStartRad, Z.vestArcSpanRad), toon(new THREE.Color(P.color), { side: THREE.DoubleSide }), ow.vest.thinMeshUnits, ow.vest.thickMeshUnits);
    vest.scale.z = D.bodyDepth; attach.torso.add(keep(vest));
    for (const s of [-1, 1]) {
      const crv = new THREE.CatmullRomCurve3([new THREE.Vector3(s * D.bodyR * Z.strapX, y1 - Z.strapDrop * k, D.bodyR * Z.strapZ * D.bodyDepth), new THREE.Vector3(s * D.bodyR * Z.strapApexX, D.torsoH * Z.strapApexY, 0), new THREE.Vector3(s * D.bodyR * Z.strapX, y1 - Z.strapDrop * k, -D.bodyR * Z.strapZ * D.bodyDepth)]);
      const st = inked(new THREE.TubeGeometry(crv, RESOLUTION.vestStrap[0], Z.strapTube * k, RESOLUTION.vestStrap[1]), toon(new THREE.Color(P.strap)), ow.strap.thinMeshUnits, ow.strap.thickMeshUnits); attach.torso.add(keep(st));
    }
    const ym = D.torsoH * Z.pouchRowY, rz = profR(ym) * D.bodyDepth;
    for (let i = 0; i < P.pouches; i++) {
      const x = (i - (P.pouches - 1) / 2) * Z.pouchSpacing * k;
      const pouch = inked(new RoundedBoxGeometry(Z.pouchWidth * k, Z.pouchHeight * k, Z.pouchDepth * k, RESOLUTION.pouchRound, Z.pouchRound * k), toon(new THREE.Color(P.pouchColor)), ow.pouch.thinMeshUnits, ow.pouch.thickMeshUnits);
      pouch.position.set(x, ym, Math.sqrt(Math.max(0, rz * rz - x * x)) + Z.pouchOutset * k); pouch.rotation.y = Math.atan2(x, rz) * Z.pouchTurn; attach.torso.add(keep(pouch));
      const flap = inked(new RoundedBoxGeometry(Z.flapWidth * k, Z.flapHeight * k, Z.flapDepth * k, RESOLUTION.flapRound, Z.flapRound * k), toon(new THREE.Color(P.color)), ow.flap.thinMeshUnits, ow.flap.thickMeshUnits);
      flap.position.copy(pouch.position).add(new THREE.Vector3(0, Z.flapY * k, Z.flapZ * k)); flap.rotation.y = pouch.rotation.y; attach.torso.add(keep(flap));
    }
  },
};

const HAIR = {
  ...HAIR_EXTRA,
  shell: ({ egg, keep, toon, inked, O, cover, press, hat }, H) => egg.add(keep(inked(hairGeo(H.sizes, cover, press, hat), toon(new THREE.Color(H.color), { side: THREE.DoubleSide }), O.hair.thinMeshUnits, O.hair.thickMeshUnits))),
};

const FEET = {
  boots: ({ D, scene, keep, toon, inked, O }, F) => {
    const Z = F.sizes, k = D.H / D.refH, g = new THREE.Group();
    const boot = inked(new THREE.SphereGeometry(1, ...RESOLUTION.boot), toon(new THREE.Color(F.color)), O.boots.thinMeshUnits, O.boots.thickMeshUnits);
    boot.scale.set(Z.bootHalfWidth * k, Z.bootHalfHeight * k, Z.bootHalfLength * k); boot.position.set(0, Z.bootY * k, Z.bootZ * k); g.add(boot);
    const sole = new THREE.Mesh(new RoundedBoxGeometry(Z.soleWidth * k, Z.soleHeight * k, Z.soleLength * k, 2, Z.soleRounding * k), toon(new THREE.Color(F.sole)));
    sole.position.set(0, Z.soleY * k, Z.soleZ * k); sole.castShadow = true; g.add(sole); scene.add(keep(g)); return g;
  },
};

export async function buildLook(rig, L, scene, { toon, inked, rules, faceLine }) {
  const D = rig.D, R = D.R, J = rig.J, O = rules.outline, SH = rules.shape;
  const parts = { meshes: [] };
  const keep = o => { o.traverse(m => { if (m.isMesh) parts.meshes.push(m); }); return o; };
  const k = D.H / D.refH;

  const prof = [], rows = RESOLUTION.torsoRows, T = SH.torso;
  for (let i = 0; i <= rows; i++) { const u = i / rows, y = -T.skirtBelowM * k + u * (D.torsoH + T.skirtBelowM * k);
    const s = Math.abs(2 * u - 1), rr = D.bodyR * Math.pow(1 - Math.pow(s, T.profileExponent), 1 / T.profileExponent) * (T.profileBase - T.profileTaper * u);
    prof.push(new THREE.Vector2(Math.max(rr, MIN_TORSO_RADIUS), y)); }
  const attach = rig.attach;
  const torso = inked(new THREE.LatheGeometry(prof, RESOLUTION.torsoRadial), toon(0xffffff, { map: costumeTexture(L) }), O.torso.thinMeshUnits, O.torso.thickMeshUnits);
  if (L.wear?.decals.some(D => D.zone === 'torso')) torso.userData.mesh.material.userData.wear = true;
  torso.rotation.y = TORSO_TURN; torso.scale.z = D.bodyDepth; attach.torso.add(keep(torso));
  const profR = y => { let best = prof[0]; for (const p of prof) if (Math.abs(p.y - y) < Math.abs(best.y - y)) best = p; return best.x; };

  const hu = new THREE.Group(); hu.scale.setScalar(R); J.headCenter.add(hu);
  const headEgg = new THREE.Group(); headEgg.scale.set(1, SH.head.eggScaleY, SH.head.eggScaleZ); hu.add(headEgg);
  const egg = new THREE.Group(); headEgg.add(egg);
  headEgg.add(keep(inked(new THREE.SphereGeometry(1, ...RESOLUTION.head), skinMat(toon, L), O.head.thinMeshUnits, O.head.thickMeshUnits)));
  const shell = SH.head.faceShellRadius;
  const faceGeo = new THREE.SphereGeometry(shell, ...RESOLUTION.head, 0, Math.PI, 0, Math.PI);
  { const p = faceGeo.attributes.position, uv = faceGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) / shell + 1) / 2, (p.getY(i) / shell + 1) / 2); }
  const faceMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const face = new THREE.Mesh(faceGeo, faceMat); face.renderOrder = 2; headEgg.add(face);
  const tails = [], updaters = [], loose = [];
  // Hook for pieces that follow the moving limbs: onUpdate(fn) is called as fn(rig, pose) every frame after the limbs are rebuilt (the piece disposes its own old geometry); addLoose(obj) adds a world-space object to the scene and to the subject's loose parts.
  const onUpdate = fn => { updaters.push(fn); }, addLoose = o => { scene.add(o); loose.push(o); return o; };
  // AC-6 G10: a piece with params.secondary registers swing(S, apply): every frame apply(angle, rig, pose) with the spring's angle (engine/secondary.js); body.hold freezes every swing at rest (the test's before frame)
  const secondary = [], swing = (S, apply, meshes = []) => { secondary.push({ step: makeSwing(S), apply, meshes, angle: 0 }); };
  const ctx = { wearOn: (mat, zone, color) => wearOn(L, mat, zone, color), D, R, J, egg, headEgg, faceLine, prof, profR, keep, tails, toon, inked, attach, scene, O, SH, onUpdate, addLoose, swing };
  // a piece that declares sizes.coverDeg (degrees from the crown pole) hides the hair below that line; Infinity when none does
  ctx.cover = Math.min(...L.pieces.map(P => (P.sizes?.coverDeg ?? Infinity) * DEG));
  // the hat-over-hair layering rule (look.hairPress, degrees): hair under the hat crown is pressed flat; null when no rule applies
  ctx.press = L.hairPress ? { lo: L.hairPress.lineDeg * DEG, ramp: L.hairPress.rampDeg * DEG, radius: L.hairPress.radius } : null;
  ctx.hat = L.hatLine || null;
  if (ctx.hat) ctx.cover = Infinity;   // hat chop: the hat's own rim is the cut, so the hair below the rim keeps its full extent (the coverDeg cap belongs to the press rule)   // AC-7 v6 hat chop: the hat's rim plane, hair above it is not built
  HAIR[L.hair.kind](ctx, L.hair);

  for (const P of L.pieces) PIECES[P.kind](P.material ? { ...ctx, toon: toonAs(toon, P.material) } : ctx, P);

  const limbMat = toon(new THREE.Color(L.limbs)), legMat = toon(new THREE.Color(L.legs ?? L.limbs));
  wearOn(L, legMat, 'legs', L.legs ?? L.limbs); wearOn(L, limbMat, 'arms', L.limbs);
  const limbs = [0, 1, 2, 3].map(i => { const m = new THREE.Mesh(new THREE.BufferGeometry(), i < 2 ? limbMat : legMat); m.castShadow = true; scene.add(m); return m; });
  const hands = [0, 1].map(() => { const h = inked(new THREE.SphereGeometry(D.handR, ...RESOLUTION.hand), toonAs(toon, L.hands.material)(new THREE.Color(L.hands.color)), O.hands.thinMeshUnits, O.hands.thickMeshUnits); scene.add(keep(h)); return h; });
  if (L.hands.fingerless) for (const h of hands) { const band = new THREE.Mesh(new THREE.TorusGeometry(D.handR * L.hands.sizes.bandRadius, D.handR * L.hands.sizes.bandTube, ...RESOLUTION.handBand), toon(new THREE.Color(L.hands.fingerless))); band.rotation.y = Math.PI / 2; band.position.x = 0; h.add(band); h.userData.band = band; }
  const feet = [0, 1].map(() => FEET[L.feet.kind](L.feet.material ? { ...ctx, toon: toonAs(toon, L.feet.material) } : ctx, L.feet));

  const man = await (await fetch(new URL(`../${L.faceDir}manifest.json`, import.meta.url))).json();
  const loader = new THREE.TextureLoader(), TX = {};
  await Promise.all(man.items.flatMap(it => ['', '_b'].map(sfx => new Promise(ok => loader.load(new URL(`../${L.faceDir}tex/${L.faceShape}/${it.code}${sfx}.png`, import.meta.url).href, t => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = RESOLUTION.anisotropy; TX[it.code + sfx] = t; ok(); }, undefined, () => ok())))));
  let faceKey = '';
  const setFace = (code, blink) => { const key = code + (blink && TX[code + '_b'] ? '_b' : ''); if (key !== faceKey) { faceMat.map = TX[key]; faceMat.needsUpdate = true; faceKey = key; } };
  setFace(L.defaultFace, false);

  function update(pose) {
    const C = rig.CV;
    ['arm_R', 'arm_L', 'leg_R', 'leg_L'].forEach((name, i) => { limbs[i].geometry.dispose(); limbs[i].geometry = new THREE.TubeGeometry(C[name], RESOLUTION.limbTube[0], i < 2 ? D.armR : D.legR, RESOLUTION.limbTube[1], false); });
    hands[0].position.copy(rig.P.wrist_R); hands[1].position.copy(rig.P.wrist_L);
    for (const h of hands) if (h.userData.band) h.userData.band.quaternion.copy(rig.J.hips.getWorldQuaternion(new THREE.Quaternion()));
    const sink = L.feet.sizes.ankleSink * k;
    feet.forEach((f, i) => { const a = i ? rig.P.ankle_L : rig.P.ankle_R; f.position.set(a.x, Math.max(0, a.y - sink), a.z); f.rotation.set(0, pose.footYaw?.[i] ?? pose.yaw, 0); });
    for (const fn of updaters) fn(rig, pose);
    for (const X of secondary) { const th = X.step(pose, out.hold); if (th !== X.angle || th !== 0) X.apply(th, rig, pose); X.angle = th; }
    for (const { piv, s, restPitch, restSplay } of tails) piv.rotation.set(restPitch + (pose.tail?.[0] || 0), 0, s * restSplay + (pose.tail?.[1] || 0) * s);
  }
  parts.loose = [...limbs, ...hands, ...feet, ...loose];
  const out = { setFace, update, face, dress: egg, parts, tails, secondary, hold: false };
  return out;
}
