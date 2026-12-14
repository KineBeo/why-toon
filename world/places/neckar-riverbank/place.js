// places/neckar-riverbank/place.js: The bank of the Neckar in Stuttgart in 1969: a gravel footpath with benches, calm water, a (REF.md). Built with the craft kit; light, camera, fog and checks belong to the engine.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export async function build(env) {
  const { THREE, kit: K, rng, spec, scene } = env, { toon, inked } = env.look, S = spec.sizes, m = env.m;
  const { sph, ell, rcone, rbox, smin, smax, noise, netsBudget, paintVerts, canvas, texOf, normalFrom, brushwork, boxUV, lathe, planks, stoneBlocks } = K;
  const HERO = env.hero, R = rng(19690505);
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
  // —— layout (REF.md): the river flows along z; the footpath on the east bank is 3 m wide, the bank drops 2.2 m to the water; a stone bridge crosses at z = -55
  const PATH = m(S.path.cm), DROP = m(S.drop.cm), BENCH = m(S.bench.cm), BOAT = m(S.boat.cm), DECK = m(S.deck.cm), SP = m(S.span.cm), LAMP = m(S.lamp.cm);
  const WATER = -DROP, ZBR = -55, ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const terrain = (x, z) => { const bank = ss(-4.5, -1.4, x) * DROP - DROP - .6 * (1 - ss(-4.5, -1.4, x)), far = ss(-62, -70, x) * (DROP + .6);
    const hills = Math.max(0, (-x - 110) / 100) ** 2 * 55 * (.6 + .5 * noise(x * .02, 0, z * .02)), eastHills = Math.max(0, (x - 70) / 80) ** 2 * 40;
    return (x > -62 ? bank : (bank + far)) + hills + eastHills + .05 * noise(x * .4, 0, z * .4) + .02 * noise(x * 2, 0, z * 2); };
  const grassM = speckM('#a7b88a', 301, 'grass', { sz: 3, n: 9000, hi: 'rgba(225,238,180,.3)', lo: 'rgba(60,80,40,.22)' });
  solid(heightOf(terrain, 760, 520, 280, 190, -60, -50), grassM, 0).castShadow = false; env.prop('riverbank slope', 1, 'mid');
  const waterM = mat('#6f8fa6', 'water', {}, { gloss: .9, rim: .3 });
  solid(heightOf((x, z) => WATER + .04 * Math.sin(x * .8 + z * .25) + .025 * Math.sin(z * 1.4 - x * .5), 420, 340, 62, 190, -33, -50), waterM, 0);
  const gravelM = speckM('#e9e1cc', 302, 'gravel', { sz: 3, n: 9000, lo: 'rgba(90,80,60,.35)' });
  slab(PATH, .06, 190, .5, .03, -50, gravelM, 0, 2); env.prop('footpath', 1, 'mid');
  // the stone bridge in the middle distance: two arches, 24 m span, deck 6.2 m over the water
  { const STONE = stoneBlocks({ base: [.9, .87, .78], rows: 3, cols: 2, seed: 22 }); for (const t of [STONE.map, STONE.normal]) t.repeat.set(.34, .34);
    const stoneM = toon('#ffffff', { map: STONE.map, normalMap: STONE.normal }, null, 'stone', { rim: .2 }), X0 = 6, X1 = -64, R0 = (SP * SP / 4 + 2.8 * 2.8) / (2 * 2.8), th = Math.asin(SP / 2 / R0);
    const sh = new THREE.Shape(); sh.moveTo(X1, WATER - 1.3); sh.lineTo(X0, WATER - 1.3); sh.lineTo(X0, DECK - .1 + 0); sh.lineTo(X1, DECK - .1); sh.lineTo(X1, WATER - 1.3);
    for (let i = 0; i < 2; i++) { const a = -3.5 - i * (SP + 3), xc = a - SP / 2, pts = [new THREE.Vector2(a, WATER - 1.2), new THREE.Vector2(a, DECK - 4.4)];
      for (let k = 0; k <= 28; k++) { const q = -th + 2 * th * k / 28; pts.push(new THREE.Vector2(xc - R0 * Math.sin(q), DECK - 4.4 + 2.8 - R0 + R0 * Math.cos(q))); } pts.push(new THREE.Vector2(a - SP, DECK - 4.4), new THREE.Vector2(a - SP, WATER - 1.2)); sh.holes.push(new THREE.Path(pts)); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: 12, bevelEnabled: false, curveSegments: 4 }); g.translate(0, 0, ZBR - 6); solid(g, stoneM, .02);
    solid(merge([B(70, 1.1, .5, -29, DECK + .55, ZBR - 5.8, 2), B(70, 1.1, .5, -29, DECK + .55, ZBR + 5.8, 2)]), stoneM, .012);
    slab(70, .1, 11.4, -29, DECK + .02, ZBR, speckM('#5d6b74', 303, 'deck'), 0, 3);
    env.prop('stone bridge', 1, 'back'); env.collider('bridge', P => P.z > ZBR - 6.5 && P.z < ZBR + 6.5 && P.x < 8 && P.x > -65 ? Math.min(P.y - (WATER - 1.3), DECK + 1.2 - P.y) : 9); }
  // the far bank: houses on the quay, wooded hills
  { const walls = ['#e9e1cc', '#c9c3b4', '#d9cfb8'], roofs = ['#8c5a4a', '#5d6b74', '#b5412f']; let n = 0;
    for (let i = 0; i < 44; i++) { const z = 30 - Math.floor(i / 2) * 7 + R() * 2, x = -72 - (i % 2) * 12 - R() * 6; townBlock(x, z, 8 + R() * 4, 9 + R() * 8, 9, walls[i % 3], roofs[i % 3], 1200 + i); n++; }
    slab(1.2, DROP + .6, 190, -65.2, -(DROP + .6) / 2 + .0, -50, speckM('#c9c3b4', 304, 'quay'), .01, 2); env.prop('quay wall', 1, 'back'); env.prop('far bank house', n, 'back'); env.prop('wooded hill', 1, 'back'); }
  // willows (big sculpted crowns) on the bank top, benches, lamps, reeds, mooring posts
  treeTris = 110000; let nt = 0;
  for (const z of [16, -30, -44, -66, -84]) { plant(-2.3, z, 1.15, 0); nt++; env.collider(`willow ${z}`, P => rcone(P, [-2.3, 0, z], [-2.3, 6, z], .8)); }
  for (const [x, z] of [[8, 20], [9, -2], [10, -20], [9, -40], [11, -60], [10, -80], [12, 10]]) { plant(x, z, 1.1, 0); nt++; env.collider(`tree ${x},${z}`, P => rcone(P, [x, 0, z], [x, 6, z], .8)); }
  env.prop('willow tree', nt, 'mid');
  { const seat = solid(merge([B(1.8, .05, .22, 0, BENCH, -.1, .5), B(1.8, .05, .22, 0, BENCH, .14, .5), B(1.8, .05, .2, 0, BENCH + .35, .26, .5), B(1.8, .05, .2, 0, BENCH + .2, .26, .5)]), mat('#7a5c3a', 'benchWood'), .006), ends = merge([B(.05, BENCH, .5, -.85, BENCH / 2, 0, 1), B(.05, BENCH, .5, .85, BENCH / 2, 0, 1)]); let nb = 0;
    for (const z of [-3, -22, -40]) { const b = solid(merge([seat.geometry.clone(), ends]), mat('#7a5c3a', 'benchWood2'), .006); b.position.set(1.5, .05, z); b.rotation.y = Math.PI / 2 - .1; nb++; env.collider(`bench ${z}`, P => rbox(P, [1.5, BENCH, z], [.3, BENCH, .95], .05)); }
    seat.visible = false; scene.remove(seat); env.prop('bench', nb, 'fore'); }
  { const nl = lampRow([2.4], [20, 0, -25, -50], LAMP, 1.4, 0); env.prop('lamp post', nl, 'mid'); }
  { const blades = []; for (let i = 0; i < 9000; i++) { const x = -4.1 + R() * 1.6, z = -3 - R() * 44; if (Math.abs(z + 16) < 7) continue; const  hgt = .5 + R() * .7, y0 = terrain(x, z) + .02, lean = (R() - .5) * .35, w = .012;
      blades.push(new THREE.BufferGeometry().setFromPoints([V(x - w, y0, z), V(x + w, y0, z), V(x + lean, y0 + hgt, z + (R() - .5) * .2)]).toNonIndexed()); }
    const rg = merge(blades.map(g => { g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(6), 2)); return g; })); const reeds = new THREE.Mesh(rg, mat('#8a9a6a', 'reed', { side: THREE.DoubleSide }, { back: .5 })); reeds.castShadow = true; scene.add(reeds); env.prop('reed bed', 1, 'fore');
    const pst = lathe([[.1, 0], [.1, .9], [.07, 1.0], [.001, 1.02]], 16); let np = 0; for (const z of [-12, -20]) { const p = solid(pst, mat('#6b5a45', 'post'), .008); p.position.set(-3.8, terrain(-3.8, z), z); np++; } env.prop('mooring post', np, 'fore'); }
  // the hero: a red rowing boat moored a little off the bank, a rope to the post
  const boat = new THREE.Group(); boat.position.set(HERO.x, WATER + .02, HERO.z); boat.rotation.y = Math.PI / 2 + .12; scene.add(boat);
  { const HL = BOAT / 2, f = p => { const t = Math.abs(p.x) / HL, wd = .82 * Math.sqrt(Math.max(0, 1 - t * t * .86)); let d = ell(p, [0, .42, 0], [HL, .5, wd]); d = smax(d, -ell(p, [0, .62, 0], [HL - .12, .5, wd - .07]), .03); d = smax(d, p.y - .62 - .12 * t * t, .02); d = smax(d, -p.y, .02); return d; };
    const g = netsBudget(f, [-HL - .1, -.02, -.95], [HL + .1, .85, .95], 260000, .008); paintVerts(g, f, () => [.76, .29, .18], { inkAt: .5, step: .02, light: .2, seed: 12 });
    const hull = solid(g, toon(VKC, { vertexColors: true }, null, 'boatHull', { rim: .5, gloss: .6 }), .008, boat); env.subject(hull);
    solid(merge([B(.05, .06, 1.5, -.9, .62, 0, 1), B(.05, .06, 1.5, 0, .55, 0, 1), B(.05, .06, 1.5, .9, .62, 0, 1)]).rotateY(0), mat('#e9e1cc', 'thwart'), .004, boat).scale.set(1, 1, 1);
    for (const s of [-1, 1]) { const oar = solid(merge([new THREE.CylinderGeometry(.02, .02, 2.2, 8).rotateX(Math.PI / 2), B(.25, .02, .5, 0, 0, s * 1.2, 1)]), mat('#e9e1cc', 'oar'), .004, boat); oar.position.set(.3, .75, s * .5); oar.rotation.y = s * .25; } }
  env.heroGroup(boat); env.prop('hero rowing boat', 1, 'fore');
  return { update() {} };
}
