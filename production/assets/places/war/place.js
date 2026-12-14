// places/war/place.js — CONTENT for one place: a Spitfire Mk I at dawn readiness in its sandbag blast pen, a Kent fighter
// airfield, August 1940 (REF.md). Aircraft, pens, dressing. Built with the craft kit (env.kit) and the engine's look
// (env.look); light, camera, sky, fog, post and the checks belong to the engine. Sizes come from spec.json (cm, each a REF.md row).
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp, seg, ss, hash, TAU } from '/core/lib.js';

export async function build(env) {
  const { THREE, kit: K, rng, spec, scene } = env, { toon, triplanar, inked } = env.look, S = spec.sizes, m = env.m;
  const { sph, ell, rcone, rbox, smin, smax, noise, netsBudget, surfaceNets, paintVerts, canvas, texOf, normalFrom, planks, brushwork, boxUV, lathe, extrude, css, VK } = K;
  const HERO = env.hero, SUN = env.sun.dir;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const VKC = new THREE.Color().setRGB(VK, VK, VK, THREE.SRGBColorSpace);
  const vcMat = (key, o = {}, x = {}) => toon(VKC, { vertexColors: true, ...o }, null, key, x);
  const put = (o, x = 0, y = 0, z = 0, parent = scene) => { o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const R = rng(19400815);

  // ———————————————————————————————— the Spitfire Mk I, sculpted in its own level frame (z forward, thrust line y = 0)
  const LEN = m(S.length.cm), B = m(S.span.cm) / 2, C0 = m(S.rootChord.cm), PROP_R = m(S.prop.cm) / 2, TRACK = m(S.track.cm);
  const Z_NOSE = 2.95, Z_TAIL = Z_NOSE - LEN, THETA = .175, LIFT = m(S.height.cm) - PROP_R - Z_NOSE * Math.sin(THETA);   // thrust line over the wheels
  // fuselage stations: z, half width, top, bottom (oval sections; the spine rises behind the cockpit, the aft fuselage holds the 49 in roundel)
  const ST = [[2.48, .27, .28, -.30], [2.0, .37, .40, -.46], [1.2, .41, .45, -.58], [.4, .43, .48, -.70], [-.6, .43, .50, -.74], [-1.5, .40, .66, -.72],
    [-2.4, .35, .62, -.68], [-3.3, .30, .57, -.65], [-4.3, .20, .44, -.44], [-5.3, .11, .33, -.22], [Z_TAIL, .025, .22, -.02]];
  const cr = (a, b, c, d, t) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  const prof = z => { z = Math.min(ST[0][0], Math.max(Z_TAIL, z)); let i = 0; while (i < ST.length - 2 && z < ST[i + 1][0]) i++;
    const t = (ST[i][0] - z) / (ST[i][0] - ST[i + 1][0]), A = ST[Math.max(0, i - 1)], Bq = ST[i], C = ST[i + 1], D = ST[Math.min(ST.length - 1, i + 2)];
    return [1, 2, 3].map(k => cr(A[k], Bq[k], C[k], D[k], t)); };
  const COCKPIT = [0, .52, -.35], COCK_H = [.26, .14, .5];
  const fusF = p => { const [w, top, bot] = prof(p.z), yc = (top + bot) / 2, hh = (top - bot) / 2;
    let d = (Math.hypot(p.x / w, (p.y - yc) / hh) - 1) * Math.min(w, hh); d = Math.max(d, p.z - ST[0][0], Z_TAIL - p.z);
    if (p.z > .9 && Math.abs(p.y - .12) < .12) for (const s of [-1, 1]) for (let k = 0; k < 6; k++) d = smin(d, rbox(p, [s * (.37 - k * .004), .12, 2.05 - k * .17], [.045, .03, .05], .015), .02);   // exhaust stubs
    if (p.y < -.25 && p.z > .7) d = smin(d, rbox(p, [0, -.47, 1.4], [.16, .1, .5], .06), .08);                                                                     // carburettor intake
    return smax(d, -rbox(p, COCKPIT, COCK_H, .06), .03); };                                                                           // the open cockpit
  const thick = (u, tr, c) => 5 * tr * c * (.2969 * Math.sqrt(u) - .126 * u - .3516 * u * u + .2843 * u ** 3 - .1015 * u ** 4);
  const Z_REF = .75 - .3 * C0, DIH = Math.tan(.105);
  const wingY = s => -.62 + s * DIH;
  const chordAt = s => Math.max(.06, C0 * Math.sqrt(Math.max(0, 1 - (s / B) ** 2)));
  // the elliptical wing: NACA 2200-like section, 13 % at the root to 9.4 % at the tip, 6° dihedral
  const wingF = p => { const s = Math.min(Math.abs(p.x), B), c = chordAt(s), LE = Z_REF + .3 * c, TE = Z_REF - .7 * c, u = Math.min(1, Math.max(0, (LE - p.z) / c));
    const th = Math.max(.004, thick(u, lerp(.13, .094, s / B), c));
    return Math.max(Math.abs(p.y - wingY(s)) - th, Math.max(p.z - LE, TE - p.z), Math.abs(p.x) - B); };
  const TB = 1.6, TC = 1.05, TZ = -5.0;
  const tailF = p => { const s = Math.min(Math.abs(p.x), TB), c = Math.max(.05, TC * Math.sqrt(Math.max(0, 1 - (s / TB) ** 2))), LE = TZ + .35 * c, TE = TZ - .65 * c, u = Math.min(1, Math.max(0, (LE - p.z) / c));
    return Math.max(Math.abs(p.y - .08) - Math.max(.003, thick(u, .1, c)), Math.max(p.z - LE, TE - p.z), Math.abs(p.x) - TB); };
  const FH = 1.25, FC = 1.35, FZ = -5.35;
  const finF = p => { const s = Math.min(Math.max(p.y - .2, 0), FH), c = Math.max(.06, FC * Math.sqrt(Math.max(0, 1 - (s / FH) ** 2))), LE = FZ + .45 * c, TE = FZ - .55 * c, u = Math.min(1, Math.max(0, (LE - p.z) / c));
    return Math.max(Math.abs(p.x) - Math.max(.003, thick(u, .11, c)), Math.max(p.z - LE, TE - p.z), p.y - .2 - FH, .1 - p.y); };

  // paint: Dark Earth / Dark Green disruptive pattern over Sky, panel lines, the fin flash and the upper-wing Type B roundels
  const DE = [.45, .37, .25], DG = [.25, .32, .2], SKY = [.72, .78, .64];
  const camo = (a, b) => noise(a * .55 + 3.1, b * .55 + 7.3, .5) + .35 * (noise(a * 2.2, b * 2.2, 4) - .5) > .5 ? DE : DG;
  const panel = (v, step) => { const f = Math.abs(((v / step) % 1 + 1) % 1 - .5); return f > .485 ? .78 : 1; };
  const fusPaint = (p, n) => { if (Math.abs(p.x) < COCK_H[0] && p.y > .36 && p.z > COCKPIT[2] - COCK_H[2] - .05 && p.z < COCKPIT[2] + COCK_H[2] + .05 && p.y < .6) return [.42, .46, .38];
    let c = n.y < -.3 && p.y < -.25 ? SKY : camo(p.z, p.y * 1.6 + (n.x > 0 ? 0 : 9));
    if (p.z > 1.0 && p.z < 2.4 && Math.abs(p.y - .12) < .06 && Math.abs(p.x) > .3) c = [.3, .24, .22];   // exhaust soot
    return c.map(v => v * panel(p.z, .55)); };
  const wingPaint = (p, n) => { const s = Math.abs(p.x);
    if (p.y < wingY(s) - .005) return SKY.map(v => v * panel(s, .62));
    const rr = Math.hypot(s - 3.55, p.z - (Z_REF - .1));
    if (rr < .71) return rr < .28 ? [.62, .16, .16] : [.18, .22, .42];
    if (s > 1.95 && s < 2.75 && Math.abs(p.z - (Z_REF - .35)) < .3 && p.x > 0) return [.12, .11, .12];   // the open gun bay on the port wing
    return camo(p.x, p.z).map(v => v * panel(s, .62)); };
  const finPaint = p => { const h = p.y - .2;
    if (h < .75 && h > .08) { if (p.z > -4.98 && p.z < -4.73) return [.65, .15, .15]; if (p.z <= -4.98 && p.z > -5.23) return [.9, .88, .84]; if (p.z <= -5.23 && p.z > -5.48) return [.18, .22, .45]; }
    return p.z < -5.75 ? DG.map(v => v * .95) : camo(p.z, p.y); };

  const fusGeo = paintVerts(netsBudget(fusF, [-.5, -.82, Z_TAIL - .04], [.5, .74, 2.52], 240000, .014), fusF, fusPaint, { inkAt: .45, step: .03 });
  const wingGeo = paintVerts(netsBudget(wingF, [-B - .04, -.9, Z_REF - .7 * C0 - .04], [B + .04, .02, Z_REF + .3 * C0 + .04], 220000, .02), wingF, wingPaint, { inkAt: .4, step: .03 });
  const tailGeo = paintVerts(surfaceNets(tailF, [-TB - .03, -.05, TZ - .65 * TC - .03], [TB + .03, .2, TZ + .35 * TC + .03], .012), tailF, p => camo(p.x, p.z), { inkAt: .4, step: .02 });
  const finGeo = paintVerts(surfaceNets(finF, [-.1, .08, FZ - .55 * FC - .03], [.1, .2 + FH + .03, FZ + .45 * FC + .03], .012), finF, finPaint, { inkAt: .4, step: .02 });
  // spinner (lathe), three-blade propeller (black, yellow tips), undercarriage, wheels, tailwheel
  const spinGeo = lathe([[.0, .56], [.09, .53], [.18, .44], [.25, .28], [.285, .1], [.29, 0]], 28); spinGeo.rotateX(Math.PI / 2); spinGeo.translate(0, 0, 2.42);
  const bladeF = p => { let d = 1e9; for (let k = 0; k < 3; k++) { const a = -k / 3 * TAU, c = Math.cos(a), s = Math.sin(a), qx = c * p.x - s * p.y, qy = s * p.x + c * p.y;
      const tw = .45 - .25 * Math.min(1, qy / PROP_R), q = { x: Math.cos(tw) * qx - Math.sin(tw) * p.z, y: qy, z: Math.sin(tw) * qx + Math.cos(tw) * p.z };
      d = Math.min(d, smin(ell(q, [0, PROP_R * .55, 0], [.13, PROP_R * .47, .028]), rcone(q, [0, .1, 0], [0, .5, 0], .06, .045), .06)); } return d; };
  const bladeGeo = paintVerts(surfaceNets(bladeF, [-PROP_R - .05, -PROP_R - .05, -.12], [PROP_R + .05, PROP_R + .05, .12], .012), bladeF, p => Math.hypot(p.x, p.y) > PROP_R - .14 ? [.93, .76, .16] : [.17, .15, .17], { inkAt: .3 });
  bladeGeo.translate(0, 0, 2.38);
  const yAxle = (.33 - LIFT) / Math.cos(THETA);
  const gearF = p => { let d = 1e9; for (const s of [-1, 1]) d = Math.min(d, rcone(p, [s * .45, -.72, .12], [s * TRACK / 2, yAxle + .02, .02], .045, .035), rcone(p, [s * .45, -.72, .12], [s * .6, -.9, .32], .02, .02)); return d; };
  const gearGeo = paintVerts(surfaceNets(gearF, [-1.0, yAxle - .1, -.15], [1.0, -.6, .45], .012), gearF, () => [.6, .62, .58], { inkAt: .3 });
  const tireGeo = lathe([[.2, -.08], [.29, -.085], [.33, -.04], [.335, 0], [.33, .04], [.29, .085], [.2, .08], [.12, .06]], 36); tireGeo.rotateZ(Math.PI / 2);
  const hubGeo = lathe([[.0, .07], [.12, .065], [.2, .05], [.2, -.05], [.12, -.065], [0, -.07]], 24); hubGeo.rotateZ(Math.PI / 2);
  const yTW = (.1 - LIFT - (-5.75) * Math.sin(THETA)) / Math.cos(THETA);
  const twF = p => smin(rcone(p, [0, -.14, -5.6], [0, yTW, -5.75], .03, .025), sph(p, [0, -.14, -5.6], .04), .02);
  const twGeo = paintVerts(surfaceNets(twF, [-.08, yTW - .05, -5.85], [.08, -.08, -5.5], .008), twF, () => [.55, .57, .53], { inkAt: .3 });
  const twTire = lathe([[.05, -.035], [.09, -.03], [.1, 0], [.09, .03], [.05, .035]], 20); twTire.rotateZ(Math.PI / 2); twTire.translate(0, yTW, -5.75);
  // canopy hood slid back over the spine and the windscreen: glass
  const glassM = toon('#bcd8ea', { transparent: true, opacity: .38, depthWrite: false }, null, 'glass', { gloss: 1.4, rim: .8 });
  const hoodF = p => Math.max(ell(p, [0, .5, -1.15], [.27, .36, .58]), .52 - p.y);
  const screenF = p => Math.max(ell(p, [0, .46, .02], [.27, .34, .44]), .5 - p.y, -.06 - p.z);
  const hoodGeo = surfaceNets(hoodF, [-.3, .5, -1.78], [.3, .88, -.54], .014), screenGeo = surfaceNets(screenF, [-.3, .48, -.1], [.3, .82, .5], .014);
  const frameF = p => Math.min(Math.abs(hoodF(p)) - .006, Math.max(Math.abs(p.z + .6) - .02, Math.abs(hoodF(p)) - .012), Math.max(Math.abs(p.z + 1.7) - .025, Math.abs(hoodF(p)) - .012));
  const frameGeo = paintVerts(surfaceNets(p => Math.max(Math.abs(hoodF(p)) - .01, Math.min(Math.abs(p.z + .6) - .02, Math.abs(p.z + 1.71) - .025, Math.abs(p.y - .53) - .02)), [-.3, .5, -1.8], [.3, .9, -.5], .008), frameF, p => camo(p.z, p.y), { inkAt: .3 });
  // the 49 in Type A1 roundel and the codes: decals laid on the fuselage surface (each ring its own mesh, the red centre the subject)
  const fusX = (y, z, side) => { const p = { x: 0, y, z }; if (fusF(p) > 0) return null; let a = 0, b = .7;
    for (let i = 0; i < 26; i++) { const mid = (a + b) / 2; p.x = side * mid; if (fusF(p) < 0) a = mid; else b = mid; } return side * (a + b) / 2; };
  const fusN = (x, y, z) => { const e = 1e-3, f = (dx, dy, dz) => fusF({ x: x + dx, y: y + dy, z: z + dz }); return V(f(e, 0, 0) - f(-e, 0, 0), f(0, e, 0) - f(0, -e, 0), f(0, 0, e) - f(0, 0, -e)).normalize(); };
  const ZR = -3.0, RO = m(S.roundel.cm) / 2, RRED = m(S.roundelRed.cm) / 2;
  const [, rt, rb] = prof(ZR), YR = (rt + rb) / 2;
  function decal(side, r0, r1, off) {   // a polar patch r0..r1 round (YR, ZR), each vertex dropped onto the skin along x
    const NR = Math.max(2, Math.ceil((r1 - r0) / .012)), NA = 120, pos = [], idx = [], ok = [];
    for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) { const r = lerp(r0, r1, i / NR), a = j / NA * TAU, y = YR + r * Math.sin(a), z = ZR + r * Math.cos(a), x = fusX(y, z, side);
      if (x === null) { pos.push(0, 0, 0); ok.push(0); continue; } const n = fusN(x, y, z); pos.push(x + n.x * off, y + n.y * off, z + n.z * off); ok.push(1); }
    for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1;
      if (ok[a] && ok[b] && ok[a + 1]) idx.push(side > 0 ? [a, a + 1, b] : [a, b, a + 1]); if (ok[a + 1] && ok[b] && ok[b + 1]) idx.push(side > 0 ? [a + 1, b + 1, b] : [a + 1, b, b + 1]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx.flat()); g.computeVertexNormals(); return g;
  }
  const redM = toon('#c0282a', { emissive: '#c0282a', emissiveIntensity: .16 }, null, 'rafRed', { gloss: .35, rim: .3 });
  const RINGS = [[RRED, 3 * RRED, toon('#ece6d8', {}, null, 'rafWhite', { gloss: .3 })], [3 * RRED, 5 * RRED, toon('#28388a', {}, null, 'rafBlue', { gloss: .3 })], [5 * RRED, RO, toon('#e8c030', { emissive: '#e8c030', emissiveIntensity: .08 }, null, 'rafYellow', { gloss: .3 })]];
  const codeTex = texOf(canvas(512, 256, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#8e9696'; c.font = '800 200px "Baloo 2"'; c.textAlign = 'center'; c.fillText('KL', w / 2, 200); }));
  const codeTexB = texOf(canvas(256, 256, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#8e9696'; c.font = '800 200px "Baloo 2"'; c.textAlign = 'center'; c.fillText('B', w / 2, 200); }));
  function codePatch(side, z0, z1, tex) {   // a rectangle on the skin, UVs over it, cut out by its letters
    const NZ = 40, NY = 20, pos = [], uv = [], idx = [], y0 = YR - .3, y1 = YR + .3;
    for (let i = 0; i <= NZ; i++) for (let j = 0; j <= NY; j++) { const z = lerp(z0, z1, i / NZ), y = lerp(y0, y1, j / NY), x = fusX(y, z, side) ?? 0, n = fusN(x, y, z);
      pos.push(x + n.x * .004, y + n.y * .004, z + n.z * .004); uv.push(side > 0 ? 1 - i / NZ : i / NZ, j / NY); }
    for (let i = 0; i < NZ; i++) for (let j = 0; j < NY; j++) { const a = i * (NY + 1) + j, b = a + NY + 1; idx.push(...(side > 0 ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, a + 1, b, b + 1])); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return new THREE.Mesh(g, toon('#ffffff', { map: tex, alphaTest: .5 }, null, 'code'));
  }
  const paintM = vcMat('spit', {}, { rim: .55, gloss: .3 }), metalM = vcMat('spitMetal', {}, { rim: .4, gloss: .6 });
  const tireM = toon('#3a3438'), hubM = toon('#8c9088');
  const PATCH = new THREE.PlaneGeometry(.07, .05);
  const GUNS = [1.85, 2.05, 2.55, 2.85];

  // one aircraft: `hero` adds the roundel decals, the subject patches and the story dressing that sits on it
  function spitfire(hero) {
    const g = new THREE.Group(), body = new THREE.Group(); body.position.y = LIFT; body.rotation.x = -THETA; g.add(body);
    const add = (geo, mat, ink = .006) => { const o = new THREE.Mesh(geo, mat); o.castShadow = o.receiveShadow = true; body.add(o); if (ink) inked(o, ink); return o; };
    add(fusGeo, paintM, .008); add(wingGeo, paintM, .008); add(tailGeo, paintM); add(finGeo, paintM); add(spinGeo, toon('#3c3438', {}, null, 'spinner', { gloss: .6 }), .006);
    add(bladeGeo, metalM, .005); add(gearGeo, metalM, .004); add(twGeo, metalM, .003); add(twTire, tireM, .003); add(frameGeo, paintM, .002);
    for (const s of [-1, 1]) { const t = add(tireGeo, tireM, .005), h = add(hubGeo, hubM, .003); t.position.set(s * TRACK / 2, yAxle, .02); h.position.copy(t.position); }
    for (const geo of [hoodGeo, screenGeo]) { const o = new THREE.Mesh(geo, glassM); o.renderOrder = 2; body.add(o); }
    if (hero) {
      for (const side of [-1, 1]) {
        const red = new THREE.Mesh(decal(side, 0, RRED, .006), redM); red.castShadow = false; red.receiveShadow = true; body.add(env.subject(red));
        for (const [a, b, mt] of RINGS) { const o = new THREE.Mesh(decal(side, a, b, .005), mt); o.receiveShadow = true; body.add(o); }
        body.add(codePatch(side, ZR + .75, ZR + 1.55, codeTex), codePatch(side, ZR - 1.15, ZR - .72, codeTexB));
      }
      // fresh red fabric doped over the eight gun ports (loaded, not yet fired today)
      for (const sx of [-1, 1]) for (const s of GUNS) { const c = chordAt(s), o = new THREE.Mesh(PATCH, redM); o.position.set(sx * s, wingY(s) - .005, Z_REF + .3 * c + .004); o.rotation.y = 0; body.add(env.subject(o)); }
      env.prop('red gun-port patch', 8, 'fore');
    }
    return g;
  }
  // the hero stands with its port roundel's centre HERO_OFF off the skin at env.hero (the lens's target; the gate wants it clear of every collider)
  const HERO_OFF = .08, xs = fusX(YR, ZR, 1), nR = fusN(xs, YR, ZR), heroLocal = V(xs, YR, ZR).addScaledVector(nR, HERO_OFF);
  const rotX = new THREE.Matrix4().makeRotationX(-THETA), hl = heroLocal.clone().applyMatrix4(rotX); hl.y += LIFT;
  const SPIT = spitfire(true); SPIT.position.set(HERO.x - hl.x, 0, HERO.z - hl.z); scene.add(env.heroGroup(SPIT));
  console.log('[war] hero point from the aircraft:', (SPIT.position.x + hl.x).toFixed(3), hl.y.toFixed(3), (SPIT.position.z + hl.z).toFixed(3), 'spec says', HERO.toArray().map(v => v.toFixed(3)).join(' '));
  env.prop('Spitfire Mk I (hero)', 1, 'fore');
  const toLocal = (o) => { o.updateMatrixWorld(true); const body = o.children[0]; body.updateMatrixWorld(true); return new THREE.Matrix4().copy(body.matrixWorld).invert(); };
  const HERO_INV = toLocal(SPIT), q3 = V(0, 0, 0);
  const propDisc = p => Math.max(Math.hypot(p.x, p.y) - PROP_R, Math.abs(p.z - 2.38) - .1);
  const spitDist = (inv, P) => { q3.copy(P).applyMatrix4(inv); return Math.min(fusF(q3), wingF(q3), tailF(q3), finF(q3), propDisc(q3), gearF(q3)); };
  env.collider('hero Spitfire', P => { const d = P.distanceTo(SPIT.position); return d > 9 ? d - 8 : spitDist(HERO_INV, P); });
  const bodyW = new THREE.Matrix4().copy(SPIT.children[0].matrixWorld), W = (x, y, z) => V(x, y, z).applyMatrix4(bodyW);

  // ———————————————————————————————— ground: dew-wet grass, worn taxi tracks out of the pen, bare earth and oil inside it
  const grassTex = texOf(canvas(512, 512, (c, w, h) => { const r = rng(5); c.fillStyle = '#5f7a44'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3200; i++) { const x = r() * w, y = r() * h, f = r(); c.strokeStyle = f > .7 ? `rgba(220,235,245,${.35 + r() * .4})` : f > .35 ? 'rgba(52,80,40,.6)' : 'rgba(140,160,90,.55)'; c.lineWidth = .8 + r() * 1.6; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + (r() - .5) * 6, y - 5, x + (r() - .5) * 8, y - 8 - r() * 10); c.stroke(); }
    brushwork(c, w, h, r, { blobs: 40, strokes: 80, a: .08 }); }));
  const soilTex = texOf(canvas(512, 512, (c, w, h) => { const r = rng(6); c.fillStyle = '#6a5a48'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) { c.fillStyle = r() > .5 ? 'rgba(50,38,34,.5)' : 'rgba(140,120,96,.35)'; c.beginPath(); c.ellipse(r() * w, r() * h, 4 + r() * 18, 3 + r() * 8, r() * 3, 0, 7); c.fill(); }
    brushwork(c, w, h, r, { blobs: 30, strokes: 40, a: .07 }); }));
  const blotTex = texOf(canvas(256, 256, (c, w, h) => { const r = rng(7); c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); for (let i = 0; i < 160; i++) { const g = r(); c.fillStyle = `rgba(${g > .5 ? 255 : 0},${g > .5 ? 255 : 0},${g > .5 ? 255 : 0},.12)`; c.beginPath(); c.arc(r() * w, r() * h, 8 + r() * 40, 0, 7); c.fill(); } }), { srgb: false });
  const PX = SPIT.position.x, PZ = SPIT.position.z;
  const groundU = { grassT: { value: grassTex }, soilT: { value: soilTex }, blotT: { value: blotTex }, dew: { value: 1 } };
  const groundM = toon('#ffffff', {}, s => { Object.assign(s.uniforms, groundU);
    s.vertexShader = 'varying vec3 vWP;\n' + s.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = 'varying vec3 vWP; uniform sampler2D grassT, soilT, blotT; uniform float dew;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      vec2 w = vWP.xz; float bl = texture2D(blotT, w * .04).r + (texture2D(blotT, w * .19).r - .5) * .5;
      vec3 g = texture2D(grassT, w * .5).rgb, so = texture2D(soilT, w * .35).rgb;
      g *= mix(vec3(1.), vec3(.82, .9, .78), smoothstep(.4, .65, bl));
      g = mix(g, g * vec3(.85, .9, 1.) + vec3(.1, .12, .14) * dew, smoothstep(.5, .7, bl) * dew);
      float lx = w.x - ${PX.toFixed(2)}, lz = w.y - ${PZ.toFixed(2)};
      float pen = (1. - smoothstep(6.5 + bl * 2., 9. + bl * 2., abs(lx))) * (1. - smoothstep(-1. + bl * 3., 3. + bl * 3., lz)) * step(-9.8, lz);
      float trk = 0.; for (int k = 0; k < 2; k++) { float tx = (k == 0 ? -1. : 1.) * ${(TRACK / 2).toFixed(2)} + sin(lz * .07) * .4 * smoothstep(2., 20., lz);
        trk = max(trk, smoothstep(.32, .1, abs(lx - tx)) * smoothstep(-2., 0., lz) * (1. - smoothstep(30., 60., lz))); }
      vec3 col = mix(g, so, max(pen * .85, trk * .7));
      col = mix(col, so * vec3(.55, .5, .58), pen * smoothstep(.55, .7, bl) * .6);
      diffuseColor.rgb *= col;`); }, 'ground');
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), groundM); ground.rotation.x = -Math.PI / 2; ground.position.z = -80; ground.receiveShadow = true; scene.add(ground);

  // ———————————————————————————————— sandbag blast pens (hessian bags, running bond, battered walls)
  const SB = m(S.sandbag.cm);
  const hessian = texOf(canvas(256, 256, (c, w, h) => { const r = rng(9); c.fillStyle = '#a89470'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) { c.fillStyle = `rgba(90,70,50,${.12 + r() * .1})`; c.fillRect(0, y, w, 1); } for (let x = 0; x < w; x += 3) { c.fillStyle = `rgba(90,70,50,${.1 + r() * .1})`; c.fillRect(x, 0, 1, h); }
    for (let i = 0; i < 40; i++) { c.fillStyle = r() > .5 ? 'rgba(80,62,48,.25)' : 'rgba(200,184,150,.2)'; c.beginPath(); c.ellipse(r() * w, r() * h, 8 + r() * 30, 5 + r() * 14, r() * 3, 0, 7); c.fill(); } }));
  const bagGeos = [0, 1].map(v => { const f = p => { let d = rbox(p, [0, 0, 0], [SB / 2 - .03, .045, .1], .045);
      d += .012 * (noise(p.x * 9 + v * 5, p.y * 9, p.z * 9) - .5) - .01 * (1 - Math.min(1, Math.abs(p.x) / (SB / 2)));
      return smin(d, rcone(p, [SB / 2 - .04, 0, 0], [SB / 2 + .03 + v * .02, .01, .02 * v], .03, .015), .03); };
    return paintVerts(surfaceNets(f, [-SB / 2 - .06, -.08, -.14], [SB / 2 + .07, .08, .14], .022), f, () => [1, 1, 1], { inkAt: .45, step: .02 }); });
  const bagM = toon(VKC, { vertexColors: true, map: hessian }, triplanar(hessian, 3, .5), 'bag', { rim: .3 });
  const BAGS = [[], []];
  function wall(ax, az, bx, bz, H, band) {   // a battered sandbag wall from A to B (inner face on the left of A→B)
    const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux, rows = Math.round(H / .125), r = rng(Math.round(ax * 13 + az * 7)), d = new THREE.Object3D();
    let n = 0;
    for (let k = 0; k < rows; k++) { const y = .065 + k * .125, inset = k * .025, half = .6 - inset;
      for (const side of [-1, 1]) { const off = (k % 2) * SB / 2 + (side > 0 ? 0 : SB / 4);
        for (let s = off - SB / 2; s < L; s += SB) { const t = Math.min(L - .1, Math.max(.1, s)), w = side * half;
          d.position.set(ax + ux * t + nx * w, y + (r() - .5) * .015, az + uz * t + nz * w); d.rotation.set((r() - .5) * .08, -Math.atan2(uz, ux) + (r() - .5) * .12, (r() - .5) * .06 - side * .12);
          d.scale.set(1 + (r() - .5) * .1, 1 + (r() - .5) * .2, 1); d.updateMatrix(); BAGS[r() > .5 ? 1 : 0].push(d.matrix.clone()); n++; } }
      if (k === rows - 1) for (let s = 0; s < L; s += SB * .55) { d.position.set(ax + ux * s, y + .11, az + uz * s); d.rotation.set(0, -Math.atan2(uz, ux) + Math.PI / 2 + (r() - .5) * .2, (r() - .5) * .08); d.scale.setScalar(1); d.updateMatrix(); BAGS[0].push(d.matrix.clone()); n++; } }
    env.prop('sandbag', n, band);
    env.collider(`pen wall ${band} ${ax.toFixed(0)},${az.toFixed(0)}`, P => { const lx = (P.x - ax) * ux + (P.z - az) * uz, lz = (P.x - ax) * nx + (P.z - az) * nz;
      return rbox({ x: lx, y: P.y, z: lz }, [L / 2, H / 2, 0], [L / 2 + .3, H / 2 + .05, .75], .1); });
  }
  const PEN_W = 9.6, H_PEN = m(S.penWall.cm);
  function pen(cx, cz, rot, band, depth = 12, half = PEN_W) {   // U-shaped, open toward +z of its own frame
    const c = Math.cos(rot), s = Math.sin(rot), T = (x, z) => [cx + c * x + s * z, cz - s * x + c * z];
    const a = T(-half, 2.5), b = T(-half, -depth), e = T(half, -depth), f = T(half, 2.5);
    wall(...b, ...a, H_PEN, band); wall(...e, ...b, H_PEN, band); wall(...f, ...e, H_PEN, band);
  }
  pen(PX, PZ + 1, 0, 'fore', 11.5);
  const DISP = [[-9, -44, .25], [22, -34, -.55]];
  for (const [x, z, r] of DISP) pen(x, z, r, 'mid', 11, 8.6);
  BAGS.forEach((mats, v) => { const im = new THREE.InstancedMesh(bagGeos[v], bagM, mats.length), col = new THREE.Color(), r = rng(31 + v);
    mats.forEach((mm, i) => { im.setMatrixAt(i, mm); im.setColorAt(i, col.setRGB(.85 + r() * .2, .82 + r() * .2, .78 + r() * .2)); }); im.castShadow = im.receiveShadow = true; scene.add(im); inked(im, .006); });

  // the other aircraft at dispersal, each in its own pen
  for (const [x, z, r] of DISP) { const s = spitfire(false); s.position.set(x, 0, z - 4); s.rotation.y = r; scene.add(s); env.prop('Spitfire at dispersal', 1, 'mid');
    env.collider(`Spitfire at dispersal ${x}`, P => { const d = Math.hypot(P.x - x, P.y - 1.5, P.z - z + 4); return d - 6.2; }); }

  // ———————————————————————————————— kitbash timber: planks with wear
  const WOOD = planks({ base: [.5, .4, .3], n: 4, seed: 3 }), PINE = planks({ base: [.72, .58, .38], n: 4, seed: 9 }), TAR = planks({ base: [.28, .24, .24], n: 4, seed: 13 });
  function board(w, h, d, { plank = 0, chip = 0, seed = 1 } = {}) {
    const g = boxUV(w, h, d, 1), uv = g.attributes.uv, P = g.attributes.position, col = new Float32Array(P.count * 3), r = rng(seed), long = Math.max(w, h, d), along = w === long ? 'x' : h === long ? 'y' : 'z';
    for (let i = 0; i < uv.count; i++) { const a = along === 'x' ? P.getX(i) : along === 'y' ? P.getY(i) : P.getZ(i);
      uv.setXY(i, (plank + .1 + .8 * ((uv.getX(i) % 1 + 1) % 1)) / 4, a / long * .9 + .5 + r() * .02);
      const k = 1 - chip * ss(seg(Math.abs(a) / (long / 2), .85, 1)) * .35; col.set([k, k, k * 1.02], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; }
  const place = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };
  const woodM = toon('#ffffff', { map: WOOD.map, normalMap: WOOD.normal, vertexColors: true }, null, 'woodV');
  const pineM = toon('#ffffff', { map: PINE.map, normalMap: PINE.normal, vertexColors: true }, null, 'pineV');
  const tarM = toon('#ffffff', { map: TAR.map, normalMap: TAR.normal, vertexColors: true }, null, 'tarV');

  // ammunition boxes under the port wing, lids off, .303 belts run up into the open gun bay; the gun-bay panel leans on a box
  const AB = m(S.ammoBox.cm), CART = m(S.cartridge.cm);
  const stencil = texOf(canvas(256, 128, (c, w, h) => { c.fillStyle = '#c4a272'; c.fillRect(0, 0, w, h); brushwork(c, w, h, rng(31), { blobs: 10, strokes: 30, a: .1 });
    c.fillStyle = 'rgba(70,32,48,.9)'; c.font = '800 40px "Baloo 2"'; c.textAlign = 'center'; c.fillText('S.A.A. .303', w / 2, 56); c.font = '800 26px "Baloo 2"'; c.fillText('BELTED  MK VII', w / 2, 96); }));
  function ammoBox(seed, open) { const parts = [], r = rng(seed), W = AB, D = .17, Hh = .28;
    for (const x of [-W / 2, W / 2]) parts.push(place(board(.02, Hh, D, { plank: Math.floor(r() * 4), chip: 1, seed: seed + x * 10 }), x, Hh / 2, 0));
    for (const z of [-D / 2, D / 2]) parts.push(place(board(W, Hh, .015, { plank: Math.floor(r() * 4), chip: 1, seed: seed + z * 20 }), 0, Hh / 2, z));
    parts.push(place(board(W, .015, D, { plank: 1, seed: seed + 5 }), 0, .008, 0)); if (!open) parts.push(place(board(W + .02, .02, D + .02, { plank: 2, chip: 1, seed: seed + 6 }), 0, Hh + .01, 0));
    const g = new THREE.Group(), mm = new THREE.Mesh(mergeGeometries(parts), pineM); mm.castShadow = mm.receiveShadow = true; g.add(mm); inked(mm, .003);
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(.3, .15), toon('#ffffff', { map: stencil }, null, 'stencil')); lab.position.set(0, .15, D / 2 + .009); g.add(lab);
    for (const x of [-W / 2 - .012, W / 2 + .012]) { const rope = new THREE.Mesh(new THREE.TorusGeometry(.04, .007, 6, 14, Math.PI), toon('#b49a6a')); rope.position.set(x, .2, 0); rope.rotation.set(Math.PI, Math.PI / 2, 0); g.add(rope); inked(rope, .002); }
    if (open) { const lid = new THREE.Mesh(place(board(W + .02, .02, D + .02, { plank: 2, chip: 1, seed: seed + 7 }), 0, 0, 0), pineM); lid.position.set(.05, .1, D / 2 + .1); lid.rotation.set(1.25, .2, 0); lid.castShadow = true; g.add(lid); inked(lid, .003); }
    return g; }
  const caseGeo = mergeGeometries([lathe([[.0, 0], [.0062, 0], [.0062, .002], [.0058, .004], [.006, .045], [.0045, .052], [.0042, .057]], 10), (() => { const b = lathe([[.0042, .057], [.004, .065], [.0025, .074], [.0001, CART]], 10); return b; })()]);
  const brassM = toon('#d8a64a', {}, null, 'brass', { gloss: .9, rim: .5 });
  const BOXES = new THREE.Group(); scene.add(BOXES); const cartM = [];
  {
    const spots = [[3.2, 0, -7.1, .3, 1], [3.75, 0, -6.85, -.2, 1], [3.4, .28, -7.05, .25, 0], [4.25, 0, -7.25, .6, 0], [2.65, 0, -6.4, 1.2, 0]];
    spots.forEach(([x, y, z, ry, open], i) => { const b = ammoBox(50 + i, open); b.position.set(x, y, z); b.rotation.y = ry; BOXES.add(b); });
    env.prop('ammunition box', spots.length, 'fore');
    env.collider('ammunition boxes', P => rbox(P, [3.45, .25, -6.9], [1.2, .3, .6], .1));
    // two belts: from each open box up over the leading edge into the gun bay (port wing, top); a cartridge every 2 cm
    const bay = s => W(s, wingY(s) + .05, Z_REF - .35);
    for (const [k, s] of [[0, 2.15], [1, 2.6]]) { const [x, , z] = spots[k], top = bay(s);
      const le = W(s, wingY(s), Z_REF + .3 * chordAt(s));
      const crv = new THREE.CatmullRomCurve3([V(x - .05, .26, z), V(x - .05, .6, z + .1), V(top.x, le.y + .3, le.z + .3), V(top.x, top.y + .25, le.z - .15), top]);
      const N = Math.floor(crv.getLength() / .02), d = new THREE.Object3D(), tg = V(0, 0, 0);
      for (let i = 0; i < N; i++) { const u = i / N; d.position.copy(crv.getPoint(u)); crv.getTangent(u, tg); d.quaternion.setFromUnitVectors(V(0, 1, 0), V(-tg.z, 0, tg.x).normalize().add(V(0, .3, 0)).normalize()); d.updateMatrix(); cartM.push(d.matrix.clone()); }
      // a short coil of spare belt in the box
      for (let i = 0; i < 18; i++) { d.position.set(x - .15 + i * .018, .24, z); d.rotation.set(0, 0, 0); d.updateMatrix(); cartM.push(d.matrix.clone()); } }
    const im = new THREE.InstancedMesh(caseGeo, brassM, cartM.length); cartM.forEach((mm, i) => im.setMatrixAt(i, mm)); im.castShadow = true; scene.add(im); inked(im, .0012);
    env.prop('cartridge belt', 2, 'fore');
    const panelF = p => rbox(p, [0, 0, 0], [.42, .006, .27], .004) + .002 * noise(p.x * 30, 0, p.z * 30);
    const pg = paintVerts(surfaceNets(panelF, [-.45, -.02, -.3], [.45, .02, .3], .008), panelF, (p, n) => n.y > 0 ? camo(p.x + 7, p.z) : SKY, { inkAt: .3 });
    const pm = new THREE.Mesh(pg, paintM); pm.position.set(4.15, .32, -6.7); pm.rotation.set(0, .5, 1.1); pm.castShadow = pm.receiveShadow = true; scene.add(pm); inked(pm, .003);
    env.prop('gun-bay panel', 1, 'fore');
  }

  // the trolley accumulator: a steel battery box on four small wheels, a tow bar, its cable plugged into the starboard cowling
  const TR = m(S.trolley.cm);
  {
    const f = p => { let d = rbox(p, [0, .45, 0], [TR / 2, .22, .3], .03); d = smax(d, -rbox(p, [0, .68, 0], [TR / 2 - .05, .05, .25], .01), .01);
      for (const x of [-.4, -.15, .1, .35]) d = smin(d, rcone(p, [x, .66, -.12], [x, .7, -.12], .025, .022), .01);
      d = smin(d, rcone(p, [TR / 2, .3, 0], [TR / 2 + .55, .18, 0], .018, .018), .02); return d; };
    const geo = paintVerts(surfaceNets(f, [-TR / 2 - .05, .18, -.36], [TR / 2 + .6, .75, .36], .012), f, (p, n) => p.y > .65 && n.y > .7 ? [.3, .28, .3] : [.38, .44, .34], { inkAt: .4, step: .02 });
    const g = new THREE.Group(); g.position.set(-2.4, 0, -5.8); g.rotation.y = .5; scene.add(g);
    const body = new THREE.Mesh(geo, vcMat('trolley', {}, { rim: .4, gloss: .3 })); body.castShadow = body.receiveShadow = true; g.add(body); inked(body, .005);
    const wg = lathe([[.06, -.04], [.12, -.04], [.13, 0], [.12, .04], [.06, .04]], 18); wg.rotateZ(Math.PI / 2);
    for (const [x, z] of [[-.42, -.33], [-.42, .33], [.42, -.33], [.42, .33]]) { const w = new THREE.Mesh(wg, tireM); w.position.set(x, .13, z); w.castShadow = true; g.add(w); inked(w, .003); }
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(.34, .14), toon('#ffffff', { map: texOf(canvas(256, 104, (c, w, h) => { c.fillStyle = '#d8d0b8'; c.fillRect(0, 0, w, h); c.fillStyle = '#4a2636'; c.font = '800 34px "Baloo 2"'; c.textAlign = 'center'; c.fillText('12 V  TROLLEY', w / 2, 44); c.fillText('ACC.  No 4', w / 2, 86); c.lineWidth = 5; c.strokeStyle = '#4a2636'; c.strokeRect(3, 3, w - 6, h - 6); })) }, null, 'plate'));
    plate.position.set(0, .45, .305); g.add(plate);
    env.prop('trolley accumulator', 1, 'fore');
    g.updateMatrixWorld(true); const from = V(TR / 2 - .1, .55, .2).applyMatrix4(g.matrixWorld), sock = W(-.4, -.3, 1.25);
    const cab = new THREE.CatmullRomCurve3([from, V(from.x + .1, .03, from.z - .3), V((from.x + sock.x) / 2, .02, (from.z + sock.z) / 2), V(sock.x - .15, sock.y - .4, sock.z + .05), sock]);
    const cable = put(new THREE.Mesh(new THREE.TubeGeometry(cab, 120, .012, 8), toon('#2e2a30'))); inked(cable, .002); env.prop('starter cable', 1, 'fore');
    env.collider('trolley accumulator', P => sph(P, [g.position.x, .45, g.position.z], .9));
  }

  // chocks at the main wheels, joined by a rope
  {
    const shp = new THREE.Shape([new THREE.Vector2(-.16, 0), new THREE.Vector2(.16, 0), new THREE.Vector2(.05, .14), new THREE.Vector2(-.05, .14)]);
    const cg = extrude(shp, .3, { bevel: .008 }); cg.translate(0, 0, -.15);
    for (const s of [-1, 1]) { const at = W(s * TRACK / 2, yAxle, .02); const c = new THREE.Mesh(cg, toon('#8a6a4a', { map: WOOD.map }, null, 'chock')); c.position.set(at.x, 0, at.z + .42); c.rotation.y = Math.PI / 2; c.castShadow = c.receiveShadow = true; scene.add(c); inked(c, .003); }
    const a = W(-TRACK / 2, yAxle, .02), b = W(TRACK / 2, yAxle, .02);
    put(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(a.x, .1, a.z + .42), V(0 + (a.x + b.x) / 2, .015, a.z + .55), V(b.x, .1, b.z + .42)]), 30, .008, 6), toon('#b49a6a')));
    env.prop('wheel chock', 2, 'fore');
  }

  // the parachute: a seat pack on the port wing root by the cockpit, harness straps open
  {
    const s = .95, z = -.55, at = W(s, wingY(s) + thick(.35, .125, chordAt(s)) + .07, z);
    const f = p => rbox(p, [0, 0, 0], [.2, .065, .19], .05) + .006 * (noise(p.x * 20, p.y * 20, p.z * 20) - .5);
    const geo = paintVerts(surfaceNets(f, [-.26, -.1, -.25], [.26, .1, .25], .01), f, (p, n) => n.y > .5 && Math.abs(p.x) < .03 ? [.55, .5, .4] : [.62, .6, .5], { inkAt: .4, step: .015 });
    const pk = new THREE.Mesh(geo, vcMat('chute')); pk.position.copy(at); pk.rotation.set(-THETA + .05, .3, .04); pk.castShadow = pk.receiveShadow = true; scene.add(pk); inked(pk, .003);
    const strapM = toon('#7a7a62');
    for (const k of [-1, 1]) { const c = new THREE.CatmullRomCurve3([at.clone().add(V(k * .12, .05, .1)), at.clone().add(V(k * .2 + .15, .02, .4)), at.clone().add(V(k * .25 + .35, -.08, .55)), at.clone().add(V(k * .2 + .5, -.35, .62))]);
      const st = put(new THREE.Mesh(new THREE.TubeGeometry(c, 30, .012, 5), strapM)); st.geometry.scale(1, 1, 1); inked(st, .002); }
    const buckle = put(new THREE.Mesh(new THREE.TorusGeometry(.04, .008, 6, 16), toon('#c8c8c0', {}, null, 'buckle', { gloss: 1 })), at.x + .55, at.y - .1, at.z + .55); buckle.rotation.x = 1.2;
    env.prop('parachute pack', 1, 'fore');
  }

  // 45-gallon drums by the pen mouth, the hooded work lamp whose light is the engine's practical
  const DRUM = m(S.drum.cm);
  {
    const dg = lathe([[0, 0], [.285, 0], [.29, .02], [.285, .03], [.285, .28], [.295, .29], [.285, .3], [.285, .56], [.295, .57], [.285, .58], [.285, DRUM - .03], [.29, DRUM - .02], [.28, DRUM], [0, DRUM]], 28);
    const drumTex = texOf(canvas(256, 128, (c, w, h) => { c.fillStyle = '#4c5a6a'; c.fillRect(0, 0, w, h); brushwork(c, w, h, rng(41), { blobs: 14, strokes: 40, a: .12 }); c.fillStyle = 'rgba(120,70,40,.5)'; for (let i = 0; i < 30; i++) c.fillRect(rng(i)() * w, h * .9, 6, h * .1); c.fillStyle = '#e8e0c8'; c.font = '800 30px "Baloo 2"'; c.fillText('OIL D.T.D.', 70, 70); }));
    for (const [x, z, r, tip] of [[-5.2, -3.4, .3, 0], [-5.75, -3.1, 1.2, 0], [-5.45, -3.9, 2, 1]]) { const d = new THREE.Mesh(dg, toon('#ffffff', { map: drumTex }, null, 'drum', { gloss: .3 }));
      if (tip) { d.position.set(x, .29, z); d.rotation.set(0, r, Math.PI / 2); } else { d.position.set(x, 0, z); d.rotation.y = r; } d.castShadow = d.receiveShadow = true; scene.add(d); inked(d, .004); }
    env.prop('oil drum', 3, 'fore'); env.collider('oil drums', P => rbox(P, [-5.45, .45, -3.5], [.75, .45, .75], .1));
    const L = env.practicals[0].pos, LH = m(S.lamp.cm);
    const stand = put(new THREE.Mesh(new THREE.CylinderGeometry(.025, .03, LH, 8), toon('#4a4448')), L.x - .35, LH / 2, L.z); inked(stand, .004);
    const arm = put(new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .45, 6), toon('#4a4448')), L.x - .17, L.y + .1, L.z); arm.rotation.z = Math.PI / 2 - .3; inked(arm, .003);
    const hood = put(new THREE.Mesh(lathe([[.03, .2], [.07, .17], [.16, .07], [.19, 0], [.185, -.005]], 20), toon('#3e4636', { side: THREE.DoubleSide })), L.x, L.y - .08, L.z); inked(hood, .004);
    for (let k = 0; k < 3; k++) { const a = k / 3 * TAU, leg = put(new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .9, 6), toon('#4a4448')), L.x - .35 + Math.cos(a) * .25, .4, L.z + Math.sin(a) * .25); leg.rotation.set(Math.sin(a) * .33, 0, -Math.cos(a) * .33); }
    env.prop('work lamp', 1, 'fore'); env.collider('work lamp', P => rcone(P, [L.x - .35, 0, L.z], [L.x - .2, L.y, L.z], .35, .25));
  }

  // the dispersal hut (tarred boards, a sign), deckchairs at readiness and the scramble bell
  const HUT = m(S.hut.cm), HX = -9.5, HZ = 0.5;
  {
    const parts = [], r = rng(61), Wd = 3.2, Hh = 2.4;
    for (let z = -HUT / 2; z < HUT / 2; z += .2) for (const x of [-Wd / 2, Wd / 2]) parts.push(place(board(.03, Hh, .2, { plank: Math.floor(r() * 4), chip: .6, seed: z * 31 + x }), x, Hh / 2, z + .1));
    for (let x = -Wd / 2; x < Wd / 2; x += .2) for (const z of [-HUT / 2, HUT / 2]) { const h = Hh + .55 * (1 - Math.abs(x + .1) / (Wd / 2)); parts.push(place(board(.2, h, .03, { plank: Math.floor(r() * 4), chip: .6, seed: x * 17 + z }), x + .1, h / 2, z)); }
    const hut = new THREE.Mesh(mergeGeometries(parts), tarM); hut.position.set(HX, 0, HZ); hut.castShadow = hut.receiveShadow = true; scene.add(hut); inked(hut, .006);
    const roofTex = texOf(canvas(256, 256, (c, w, h) => { c.fillStyle = '#3e3a40'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) { c.fillStyle = 'rgba(20,18,24,.5)'; c.fillRect(0, y, w, 3); } brushwork(c, w, h, rng(63), { blobs: 20, strokes: 40, a: .1 }); }));
    for (const s of [-1, 1]) { const rf = put(new THREE.Mesh(boxUV(Wd / 2 + .35, .05, HUT + .4, 1), toon('#ffffff', { map: roofTex }, null, 'roof')), HX + s * (Wd / 4 + .1), Hh + .3, HZ); rf.rotation.z = -s * .33; inked(rf, .006); }
    const door = put(new THREE.Mesh(boxUV(.04, 1.9, .85), toon('#5a6a52')), HX + Wd / 2 + .03, .95, HZ + 1.2); inked(door, .004);
    for (const z of [-1.4, .1]) { const win = put(new THREE.Mesh(boxUV(.03, .6, .8), toon('#ffcf8a', { emissive: '#ffb860', emissiveIntensity: .5 }, null, 'win')), HX + Wd / 2 + .02, 1.5, HZ + z); }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, .32), toon('#ffffff', { map: texOf(canvas(512, 128, (c, w, h) => { c.fillStyle = '#e8e0cc'; c.fillRect(0, 0, w, h); c.fillStyle = '#3a2430'; c.font = '800 78px "Baloo 2"'; c.textAlign = 'center'; c.fillText('“B” FLIGHT', w / 2, 92); c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8); })) }, null, 'sign'));
    sign.position.set(HX + Wd / 2 + .04, 2.15, HZ + .1); sign.rotation.y = Math.PI / 2; scene.add(sign);
    env.prop('dispersal hut', 1, 'mid'); env.collider('dispersal hut', P => rbox(P, [HX, 1.4, HZ], [Wd / 2 + .3, 1.5, HUT / 2 + .3], .1));
    // deckchairs: a striped canvas sling on a timber frame
    const DC = m(S.deckchair.cm), stripes = texOf(canvas(128, 256, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = ['#2f5d8a', '#e8dcc0', '#b8423a', '#e8dcc0'][i % 4]; c.fillRect(i * w / 8, 0, w / 8, h); } brushwork(c, w, h, rng(65), { blobs: 6, strokes: 20, a: .08 }); }));
    const sling = new THREE.PlaneGeometry(.46, .95, 1, 12); { const P = sling.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); P.setZ(i, -.12 * Math.cos(y / .95 * Math.PI)); } sling.computeVertexNormals(); }
    [[HX + 2.6, HZ + 2.6, -.4], [HX + 3.1, HZ + 1.3, .3], [HX + 2.2, HZ + 3.8, -.9], [HX + 3.4, HZ - .3, .7]].forEach(([x, z, ry], i) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry + Math.PI / 2; scene.add(g);
      const fr = []; for (const s of [-1, 1]) { fr.push(place(board(.03, DC * 1.05, .025, { seed: i * 4 + s }), s * .26, .48, -.12, .55, 0, 0)); fr.push(place(board(.03, .62, .025, { seed: i * 4 + s + 2 }), s * .26, .27, .18, -.5, 0, 0)); }
      fr.push(place(board(.55, .03, .03, { seed: i }), 0, .9, -.38)); fr.push(place(board(.55, .03, .03, { seed: i + 9 }), 0, .32, .2));
      const fm = new THREE.Mesh(mergeGeometries(fr), woodM); fm.castShadow = fm.receiveShadow = true; g.add(fm); inked(fm, .003);
      const sl = new THREE.Mesh(sling, toon('#ffffff', { map: stripes, side: THREE.DoubleSide }, null, 'sling')); sl.position.set(0, .58, -.08); sl.rotation.x = -.95; sl.castShadow = true; g.add(sl);
    });
    env.prop('deckchair', 4, 'mid');
    // the scramble bell on a timber gallows
    const bx = HX + 2.4, bz = HZ - 2.2, bell = put(new THREE.Mesh(lathe([[.0, .26], [.06, .25], [.09, .2], [.1, .08], [.14, .01], [.15, 0], [.13, .0], [.09, .06]], 24), toon('#b88a3a', {}, null, 'bell', { gloss: 1.1, rim: .6 })), bx, 1.55, bz); inked(bell, .003);
    const gal = new THREE.Mesh(mergeGeometries([place(board(.08, 2.0, .08, { seed: 71 }), -.35, 1, 0), place(board(.08, 2.0, .08, { seed: 72 }), .35, 1, 0), place(board(.86, .08, .08, { seed: 73 }), 0, 1.85, 0)]), woodM);
    gal.position.set(bx, 0, bz); gal.rotation.y = .4; gal.castShadow = true; scene.add(gal); inked(gal, .004);
    put(new THREE.Mesh(new THREE.CylinderGeometry(.004, .004, .3, 4), toon('#b49a6a')), bx, 1.95, bz);
    env.prop('scramble bell', 1, 'mid');
  }

  // ———————————————————————————————— grass tufts: sculpted blades, dense near the flight
  {
    const tf = p => { let d = 1e9; for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + hash(k) * .6, L = .1 + hash(k + 3) * .08;
      d = Math.min(d, rcone(p, [Math.cos(a) * .01, 0, Math.sin(a) * .01], [Math.cos(a) * .05, L, Math.sin(a) * .05], .011, .003)); } return d; };
    const geo = paintVerts(netsBudget(tf, [-.08, -.01, -.08], [.08, .2, .08], 420, .006), tf, p => [.42 + p.y * 1.6, .56 + p.y * 1.6, .3 + p.y * .8], { inkAt: .1 });
    const tm = vcMat('tuft', {}, { rim: .6, back: .6 }), mats = [], cols = [], d = new THREE.Object3D(), r = rng(81);
    const inPen = (x, z) => Math.abs(x - PX) < 10.5 && z < PZ + 3.5 && z > PZ - 12.5;
    for (let i = 0; i < 26000; i++) { const x = -26 + r() * 46, z = -14 + r() * 42; if (inPen(x, z) && r() > .15) continue; if (Math.abs(x - PX) < 1.2 && z > PZ && r() > .3) continue;
      d.position.set(x, 0, z); d.rotation.set((r() - .5) * .3, r() * TAU, (r() - .5) * .3); d.scale.setScalar(.7 + r() * 1.1); d.updateMatrix(); mats.push(d.matrix.clone()); cols.push(new THREE.Color().setScalar(.75 + r() * .4)); }
    const im = new THREE.InstancedMesh(geo, tm, mats.length); mats.forEach((mm, i) => { im.setMatrixAt(i, mm); im.setColorAt(i, cols[i]); }); im.receiveShadow = true; scene.add(im);
    env.prop('grass tuft', mats.length, 'fore');
  }

  // ———————————————————————————————— the back band: hedgerow oaks, Bellman hangars, the windsock
  {
    const OAK = m(S.oak.cm), LEAF = [.2, .3, .18], LEAF_LT = [.38, .48, .24], BARK = [.36, .3, .28];
    const oakField = seed => { const r = rng(seed), cl = []; for (let k = 0; k < 34; k++) { const a = r() * TAU, e = -.3 + r() * 1.6, rad = 1.6 + r() * 1.8; cl.push([Math.cos(a) * Math.cos(e) * 5.2, 9 + Math.sin(e) * 4, Math.sin(a) * Math.cos(e) * 5.2, rad]); }
      const can = p => { let d = 1e9; for (const [x, y, z, s] of cl) d = smin(d, Math.hypot(p.x - x, p.y - y, p.z - z) - s, 1.2); return d + .5 * (noise(p.x * .8, p.y * .8, p.z * .8) - .5); };
      const wood = p => smin(rcone(p, [0, -.2, 0], [.2, 6, .1], .6, .4), rcone(p, [.1, 5, 0], [2.5, 8.5, 1], .3, .2), .4);
      return { f: p => Math.min(can(p), wood(p)), can, wood }; };
    const oakGeos = [3, 5, 8].map(sd => { const T = oakField(sd), s = OAK / 15;
      const g = paintVerts(netsBudget(T.f, [-8, -.3, -8], [8, 15.5, 8], 14000, .3), T.f, (p, n) => T.wood(p) < T.can(p) ? BARK : LEAF.map((v, i) => lerp(v, LEAF_LT[i], .7 * Math.max(0, n.y) * noise(p.x, p.y, p.z))), { inkAt: .5, step: .4, light: .2 }); g.scale(s, s, s); return g; });
    const leafTex = texOf(canvas(256, 256, (c, w, h) => { const r = rng(11); c.fillStyle = css([.42, .52, .36]); c.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { const t = r(); c.fillStyle = css(t > .6 ? [.6, .7, .45] : t > .3 ? [.36, .5, .32] : [.22, .32, .24]); c.beginPath(); c.ellipse(r() * w, r() * h, 8, 4, r() * 3, 0, 7); c.fill(); } }));
    const oakM = toon(VKC, { vertexColors: true }, triplanar(leafTex, .35, .7), 'oak', { rim: .6, back: .3 });
    const spots = []; const r = rng(91);
    for (let x = -150; x < 150; x += 7 + r() * 6) spots.push([x, -96 - r() * 8]);
    for (let z = -90; z < 40; z += 8 + r() * 6) { spots.push([-70 - r() * 6, z]); spots.push([78 + r() * 6, z]); }
    oakGeos.forEach((geo, v) => { const mine = spots.filter((_, i) => i % 3 === v), im = new THREE.InstancedMesh(geo, oakM, mine.length), d = new THREE.Object3D();
      mine.forEach(([x, z], i) => { d.position.set(x, 0, z); d.rotation.set(0, hash(i + v * 50) * TAU, 0); d.scale.setScalar(.85 + hash(i * 3 + v) * .35); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
      im.castShadow = im.receiveShadow = true; scene.add(im); inked(im, .05); });
    env.prop('hedgerow oak', spots.length, 'back');
    // Bellman hangars: corrugated steel sheds with a low gable
    const SPAN = m(S.hangar.cm), corr = texOf(canvas(256, 256, (c, w, h) => { c.fillStyle = '#6a6e72'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 8) { c.fillStyle = 'rgba(30,30,40,.35)'; c.fillRect(x, 0, 3, h); } brushwork(c, w, h, rng(97), { blobs: 20, strokes: 30, a: .12 }); }), { repeat: [6, 2] });
    const hs = new THREE.Shape([new THREE.Vector2(-SPAN / 2, 0), new THREE.Vector2(SPAN / 2, 0), new THREE.Vector2(SPAN / 2, 7.6), new THREE.Vector2(0, 10.2), new THREE.Vector2(-SPAN / 2, 7.6)]);
    const hg = extrude(hs, 53, { bevel: .2 });
    for (const [x, z, ry] of [[-58, -128, .15], [-22, -136, .05]]) { const h = new THREE.Mesh(hg, toon('#ffffff', { map: corr }, null, 'hangar')); h.position.set(x, 0, z); h.rotation.y = ry; h.castShadow = h.receiveShadow = true; scene.add(h); inked(h, .06);
      const doorM = new THREE.Mesh(new THREE.PlaneGeometry(SPAN * .8, 7), toon('#3a3640')); doorM.position.set(x + Math.sin(ry) * 53.3, 3.5, z + Math.cos(ry) * 53.3); doorM.rotation.y = ry; scene.add(doorM); }
    env.prop('Bellman hangar', 2, 'back');
  }
  const SOCK = new THREE.Group();
  {
    const MH = m(S.windsock.cm), x = 34, z = -62; put(new THREE.Mesh(new THREE.CylinderGeometry(.06, .1, MH, 8), toon('#e8e4dc')), x, MH / 2, z);
    const ring = put(new THREE.Mesh(new THREE.TorusGeometry(.45, .03, 6, 20), toon('#5a5a62')), x + .5, MH - .2, z); ring.rotation.y = Math.PI / 2;
    const sg = lathe([[.45, 0], [.4, .8], [.33, 1.6], [.26, 2.4], [.2, 3.0]], 16); sg.rotateZ(-Math.PI / 2);
    const st = texOf(canvas(256, 64, (c, w, h) => { for (let i = 0; i < 5; i++) { c.fillStyle = i % 2 ? '#ecebe4' : '#e46a2a'; c.fillRect(i * w / 5, 0, w / 5, h); } }));
    const sm = new THREE.Mesh(sg, toon('#ffffff', { map: st, side: THREE.DoubleSide }, null, 'sock')); SOCK.add(sm); SOCK.position.set(x + .5, MH - .2, z); scene.add(SOCK); inked(sm, .02);
    env.prop('windsock', 1, 'back');
  }

  // dawn ground mist over the far field (the engine draws it in the fog's colour)
  { const r = rng(71); for (let k = 0; k < 30; k++) env.mist({ x: -60 + r() * 120, y: .6 + r() * .6, z: -30 - r() * 70, sx: 9 + r() * 8, sy: 1.6 + r() * .8, a: .2 + r() * .25 }); }

  return {
    update(t, L) {
      groundU.dew.value = .6 + .4 * L.frost;
      SOCK.rotation.y = .35 + .08 * Math.sin(t * .9); SOCK.rotation.z = -.55 + .05 * Math.sin(t * 1.7);
    },
  };
}
