import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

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

function hairGeo() {
  const NP = RESOLUTION.hairAround, NT = RESOLUTION.hairOut, pos = [], idx = [], deg = Math.PI / 180;
  const g = (x, m, s) => Math.exp(-(((x - m) / s) ** 2));
  const edge = ph => { const back = (1 - Math.cos(ph)) / 2; let t = 40 + 72 * Math.pow(back, 0.9);
    t += 11 * g(ph, -0.4, 0.2) + 7 * g(ph, -0.1, 0.15) + 4 * g(ph, 0.2, 0.14) - 3 * g(ph, 0.55, 0.25); return t * deg; };
  for (let i = 0; i <= NP; i++) { const ph = -Math.PI + 2 * Math.PI * i / NP, tm = edge(ph);
    for (let j = 0; j <= NT; j++) { const u = j / NT, th = tm * u;
      const r = 1.0 + 0.085 * (1 - u ** 2.6) + 0.018 * Math.sin(5 * ph + 0.7) * Math.sin(Math.PI * u) + 0.012;
      pos.push(r * Math.sin(th) * Math.sin(ph), r * Math.cos(th), r * Math.sin(th) * Math.cos(ph)); } }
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
  }));
}

const PIECES = {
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
  strawHat: ({ egg, keep, toon, inked, O }, P) => {
    const Z = P.sizes, ow = O.strawHat;
    const hat = new THREE.Group(); hat.position.set(0, Z.hatY, Z.hatZ); hat.rotation.x = Z.hatTiltRad; egg.add(hat);
    const straw = toon(new THREE.Color(P.color));
    const crown = inked(new THREE.LatheGeometry(HAT_CROWN_PROFILE.map(([x, y]) => new THREE.Vector2(x, y)), RESOLUTION.hatCrown), straw, ow.crown.thinMeshUnits, ow.crown.thickMeshUnits); hat.add(keep(crown));
    const brim = inked(new THREE.CylinderGeometry(Z.brimTopRadius, Z.brimBottomRadius, Z.brimThickness, RESOLUTION.hatBrim), straw, ow.brim.thinMeshUnits, ow.brim.thickMeshUnits); brim.position.y = Z.brimY; hat.add(keep(brim));
    const band = inked(new THREE.CylinderGeometry(Z.bandTopRadius, Z.bandBottomRadius, Z.bandHeight, RESOLUTION.hatBand, 1, true), toon(new THREE.Color(P.band), { side: THREE.DoubleSide }), ow.band.thinMeshUnits, ow.band.thickMeshUnits); band.position.y = Z.bandY; hat.add(keep(band));
  },
  neckerchief: ({ D, attach, keep, toon, inked, O }, P) => {
    const Z = P.sizes, ow = O.neckerchief;
    const nk = inked(new THREE.TorusGeometry(D.bodyR * Z.ringRadius, D.bodyR * Z.ringTube, ...RESOLUTION.kerchiefRing), toon(new THREE.Color(P.color)), ow.ring.thinMeshUnits, ow.ring.thickMeshUnits);
    nk.rotation.x = Math.PI / 2; nk.position.y = D.torsoH * Z.ringY; nk.scale.set(1, Z.ringSquashY, 1); attach.torso.add(keep(nk));
    const tri = inked(new THREE.ConeGeometry(D.bodyR * Z.tipRadius, D.bodyR * Z.tipHeight, RESOLUTION.kerchiefTip), toon(new THREE.Color(P.color)), ow.tip.thinMeshUnits, ow.tip.thickMeshUnits);
    tri.rotation.set(Math.PI + Z.tipTiltRad, 0, 0); tri.position.set(0, D.torsoH * Z.tipY, D.bodyR * Z.tipZ); tri.scale.z = Z.tipFlatten; attach.torso.add(keep(tri));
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
  shell: ({ egg, keep, toon, inked, O }, H) => egg.add(keep(inked(hairGeo(), toon(new THREE.Color(H.color), { side: THREE.DoubleSide }), O.hair.thinMeshUnits, O.hair.thickMeshUnits))),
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

export async function buildLook(rig, L, scene, { toon, inked, rules }) {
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
  torso.rotation.y = TORSO_TURN; torso.scale.z = D.bodyDepth; attach.torso.add(keep(torso));
  const profR = y => { let best = prof[0]; for (const p of prof) if (Math.abs(p.y - y) < Math.abs(best.y - y)) best = p; return best.x; };

  const hu = new THREE.Group(); hu.scale.setScalar(R); J.headCenter.add(hu);
  const egg = new THREE.Group(); egg.scale.set(1, SH.head.eggScaleY, SH.head.eggScaleZ); hu.add(egg);
  egg.add(keep(inked(new THREE.SphereGeometry(1, ...RESOLUTION.head), toon(new THREE.Color(L.skin), {}, 'head'), O.head.thinMeshUnits, O.head.thickMeshUnits)));
  const shell = SH.head.faceShellRadius;
  const faceGeo = new THREE.SphereGeometry(shell, ...RESOLUTION.head, 0, Math.PI, 0, Math.PI);
  { const p = faceGeo.attributes.position, uv = faceGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) / shell + 1) / 2, (p.getY(i) / shell + 1) / 2); }
  const faceMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const face = new THREE.Mesh(faceGeo, faceMat); face.renderOrder = 2; egg.add(face);
  const tails = [], ctx = { D, R, J, egg, prof, profR, keep, tails, toon, inked, attach, scene, O };
  HAIR[L.hair.kind](ctx, L.hair);

  for (const P of L.pieces) PIECES[P.kind](ctx, P);

  const limbMat = toon(new THREE.Color(L.limbs));
  const limbs = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.BufferGeometry(), limbMat); m.castShadow = true; scene.add(m); return m; });
  const hands = [0, 1].map(() => { const h = inked(new THREE.SphereGeometry(D.handR, ...RESOLUTION.hand), toon(new THREE.Color(L.hands.color)), O.hands.thinMeshUnits, O.hands.thickMeshUnits); scene.add(keep(h)); return h; });
  if (L.hands.fingerless) for (const h of hands) { const band = new THREE.Mesh(new THREE.TorusGeometry(D.handR * L.hands.sizes.bandRadius, D.handR * L.hands.sizes.bandTube, ...RESOLUTION.handBand), toon(new THREE.Color(L.hands.fingerless))); band.rotation.y = Math.PI / 2; band.position.x = 0; h.add(band); h.userData.band = band; }
  const feet = [0, 1].map(() => FEET[L.feet.kind](ctx, L.feet));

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
    for (const { piv, s, restPitch, restSplay } of tails) piv.rotation.set(restPitch + (pose.tail?.[0] || 0), 0, s * restSplay + (pose.tail?.[1] || 0) * s);
  }
  parts.loose = [...limbs, ...hands, ...feet];
  return { setFace, update, face, parts, tails };
}
