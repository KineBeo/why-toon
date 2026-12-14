import * as THREE from 'three';

export function makeToon(look) {
  const INK = new THREE.Color(look.ink.color);
  const KEY = { value: new THREE.Vector3(...look.ink.keyDirection).normalize() };
  const glslFloat = v => (Number.isInteger(v) ? v.toFixed(1) : String(v));
  const [litFrom, litTo] = look.ink.litEdge.map(glslFloat);

  const ramps = {};
  function ramp(kind) {
    if (ramps[kind]) return ramps[kind];
    const st = look.ramps[kind];
    const d = new Uint8Array(st.flatMap(c => [...c.map(v => Math.min(255, v * 255)), 255]));
    const t = new THREE.DataTexture(d, st.length, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return (ramps[kind] = t);
  }

  function toon(color, o = {}, kind = 'cloth') {
    const m = new THREE.MeshToonMaterial({ color, gradientMap: ramp(kind), ...o });
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('return vec3( texture2D( gradientMap, coord ).r );', 'return texture2D( gradientMap, coord ).rgb;'); };
    m.customProgramCacheKey = () => 'ctoon' + kind;
    return m;
  }

  const inkCache = new Map();
  function inkMat(thinMeshUnits, thickMeshUnits, o = {}) {
    const key = `${thinMeshUnits}_${thickMeshUnits}_${o.alphaMap ? 'a' : ''}`;
    if (inkCache.has(key) && !o.alphaMap) return inkCache.get(key);
    const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, ...o });
    m.onBeforeCompile = s => {
      s.uniforms.uThin = { value: thinMeshUnits }; s.uniforms.uThick = { value: thickMeshUnits }; s.uniforms.uL = KEY;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uThin, uThick; uniform vec3 uL;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 wn = normalize(mat3(modelMatrix) * normal);
        float lit = smoothstep(${litFrom}, ${litTo}, dot(wn, uL));
        transformed += normal * mix(uThick, uThin, lit);`);
    };
    // AC-7 G25: the outline widths are uniforms (set per material in onBeforeCompile), so they stay out of the program key: equal shader text shares one compiled
    // program across rebuilds; only the alpha-map variant changes the shader. The old key carried the widths and compiled a new program for each new width.
    m.customProgramCacheKey = () => 'cink' + (o.alphaMap ? 'a' : '');
    m.userData.ink = true;
    inkCache.set(key, m); return m;
  }

  function inked(geo, mat, thinMeshUnits, thickMeshUnits, hullOpts = {}) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true;
    const h = new THREE.Mesh(geo, inkMat(thinMeshUnits, thickMeshUnits, hullOpts)); h.castShadow = false;
    g.add(m, h); g.userData.mesh = m; g.userData.hull = h;
    return g;
  }
  const car = makeCarLook({ ramp, KEY, litFrom, litTo, INK });
  toon.car = car;
  return { INK, KEY, toon, inkMat, inked, car };
}

const CAR_KINDS = ['trim', 'glass', 'gap', 'lampFront', 'lampRear', 'open'];
const CAR_PLANES = ['side', 'top', 'front', 'rear'];
const CAR_ROLES = { skin: { cut: ['glass', 'gap', 'open'] }, door: { cut: ['glass', 'gap', 'open'] }, glass: { keep: ['glass'] }, gutter: { keep: ['gap'] }, tub: {}, hull: { cut: ['glass', 'open'] } };
const kindId = k => CAR_KINDS.indexOf(k) + 1;
const planeId = p => CAR_PLANES.indexOf(p);

export function packCarFeatures(F, sizes) {
  const NR = sizes.regions, NP = sizes.pts, NS = sizes.strokes;
  const regPts = Array.from({ length: NR * NP }, () => new THREE.Vector2()), regInfo = Array.from({ length: NR }, () => new THREE.Vector4()), regGrow = new Array(NR).fill(0);
  F.regions.forEach((r, i) => { r.value.forEach((p, j) => regPts[i * NP + j].set(...p)); regInfo[i].set(kindId(r.kind), planeId(r.plane), r.value.length, r.minNormal.value); regGrow[i] = r.growM?.value ?? 0; });
  const segs = F.strokes.flatMap(s => s.value.slice(1).map((b, i) => ({ a: s.value[i], b, s })));
  const strA = Array.from({ length: NS }, () => new THREE.Vector2()), strB = Array.from({ length: NS }, () => new THREE.Vector2()), strInfo = Array.from({ length: NS }, () => new THREE.Vector4());
  segs.forEach((g, i) => { strA[i].set(...g.a); strB[i].set(...g.b); strInfo[i].set(kindId(g.s.kind), planeId(g.s.plane), g.s.widthM.value / 2, g.s.minNormal.value); });
  const door = Array.from({ length: NP }, () => new THREE.Vector2()); F.door.value.forEach((p, j) => door[j].set(...p));
  if (F.regions.length > NR || segs.length > NS || [...F.regions, F.door].some(r => r.value.length > NP)) throw new Error(`car features overflow the shader arrays (${F.regions.length}/${NR} regions, ${segs.length}/${NS} stroke segments, ${NP} points)`);
  return { sizes, uniforms: { uRegPts: { value: regPts }, uRegInfo: { value: regInfo }, uRegGrow: { value: regGrow }, uRegN: { value: F.regions.length }, uStrA: { value: strA }, uStrB: { value: strB }, uStrInfo: { value: strInfo }, uStrN: { value: segs.length },
    uDoor: { value: door }, uDoorN: { value: F.door.value.length }, uDoorMinN: { value: F.door.minNormal.value } } };
}

function makeCarLook({ ramp, KEY, litFrom, litTo, INK }) {
  const defines = P => `#define CAR_NR ${P.sizes.regions}\n#define CAR_NP ${P.sizes.pts}\n#define CAR_NS ${P.sizes.strokes}\n` + CAR_KINDS.map(k => `#define K_${k.toUpperCase()} ${kindId(k)}.0\n`).join('');
  const featureDecl = `
    uniform vec2 uRegPts[CAR_NR * CAR_NP]; uniform vec4 uRegInfo[CAR_NR]; uniform float uRegGrow[CAR_NR]; uniform int uRegN;
    uniform vec2 uStrA[CAR_NS]; uniform vec2 uStrB[CAR_NS]; uniform vec4 uStrInfo[CAR_NS]; uniform int uStrN;
    uniform vec2 uDoor[CAR_NP]; uniform int uDoorN; uniform float uDoorMinN, uDoorMode, uMinPx, uGapPx, uGapGrow, uDilatePx;
    varying vec3 vCarPos; varying vec3 vCarNor;
    vec2 carQ(float pl, vec3 p) { return pl < 0.5 ? vec2(p.z, p.y) : pl < 1.5 ? vec2(p.z, abs(p.x)) : vec2(abs(p.x), p.y); }
    float carN(float pl, vec3 n) { return pl < 0.5 ? abs(n.x) : pl < 1.5 ? n.y : pl < 2.5 ? n.z : -n.z; }
    float carMpp(float pl, vec3 dP) { return pl < 0.5 ? 0.5 * (dP.z + dP.y) : pl < 1.5 ? 0.5 * (dP.z + dP.x) : 0.5 * (dP.x + dP.y); }
    float carSdPoly(int base, int count, vec2 q, bool door) {
      vec2 v0 = door ? uDoor[0] : uRegPts[base]; float d = dot(q - v0, q - v0), s = 1.0;
      for (int i = 0; i < CAR_NP; i++) { if (i >= count) break; int j = i == 0 ? count - 1 : i - 1;
        vec2 vi = door ? uDoor[i] : uRegPts[base + i], vj = door ? uDoor[j] : uRegPts[base + j], e = vj - vi, w = q - vi;
        vec2 b = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0); d = min(d, dot(b, b));
        bvec3 c = bvec3(q.y >= vi.y, q.y < vj.y, e.x * w.y > e.y * w.x); if (all(c) || all(not(c))) s = -s; }
      return s * sqrt(d); }
    float carDoor() { if (uDoorN == 0) return 1.0; vec3 n = normalize(vCarNor); if (carN(0.0, n) < uDoorMinN) return 1.0; return carSdPoly(0, uDoorN, carQ(0.0, vCarPos), true); }
    float carKind() {
      vec3 n = normalize(vCarNor), dP = fwidth(vCarPos); float kind = 0.0;
      for (int i = 0; i < CAR_NR; i++) { if (i >= uRegN) break; vec4 I = uRegInfo[i]; if (carN(I.y, n) < I.w) continue;
        vec2 q = carQ(I.y, vCarPos); float d = carSdPoly(i * CAR_NP, int(I.z), q, false);
        d -= uRegGrow[i];
        if (I.x == K_LAMPFRONT || I.x == K_LAMPREAR) d -= uDilatePx * carMpp(I.y, dP);
        if (d < 0.0) kind = I.x; }
      for (int i = 0; i < CAR_NS; i++) { if (i >= uStrN) break; vec4 I = uStrInfo[i]; if (carN(I.y, n) < I.w) continue;
        vec2 q = carQ(I.y, vCarPos), a = uStrA[i], e = uStrB[i] - a; float t = clamp(dot(q - a, e) / dot(e, e), 0.0, 1.0); float d = length(q - a - e * t);
        float mpp = carMpp(I.y, dP), hw = I.z;
        hw = I.x == K_GAP ? max(hw, 0.5 * uGapPx * mpp) * uGapGrow : max(hw, 0.5 * uMinPx * mpp);
        if (d < hw) kind = I.x; }
      return kind; }`;
  const cutGLSL = role => { const R = CAR_ROLES[role];
    const keep = R.keep ? `if (${R.keep.map(k => `gKind != K_${k.toUpperCase()}`).join(' && ')}) discard;` : '';
    const cut = R.cut ? `if (${R.cut.map(k => `gKind == K_${k.toUpperCase()}`).join(' || ')}) discard;` : '';
    return `float gKind = carKind(); ${keep} ${cut} float gDoor = carDoor(); if (uDoorMode > 0.5 && uDoorMode < 1.5 && gDoor < 0.0) discard; if (uDoorMode > 1.5 && gDoor > 0.0) discard;`; };
  const featureUniforms = (P, M, doorMode, role) => ({ ...P.uniforms, uDoorMode: { value: doorMode }, uMinPx: { value: M.minPx }, uGapPx: { value: M.gapPx }, uGapGrow: { value: role === 'gutter' ? M.gutter.grow : 1 }, uDilatePx: { value: M.emissive.dilatePx } });
  const vertexPass = s => s.replace('#include <common>', '#include <common>\nvarying vec3 vCarPos; varying vec3 vCarNor;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarPos = position; vCarNor = normal;');
  const rgbRamp = s => s.replace('return vec3( texture2D( gradientMap, coord ).r );', 'return texture2D( gradientMap, coord ).rgb;');

  function surface({ role, color, P, M, doorMode = 0, glass = false, kind = 'cloth', side = THREE.FrontSide }) {
    const C = M.clearcoat, col = new THREE.Color(color);
    const m = new THREE.MeshToonMaterial({ color: col, gradientMap: ramp(kind), side, ...(glass ? { transparent: true, opacity: M.glass.opacity, depthWrite: false, side: THREE.DoubleSide } : {}) });
    const U = { ...featureUniforms(P, M, doorMode, role), uL: KEY, uTrim: { value: new THREE.Color(M.colors.trim) }, uLampF: { value: new THREE.Color(M.colors.lampFront) }, uLampR: { value: new THREE.Color(M.colors.lampRear) },
      uClear: { value: C.on && role !== 'gutter' && role !== 'tub' && !glass ? 1 : 0 }, uLo: { value: C.lo }, uHi: { value: C.hi }, uGraze: { value: C.grazingNdv }, uStrips: { value: C.stripsDeg.map(s => new THREE.Vector2(...s)) }, uStripC: { value: new THREE.Color(C.stripColor) },
      uFlake: { value: glass || role === 'gutter' || role === 'tub' ? 0 : M.flake.amount }, uFlakeCell: { value: M.flake.cellM }, uFlakeD: { value: M.flake.density }, uFlopDark: { value: glass ? 1 : M.flop.dark }, uFlopPow: { value: M.flop.power },
      uShadeC: { value: new THREE.Color(M.shade.color) }, uShadeMix: { value: M.shade.mix }, uShadeFrom: { value: M.shade.from }, uShadeTo: { value: M.shade.to }, uGlassBand: { value: new THREE.Vector2(...M.glass.bandDeg) }, uGlassBandAmt: { value: M.glass.band }, uGlassFlat: { value: M.glass.flat },
      uRimC: { value: new THREE.Color(M.rim.color) }, uRimAmt: { value: role === 'gutter' || role === 'tub' ? 0 : M.rim.amount }, uRimT: { value: M.rim.threshold }, uRimBase: { value: M.rim.base }, uRimBehind: { value: M.rim.behind }, uEmF: { value: M.emissive.front }, uEmR: { value: M.emissive.rear } };
    m.userData.car = { role, uniforms: U };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = vertexPass(s.vertexShader);
      s.fragmentShader = defines(P) + rgbRamp(s.fragmentShader)
        .replace('#include <common>', `#include <common>
        ${featureDecl}
        uniform vec3 uL, uTrim, uLampF, uLampR, uStripC, uRimC, uShadeC; uniform vec2 uStrips[${C.stripsDeg.length}]; uniform vec2 uGlassBand;
        uniform float uShadeMix, uShadeFrom, uShadeTo, uGlassBandAmt, uGlassFlat;
        uniform float uClear, uLo, uHi, uGraze, uFlake, uFlakeCell, uFlakeD, uFlopDark, uFlopPow, uRimAmt, uRimT, uRimBase, uRimBehind, uEmF, uEmR;
        float carHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        ${cutGLSL(role)}
        if (gKind == K_TRIM) diffuseColor.rgb = uTrim;`)
        .replace('#include <opaque_fragment>', `
        { vec3 Vv = normalize(vViewPosition), Nn = normalize(normal); float ndv = clamp(dot(Nn, Vv), 0.0, 1.0);
          const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
          bool paint = gKind == 0.0;
          vec3 Rw = inverseTransformDirection(reflect(-Vv, Nn), viewMatrix); float el = degrees(asin(clamp(Rw.y, -1.0, 1.0))), aa = max(fwidth(el), 1e-4), band = 0.0;
          ${glass ? `outgoingLight = diffuseColor.rgb * uGlassFlat;
          band = clamp((el - uGlassBand.x) / aa + 0.5, 0.0, 1.0) * clamp((uGlassBand.y - el) / aa + 0.5, 0.0, 1.0);
          outgoingLight += uStripC * band * uGlassBandAmt;` : `
          float shK = dot(reflectedLight.indirectDiffuse, LUM) / max(dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, LUM), 1e-4);
          if (paint) { float l = dot(outgoingLight, LUM); outgoingLight = mix(outgoingLight, uShadeC * (l / max(dot(uShadeC, LUM), 1e-4)), uShadeMix * smoothstep(uShadeFrom, uShadeTo, shK)); }
          if (paint) { outgoingLight *= mix(uFlopDark, 1.0, pow(ndv, uFlopPow)); outgoingLight *= 1.0 + uFlake * step(1.0 - uFlakeD, carHash(floor(vCarPos / uFlakeCell))); }
          for (int i = 0; i < ${C.stripsDeg.length}; i++) band = max(band, clamp((el - uStrips[i].x) / aa + 0.5, 0.0, 1.0) * clamp((uStrips[i].y - el) / aa + 0.5, 0.0, 1.0));
          if (paint) outgoingLight += uStripC * band * (ndv < uGraze ? uHi : uLo) * uClear;`}
          vec3 Lv = normalize((viewMatrix * vec4(uL, 0.0)).xyz); float behind = max(dot(-Vv, Lv), 0.0);
          if (paint) outgoingLight += uRimC * diffuseColor.rgb * uRimAmt * step(uRimT, pow(1.0 - ndv, 2.0) * (uRimBase + uRimBehind * behind));
          if (gKind == K_LAMPFRONT) outgoingLight = uLampF * uEmF;
          if (gKind == K_LAMPREAR) outgoingLight = uLampR * uEmR; }
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `car-${role}-${glass}-${doorMode}`;
    return m;
  }

  function metal({ color, M, rimR = 0 }) {
    const m = new THREE.MeshToonMaterial({ color: new THREE.Color(color), gradientMap: ramp('cloth') }), A = M.metal;
    const U = { uL: KEY, uRimR: { value: rimR }, uArc: { value: new THREE.Vector3(...A.arcBand, A.arcCos) }, uArcAmt: { value: A.arc } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRimP; varying vec3 vRimL; uniform vec3 uL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRimP = position; vRimL = transpose(mat3(modelMatrix)) * uL;');
      s.fragmentShader = rgbRamp(s.fragmentShader).replace('#include <common>', '#include <common>\nvarying vec3 vRimP; varying vec3 vRimL; uniform float uRimR, uArcAmt; uniform vec3 uArc;')
        .replace('#include <opaque_fragment>', `{ float r = length(vRimP.yz) / max(uRimR, 1e-4), c = dot(normalize(vRimP.yz + 1e-6), normalize(vRimL.yz + 1e-6));
          outgoingLight += vec3(uArcAmt) * step(1e-4, uRimR) * step(uArc.x, r) * step(r, uArc.y) * step(uArc.z, c); }
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'car-metal2';
    return m;
  }

  function hull({ thin, thick, P, M, doorMode = 0 }) {
    const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
    const U = { ...featureUniforms(P, M, doorMode, 'hull'), uThin: { value: thin }, uThick: { value: thick }, uL: KEY };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = vertexPass(s.vertexShader).replace('#include <common>', '#include <common>\nuniform float uThin, uThick; uniform vec3 uL;')
        .replace('vCarPos = position; vCarNor = normal;', `vCarPos = position; vCarNor = normal;
        vec3 wn = normalize(mat3(modelMatrix) * normal); float lit = smoothstep(${litFrom}, ${litTo}, dot(wn, uL)); transformed += normal * mix(uThick, uThin, lit);`);
      s.fragmentShader = defines(P) + s.fragmentShader.replace('#include <common>', `#include <common>\n${featureDecl}`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${cutGLSL('hull')}`);
    };
    m.customProgramCacheKey = () => `car-hull-${thin}-${thick}-${doorMode}`;
    m.userData.ink = true;
    return m;
  }

  function contact({ M, size }) {
    const C = M.contact, N = C.texPx, d = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = Math.abs((i + 0.5) / N * 2 - 1), v = Math.abs((j + 0.5) / N * 2 - 1), e = Math.max(u, v), a = Math.pow(Math.max(0, 1 - e), C.falloff) ;
      d.set([0, 0, 0, Math.round(a * C.darkness * 255)], (j * N + i) * 4);
    }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
    mesh.rotation.x = -Math.PI / 2; mesh.position.y = C.lift; mesh.renderOrder = -1; mesh.name = 'contact shadow';
    return mesh;
  }

  function finish({ color, F, on, E, M, P, kind = 'cloth' }) {
    const glass = F.type === 'glass', lamp = F.type === 'lamp', R = M.rim;
    const m = new THREE.MeshToonMaterial({ color: new THREE.Color(color), gradientMap: ramp(kind), ...(glass ? { transparent: true, opacity: F.opacity, depthWrite: false, side: THREE.DoubleSide } : {}) });
    const U = { uL: KEY, uSpecPow: { value: 2 / (F.roughness * F.roughness) - 2 }, uSpecAmt: { value: on.material ? F.spec : 0 }, uSpecCut: { value: E.specCut }, uSpecC: { value: new THREE.Color(E.specColor) },
      uFresAmt: { value: on.material ? F.fresnel : 0 }, uFresC: { value: new THREE.Color(E.fresnelColor) }, uFresPow: { value: E.fresnelPow }, uFresCut: { value: E.fresnelCut },
      uEnvAmt: { value: on.reflection ? F.env : 0 }, uEnvFacing: { value: E.envFacing }, uHorBoost: { value: E.horizonBoost }, uPxC: { value: new THREE.Vector3(...P.centre) }, uPxH: { value: new THREE.Vector3(...P.half) }, uPxK: { value: F.proxy === false ? 0 : P.smooth }, uSky: { value: new THREE.Color(E.sky) }, uRoad: { value: new THREE.Color(E.road) }, uHorC: { value: new THREE.Color(E.horizon) }, uHor: { value: new THREE.Vector2(...E.horizonDeg) },
      uRimC: { value: new THREE.Color(R.color) }, uRimAmt: { value: on.light ? R.amount * F.rim : 0 }, uRimT: { value: R.threshold }, uRimBase: { value: R.base }, uRimBehind: { value: R.behind },
      uFlat: { value: glass ? F.flat : 0 }, uEm: { value: lamp && on.material ? F.emissive : 0 } };
    m.userData.car = { role: `finish-${F.type}`, uniforms: U };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFinN; uniform vec3 uPxC, uPxH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 pq = (position - uPxC) / (uPxH * uPxH); vFinN = normalize(normalMatrix * pq);');
      s.fragmentShader = rgbRamp(s.fragmentShader)
        .replace('#include <common>', `#include <common>
        varying vec3 vFinN; uniform float uPxK;
        uniform vec3 uL, uFresC, uSpecC, uSky, uRoad, uHorC, uRimC; uniform vec2 uHor;
        uniform float uHorBoost, uEnvFacing, uSpecPow, uSpecAmt, uSpecCut, uFresAmt, uFresPow, uFresCut, uEnvAmt, uRimAmt, uRimT, uRimBase, uRimBehind, uFlat, uEm;`)
        .replace('#include <opaque_fragment>', `
        { vec3 Vv = normalize(vViewPosition), Nn = normalize(normal); float ndv = clamp(dot(Nn, Vv), 0.0, 1.0);
          const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
          vec3 Lv = normalize((viewMatrix * vec4(uL, 0.0)).xyz), Hv = normalize(Lv + Vv);
          if (uFlat > 0.0) outgoingLight = diffuseColor.rgb * uFlat;
          float direct = step(1e-3, dot(reflectedLight.directDiffuse + reflectedLight.directSpecular, LUM));
          vec3 Nb = normalize(mix(Nn, normalize(vFinN), uPxK)); float fr = step(uFresCut, pow(1.0 - ndv, uFresPow));
          outgoingLight = mix(outgoingLight, uFresC, uFresAmt * fr);
          outgoingLight = mix(outgoingLight, uSpecC, uSpecAmt * direct * step(uSpecCut, pow(max(dot(Nn, Hv), 0.0), uSpecPow)));
          vec3 Rw = inverseTransformDirection(reflect(-Vv, Nb), viewMatrix); float el = degrees(asin(clamp(Rw.y, -1.0, 1.0)));
          float hz = step(abs(el - uHor.x), uHor.y); vec3 env = mix(el > uHor.x ? uSky : uRoad, uHorC, hz);
          outgoingLight = mix(outgoingLight, env, min(1.0, uEnvAmt * mix(mix(uEnvFacing, 1.0, fr), uHorBoost, hz)));
          float behind = max(dot(-Vv, Lv), 0.0);
          outgoingLight += uRimC * diffuseColor.rgb * uRimAmt * step(uRimT, pow(1.0 - ndv, 2.0) * (uRimBase + uRimBehind * behind));
          if (uEm > 0.0) outgoingLight = diffuseColor.rgb * uEm; }
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `car-finish-${glass}`;
    return m;
  }

  return { surface, metal, hull, contact, finish, pack: packCarFeatures, kinds: CAR_KINDS, planes: CAR_PLANES };
}
