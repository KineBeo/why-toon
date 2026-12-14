// places/neckar-bridge/place.js: A stone arch bridge over the Neckar in Stuttgart, 1969: two lanes of slow cars in a queue  (REF.md). Built with the craft kit; light, camera, fog and checks belong to the engine.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export async function build(env) {
  const { THREE, kit: K, rng, spec, scene } = env, { toon, inked } = env.look, S = spec.sizes, m = env.m;
  const { sph, ell, rcone, rbox, smin, smax, noise, netsBudget, paintVerts, canvas, texOf, normalFrom, brushwork, boxUV, lathe, planks, stoneBlocks } = K;
  const HERO = env.hero, R = rng(19690101);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const VKC = new THREE.Color().setRGB(K.VK, K.VK, K.VK, THREE.SRGBColorSpace);
  const B = (w, h, d, x, y, z, tile = 1) => { const g = boxUV(w, h, d, tile); g.translate(x, y, z); return g; };
  const merge = a => mergeGeometries(a.map(g => g.index ? g.toNonIndexed() : g).map(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }));
  const solid = (geo, mat, ink = .01, parent = scene) => { const o = new THREE.Mesh(geo, mat); o.castShadow = o.receiveShadow = true; parent.add(o); if (ink) inked(o, ink); return o; };
  const slab = (w, h, d, x, y, z, mat, ink = .008, tile = 2) => { const o = solid(boxUV(w, h, d, tile), mat, ink); o.position.set(x, y, z); return o; };
  const mat = (hex, key, o = {}, x = {}) => toon(hex, o, null, key, x);
  const speck = (base, seed, { n = 5000, hi = 'rgba(255,255,255,.22)', lo = 'rgba(30,24,40,.22)', sz = 2, blobs = 24, a = .07, line = null } = {}) => texOf(canvas(512, 512, (c, w, h) => {
    const r = rng(seed); c.fillStyle = base; c.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { c.fillStyle = r() > .5 ? hi : lo; c.fillRect(r() * w, r() * h, sz * (.5 + r()), sz * (.5 + r())); }
    brushwork(c, w, h, r, { blobs, strokes: 50, a }); if (line) { c.strokeStyle = line; c.lineWidth = 4; c.strokeRect(0, 0, w, h); } }));
  const speckM = (base, seed, key, o = {}, x = {}) => toon('#ffffff', { map: speck(base, seed, o) }, null, key, x);
  const heightOf = (fn, nx, nz, w, d, x0, z0) => { const g = new THREE.PlaneGeometry(w, d, nx, nz); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, fn(p.getX(i) + x0, p.getZ(i) + z0)); g.translate(x0, 0, z0); g.computeVertexNormals(); return g; };
  const facadeTex = (wall, seed) => texOf(canvas(256, 256, (c, w, h) => { const r = rng(seed); c.fillStyle = wall; c.fillRect(0, 0, w, h);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) { const x = 20 + i * 80, y = 22 + j * 120; c.fillStyle = '#4a5a6c'; c.fillRect(x, y, 48, 70); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x, y, 48, 8); c.strokeStyle = '#efe9da'; c.lineWidth = 4; c.strokeRect(x, y, 48, 70); }
    for (let i = 0; i < 800; i++) { c.fillStyle = r() > .5 ? 'rgba(255,255,255,.12)' : 'rgba(40,30,40,.12)'; c.fillRect(r() * w, r() * h, 2, 2); } }));
  // a block of town: a plain box with a window texture, a hipped roof
  const townBlock = (x, z, w, h, d, wall, roof, seed) => { const o = solid(boxUV(w, h, d, 6), toon('#ffffff', { map: facadeTex(wall, seed) }, null, 'fac' + seed, { rim: .2 }), .02); o.position.set(x, h / 2, z);
    const rg = new THREE.ConeGeometry(Math.max(w, d) * .72, 3.2, 4); rg.rotateY(Math.PI / 4); rg.scale(w / Math.max(w, d), 1, d / Math.max(w, d)); const rf = solid(rg, mat(roof, 'roof' + (seed % 3)), .02); rf.position.set(x, h + 1.6, z); };
  // one sedan sculpt (SDF body, glasshouse, hooded lamps, wheel arches, tyres, bumpers), scaled to its real length / width / height
  const CH = 2.38;
  const carF = p => { const az = Math.abs(p.z); let d = rbox(p, [0, .68, 0], [CH, .3, .89], .14);
    d = smin(d, ell(p, [CH - .25, .84, .66 * Math.sign(p.z || 1)], [.32, .17, .2]), .1);
    const tx = Math.max(0, p.y - .98); d = smin(d, rbox(p, [-.2, 1.2, 0], [1.05 - tx * .4, .25, .76 - tx * .5], .13), .09);
    for (const wx of [1.46, -1.46]) { d = smax(d, -smax(Math.hypot(p.x - wx, p.y - .37) - .45, .5 - az, .02), .03); d = Math.min(d, smax(Math.hypot(p.x - wx, p.y - .37) - .36, Math.abs(az - .74) - .11, .03)); }
    return smin(d, Math.min(rcone(p, [CH + .06, .46, -.86], [CH + .06, .46, .86], .065), rcone(p, [-CH - .06, .46, -.86], [-CH - .06, .46, .86], .065)), .03); };
  const carPaint = (c1, c2) => (p, n) => { const az = Math.abs(p.z);
    for (const wx of [1.46, -1.46]) { const rr = Math.hypot(p.x - wx, p.y - .37); if (rr < .38 && az > .6) return rr < .14 ? [.82, .84, .88] : rr < .27 && rr > .2 ? [.92, .9, .86] : [.2, .18, .24]; }
    if (Math.abs(p.x) > CH - .02 && p.y < .55) return [.84, .86, .9];
    if (p.y > .98 && p.y < 1.4 && n.y < .55 && Math.abs(p.x + .2) < 1.12 && !(Math.abs(p.x + .25) < .06)) return [.26, .32, .46];
    if (p.y > 1.36 && n.y > .5) return c2; if (p.x > CH - .1 && p.y > .68 && p.y < .95 && az > .5 && az < .84) return [1, .95, .76];
    if (p.x < -CH + .1 && p.y > .68 && p.y < .95 && az > .5 && az < .84) return [.8, .22, .16];
    if (Math.abs(p.y - .8) < .018 && az > .8) return [.86, .88, .92]; return c1; };
  const carM = toon(VKC, { vertexColors: true }, null, 'car', { rim: .6, gloss: .8 });
  const carGeo = (L, W, H, c1, c2, tris, seed) => { const g = netsBudget(carF, [-CH - .2, -.02, -1.0], [CH + .2, 1.55, 1.0], tris, .026); paintVerts(g, carF, carPaint(c1, c2), { inkAt: .45, step: .04, light: .2, seed });
    g.computeBoundingBox(); const b = g.boundingBox; g.scale(L / (b.max.x - b.min.x), H / (b.max.y - b.min.y), W / (b.max.z - b.min.z)); g.translate(0, -b.min.y * H / (b.max.y - b.min.y), 0); return g; };
  // a car on the road: heading -1 (away from the camera, -z) or +1 (toward it); collider is a rounded box in world metres
  const putCar = (geo, x, z, head, L, W, H, name) => { const c = solid(geo, carM, .008); c.position.set(x, 0, z); c.rotation.y = head < 0 ? Math.PI / 2 : -Math.PI / 2;
    env.collider(name || `car ${x},${z}`, P => rbox(P, [x, H / 2, z], [W / 2, H / 2, L / 2], .1)); return c; };
  const postGeo = (H, arm = .9) => merge([lathe([[.15, 0], [.12, .3], [.09, .9], [.07, H - .6], [.001, H - .58]], 14),
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, H - .6, 0), V(.05, H - .15, 0), V(arm * .5, H, 0), V(arm, H - .08, 0)]), 20, .035, 8),
    (() => { const c = lathe([[.22, 0], [.14, .1], [.03, .16], [.001, .2]], 14); c.translate(arm, H - .25, 0); return c; })()]);
  const ironM = toon('#46404e', {}, null, 'iron', { rim: .4 });
  const lampLit = toon('#ffe2a8', { emissive: new THREE.Color('#ffb860'), emissiveIntensity: .35 }, null, 'lantern');
  // shared dressing helpers (head of every place): a fleet of 1969 cars, poplars, lamp rows
  const fleet = tris => { const mk = (L, W, H, c1, c2, sd, tr) => ({ geo: carGeo(L, W, H, c1, c2, tr, sd), L, W, H });
    return [mk(4.68, 1.77, 1.44, [.55, .6, .62], [.62, .64, .66], 1, tris), mk(4.68, 1.77, 1.44, [.72, .24, .18], [.8, .78, .74], 2, tris), mk(4.68, 1.77, 1.44, [.35, .44, .5], [.9, .88, .82], 3, tris),
      mk(4.07, 1.54, 1.5, [.62, .6, .54], [.7, .68, .6], 4, tris), mk(4.07, 1.54, 1.5, [.4, .5, .56], [.72, .72, .7], 5, tris), mk(4.07, 1.54, 1.5, [.78, .72, .56], [.8, .76, .64], 6, tris)]; };
  const drop = (fl, v, x, z, head) => { const f = fl[v % fl.length]; putCar(f.geo, x, z, head, f.L, f.W, f.H); };
  let _tree = null, treeTris = 26000;
  const plant = (x, z, sc = 1, y = 0) => { if (!_tree) { const trunk = lathe([[.2, 0], [.14, 4], [.001, 6]], 8), cf = p => smin(ell(p, [0, 7, 0], [1.9, 5.5, 1.9]), ell(p, [.3, 11, .1], [1.4, 3.4, 1.4]), .8) + .05 * noise(p.x * 3, p.y * 2, p.z * 3);
      const crown = netsBudget(cf, [-3, 0, -3], [3, 15, 3], treeTris, treeTris > 40000 ? .07 : .12); paintVerts(crown, cf, (p, n) => [.38 + .06 * noise(p.x, p.y, p.z), .46, .4], { inkAt: .4, step: .08, light: .2, seed: 5 });
      _tree = { trunk, crown, tm: mat('#6b5a45', 'trunk'), cm: toon(VKC, { vertexColors: true }, null, 'crown') }; }
    const t = solid(_tree.trunk, _tree.tm, .01), c = solid(_tree.crown, _tree.cm, .012); for (const o of [t, c]) { o.position.set(x, y, z); o.scale.setScalar(sc); } };
  const lampRow = (xs, zs, H, arm, y = 0) => { const geo = postGeo(H, arm); let n = 0; for (const s of xs) for (const z of zs) { const o = solid(geo, ironM, .01); o.position.set(s, y, z); o.rotation.y = s < 0 ? 0 : Math.PI; n++;
      const ln = new THREE.Mesh(new THREE.SphereGeometry(.2, 12, 8), lampLit); ln.position.set(s - Math.sign(s) * arm, y + H - .3, z); scene.add(ln); env.collider(`lamp ${s},${z}`, P => rcone(P, [s, 0, z], [s, H, z], .2)); } return n; };
  // interiors: a plaster wall rectangle (finely sculpted), axis 'x' (wall at x = c, spanning z) or 'z' (wall at z = c, spanning x); nrm +1 faces +axis
  const wallRect = (axis, c, a0, a1, y0, y1, nrm, res, material) => { const nx = Math.max(2, Math.ceil((a1 - a0) * res)), ny = Math.max(2, Math.ceil((y1 - y0) * res)), g = new THREE.PlaneGeometry(a1 - a0, y1 - y0, nx, ny), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, .004 * noise(p.getX(i) * 5, p.getY(i) * 5, 1) + .0018 * noise(p.getX(i) * 31, p.getY(i) * 31, 2)); g.computeVertexNormals();
    const o = new THREE.Mesh(g, material); o.receiveShadow = true; o.castShadow = true; scene.add(o); const mid = (a0 + a1) / 2;
    if (axis === 'z') { o.position.set(mid, (y0 + y1) / 2, c); o.rotation.y = nrm > 0 ? 0 : Math.PI; } else { o.position.set(c, (y0 + y1) / 2, mid); o.rotation.y = nrm > 0 ? Math.PI / 2 : -Math.PI / 2; } return o; };
  // —— layout (REF.md): two lanes of 3.5 m, 2.5 m footways, 1.1 m stone parapets, arches 24 m between 3 m piers, deck 9 m over the water
  const LW = m(S.lane.cm), FW = m(S.footway.cm), PH = m(S.parapet.cm), SP = m(S.span.cm), WATER = -m(S.deck.cm), KERB = m(S.kerb.cm), LAMP = m(S.lamp.cm);
  const HX = LW + FW + .5, Z0 = 40, PIER = 3, N = 7, ZEND = Z0 - N * (SP + PIER) + PIER;   // deck half width 6.5 m, bridge ends at ZEND
  const STONE = stoneBlocks({ base: [.79, .76, .7], rows: 3, cols: 2, seed: 21 }); for (const t of [STONE.map, STONE.normal]) t.repeat.set(.34, .34);
  const stoneM = toon('#ffffff', { map: STONE.map, normalMap: STONE.normal }, null, 'stone', { rim: .2 });
  // the bridge body: one extruded profile (z, y) with seven arch tunnels, 13 m wide
  {
    const sh = new THREE.Shape(); sh.moveTo(ZEND, -10.5); sh.lineTo(Z0, -10.5); sh.lineTo(Z0, 0); sh.lineTo(ZEND, 0); sh.lineTo(ZEND, -10.5);
    const R0 = (SP * SP / 4 + 36) / 12, th = Math.asin(SP / 2 / R0);
    for (let i = 0; i < N; i++) { const a = Z0 - 1.5 - i * (SP + PIER), zc = a - SP / 2, pts = [new THREE.Vector2(a, -10.4), new THREE.Vector2(a, -7.8)];
      for (let k = 0; k <= 28; k++) { const q = -th + 2 * th * k / 28; pts.push(new THREE.Vector2(zc - R0 * Math.sin(q), -1.8 - R0 + R0 * Math.cos(q))); }
      pts.push(new THREE.Vector2(a - SP, -7.8), new THREE.Vector2(a - SP, -10.4)); sh.holes.push(new THREE.Path(pts)); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: HX * 2, bevelEnabled: false, curveSegments: 4 }); g.rotateY(-Math.PI / 2); g.translate(HX, 0, 0);
    solid(g, stoneM, .02).receiveShadow = true; env.prop('bridge arch', N, 'mid');
  }
  // water: a finely rippled sheet 9 m below the deck
  const waterM = mat('#2f4a5c', 'water', {}, { gloss: .9, rim: .3 });
  solid(heightOf((x, z) => WATER + .05 * Math.sin(x * .7 + z * .3) + .03 * Math.sin(z * 1.3 - x * .4), 520, 360, 320, 230, 0, -55), waterM, 0);
  // road, kerbs, footways, marks
  const roadM = speckM('#5d6b74', 31, 'road', { sz: 2.5 }, { gloss: .15 }), walkM = speckM('#b9b3a2', 32, 'walk', { line: 'rgba(60,50,60,.5)' });
  const L = Z0 - ZEND;
  slab(LW * 2, .5, L, 0, -.25, (Z0 + ZEND) / 2, roadM, 0, 3);
  for (const s of [-1, 1]) { slab(FW + .5, KERB + .5, L, s * (LW + (FW + .5) / 2 + .15), (KERB - .5) / 2, (Z0 + ZEND) / 2, walkM, .006, 2); slab(.3, KERB + .04, L, s * (LW + .15), KERB / 2 - .02, (Z0 + ZEND) / 2, stoneM, .006, 1.2); }
  env.prop('kerb', 2, 'fore');
  const marks = [], lineM = mat('#e8dcc0', 'mark');
  for (let z = Z0 - 2; z > ZEND; z -= 6) marks.push(B(.14, .02, 2.4, 0, .012, z - 1.2));
  for (const s of [-1, 1]) marks.push(B(.12, .02, L, s * (LW - .2), .012, (Z0 + ZEND) / 2));
  solid(merge(marks), lineM, 0).castShadow = false; env.prop('lane marking', marks.length, 'mid');
  // stone parapets with a cap and a pilaster every 6 m
  {
    const parts = [];
    for (const s of [-1, 1]) { const x = s * (HX - .25); parts.push(B(.5, PH, L, x, PH / 2, (Z0 + ZEND) / 2, 2), B(.7, .14, L, x, PH + .07, (Z0 + ZEND) / 2, 2)); for (let z = Z0 - 3; z > ZEND; z -= 6) parts.push(B(.8, PH + .3, .7, x, (PH + .3) / 2, z, 2));
      env.collider(`parapet ${s}`, P => P.y < PH + .3 ? (HX - .5 - s * P.x) : 9); }
    solid(merge(parts), stoneM, .012); env.prop('stone parapet', 2, 'fore');
  }
  // lamp posts (8.5 m, an arm over the roadway) on both footways, litter bins
  { const geo = postGeo(LAMP, 1.6), g2 = lathe([[.25, 0], [.25, .7], [.3, .8], [.001, .82]], 12); let n = 0, nb = 0;
    for (const s of [-1, 1]) for (let z = Z0 - 8; z > ZEND + 6; z -= 24) { const o = solid(geo, ironM, .01); o.position.set(s * (LW + .9), KERB, z); o.rotation.y = s < 0 ? 0 : Math.PI; n++;
      const ln = new THREE.Mesh(new THREE.SphereGeometry(.2, 12, 8), lampLit); ln.position.set(s * (LW + .9) - s * 1.6, KERB + LAMP - .3, z); scene.add(ln);
      env.collider(`lamp ${s},${z}`, P => rcone(P, [s * (LW + .9), 0, z], [s * (LW + .9), LAMP, z], .2));
      if (z % 3 === 0 || true) { const bn = solid(g2, mat('#4f5a62', 'bin', {}, { rim: .3 }), .008); bn.position.set(s * (LW + 1.6), KERB, z - 5); nb++; } }
    env.prop('lamp post', n, 'mid'); env.prop('litter bin', nb, 'fore'); }
  // cars: a Mercedes /8 sculpt and a VW Beetle sculpt, repainted per car; the cream taxi is the hero
  const MER = { L: m(S.merc.cm), W: 1.77, H: 1.44 }, BEE = { L: m(S.beetle.cm), W: 1.54, H: 1.5 };
  const merGeos = [[[.55, .6, .62], [.62, .64, .66]], [[.72, .24, .18], [.8, .78, .74]], [[.35, .44, .5], [.9, .88, .82]]].map(([c1, c2], i) => carGeo(MER.L, MER.W, MER.H, c1, c2, 170000, i));
  const beeGeos = [[[.62, .6, .54], [.7, .68, .6]], [[.4, .5, .56], [.72, .72, .7]], [[.78, .72, .56], [.8, .76, .64]]].map(([c1, c2], i) => carGeo(BEE.L, BEE.W, BEE.H, c1, c2, 130000, 10 + i));
  const QUEUE = [[1.75, 9, -1, 0], [1.75, -26, -1, 1], [1.75, -33, -1, 2], [1.75, -41, -1, 3], [1.75, -49, -1, 4], [1.75, -57, -1, 5], [1.75, -66, -1, 1], [1.75, -75, -1, 0], [1.75, -84, -1, 3],
    [-1.75, 5, 1, 2], [-1.75, -26, 1, 4], [-1.75, -34, 1, 0], [-1.75, -43, 1, 5], [-1.75, -52, 1, 1], [-1.75, -61, 1, 3], [-1.75, -70, 1, 2], [-1.75, -79, 1, 5], [-1.75, -90, 1, 0]];
  for (const [x, z, h, v] of QUEUE) { const mer = v < 3; putCar(mer ? merGeos[v] : beeGeos[v - 3], x, z, h, mer ? MER.L : BEE.L, mer ? MER.W : BEE.W, mer ? MER.H : BEE.H); }
  env.prop('queued sedan', QUEUE.length, 'mid');
  // the hero: a cream Mercedes taxi, amber roof sign and side stripe (the subject), oncoming in the left lane
  const taxi = new THREE.Group(); taxi.position.set(HERO.x, 0, HERO.z); taxi.rotation.y = -Math.PI / 2; scene.add(taxi);
  { const g = carGeo(MER.L, MER.W, MER.H, [.93, .88, .76], [.93, .88, .76], 320000, 40); solid(g, carM, .008, taxi);
    const amber = toon('#e8a21c', { emissive: new THREE.Color('#e8a21c'), emissiveIntensity: .25 }, null, 'amber', { rim: .3 });
    const sign = solid(boxUV(.5, .16, .22, 1), amber, .006, taxi); sign.position.set(-.15, MER.H + .1, 0); env.subject(sign);
    for (const s of [-1, 1]) { const st = solid(boxUV(2.2, .1, .03, 1), amber, .004, taxi); st.position.set(-.3, .7, s * (MER.W / 2 + .005)); env.subject(st); } }
  env.heroGroup(taxi); env.prop('hero cream taxi', 1, 'fore');
  // far bank: quay wall, flat town ground, hillside housing, a church tower, poplars, wooded hills
  { const zq = ZEND - 1;
    const wall = slab(400, 9.6, 6, 0, -4.8, zq - 3, stoneM, .02, 3); env.prop('far bank wall', 1, 'back');
    slab(400, .6, 220, 0, -.3, zq - 113, speckM('#b9b3a2', 55, 'bank'), 0, 3);
    slab(LW * 2, .02, 220, 0, .01, zq - 113, roadM, 0, 3);
    const roofs = ['#b5412f', '#8c5a4a', '#5d6b74'], walls = ['#e8dcc0', '#c9c3b4', '#d9cfb8'];
    for (let i = 0; i < 36; i++) { const s = i % 2 ? 1 : -1, z = zq - 14 - Math.floor(i / 2) * 9 - R() * 4, w = 8 + R() * 6, h = 9 + R() * 7; townBlock(s * (9 + w / 2 + R() * 4), z, w, h, 8 + R() * 4, walls[i % 3], roofs[i % 3], 300 + i); }
    env.prop('hillside housing', 36, 'back');
    const tower = solid(merge([B(7, 36, 7, 0, 18, 0, 5), lathe([[5.6, 0], [4.8, 3], [3, 12], [.001, 26]], 4).translate(0, 36, 0)]), toon('#ffffff', { map: facadeTex('#c9c3b4', 777) }, null, 'tower'), .02); tower.position.set(-34, 0, zq - 70); env.prop('church tower', 1, 'back');
    env.collider('church tower', P => rbox(P, [-34, 18, zq - 70], [3.5, 18, 3.5], .1));
    const hills = heightOf((x, z) => { const t = Math.max(0, (-z - (-zq + 120)) / 120); return t * t * 42 * (.6 + .5 * noise(x * .02, 0, z * .02)) + 1.4 * noise(x * .15, 0, z * .15) * t; }, 300, 300, 520, 300, 0, zq - 250);
    const hm = solid(hills, speckM('#76858d', 61, 'hill', { sz: 3 }), 0);
    const trunk = lathe([[.2, 0], [.14, 4], [.001, 6]], 8), crownF = p => smin(ell(p, [0, 7, 0], [1.9, 5.5, 1.9]), ell(p, [.3, 11, .1], [1.4, 3.4, 1.4]), .8) + .05 * noise(p.x * 3, p.y * 2, p.z * 3);
    const crown = netsBudget(crownF, [-3, 0, -3], [3, 15, 3], 26000, .12); paintVerts(crown, crownF, (p, n) => [.38 + .06 * noise(p.x, p.y, p.z), .46, .4], { inkAt: .4, step: .08, light: .2, seed: 5 });
    const crownM = toon(VKC, { vertexColors: true }, null, 'crown'); let nt = 0;
    for (const s of [-1, 1]) for (let i = 0; i < 18; i++) { const x = s * (13 + R() * 4), z = zq - 8 - i * 8; const t = solid(trunk, mat('#6b5a45', 'trunk'), .01); t.position.set(x, 0, z); const c = solid(crown, crownM, .012); c.position.set(x, 0, z); nt++; }
    env.prop('poplar tree', nt, 'back'); }
  return { update() {} };
}
