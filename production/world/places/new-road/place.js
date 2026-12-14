// places/new-road/place.js: A newly built Stuttgart city road in 1969: fresh dark asphalt, white lane lines, four lane (REF.md). Built with the craft kit; light, camera, fog and checks belong to the engine.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export async function build(env) {
  const { THREE, kit: K, rng, spec, scene } = env, { toon, inked } = env.look, S = spec.sizes, m = env.m;
  const { sph, ell, rcone, rbox, smin, smax, noise, netsBudget, paintVerts, canvas, texOf, normalFrom, brushwork, boxUV, lathe, planks, stoneBlocks } = K;
  const HERO = env.hero, R = rng(19690202);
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
  // —— layout (REF.md): four lanes of 3.5 m, 3 m footways, 12 cm lane lines, 9 m lamps, 3 m storeys; the road runs away along -z
  const LW = m(S.lane.cm), FW = m(S.footway.cm), KERB = m(S.kerb.cm), LAMP = m(S.lamp.cm), STY = m(S.storey.cm), LINE = m(S.line.cm);
  const HX = LW * 2, Z0 = 40, Z1 = -300, L = Z0 - Z1, ZC = (Z0 + Z1) / 2;   // roadway ±7 m
  const roadM = speckM('#2b2d30', 71, 'road', { sz: 2, n: 7000, hi: 'rgba(200,200,205,.14)', lo: 'rgba(0,0,10,.25)' }, { gloss: .22 }), walkM = speckM('#8a9aa6', 72, 'walk', { line: 'rgba(40,40,50,.5)' });
  const lineM = mat('#f2f0e8', 'mark'), STONE = stoneBlocks({ base: [.62, .62, .62], rows: 1, cols: 1, seed: 12 }), curbM = toon('#ffffff', { map: STONE.map, normalMap: STONE.normal }, null, 'curb');
  slab(HX * 2, .5, L, 0, -.25, ZC, roadM, 0, 3);
  for (const s of [-1, 1]) { slab(FW + 6, KERB, L, s * (HX + .2 + (FW + 6) / 2), KERB / 2 - .02, ZC, walkM, .006, 2); slab(.2, KERB + .04, L, s * (HX + .1), KERB / 2, ZC, curbM, .006, 1.5); }
  env.prop('kerb', 2, 'fore');
  const marks = [];
  for (let z = Z0 - 2; z > Z1; z -= 9) for (const x of [-LW, LW]) marks.push(B(LINE, .02, 3, x, .012, z - 1.5));
  for (const dx of [-.14, .14]) marks.push(B(LINE, .02, L, dx, .012, ZC));
  for (const s of [-1, 1]) marks.push(B(LINE, .02, L, s * (HX - .2), .012, ZC));
  solid(merge(marks), lineM, 0).castShadow = false; env.prop('lane marking', marks.length, 'mid');
  // 1960s apartment blocks both sides, tower blocks far off, wooded hills beyond
  const walls = ['#e8dcc0', '#c9c3b4', '#8a9aa6', '#d9cfb8'], roofs = ['#8c5a4a', '#5d6b74', '#b5412f']; let nb = 0;
  for (const s of [-1, 1]) for (let i = 0; i < 22; i++) { const w = 12 + R() * 5, h = (5 + Math.floor(R() * 3)) * STY, z = Z0 - 6 - i * 15; townBlock(s * (HX + FW + 9 + w / 2), z, w, h, 12, walls[(i + (s > 0)) % 4], roofs[i % 3], 400 + nb); nb++; }
  env.prop('apartment block', nb, 'mid');
  for (let i = 0; i < 8; i++) townBlock((i % 2 ? 1 : -1) * (40 + R() * 40), Z1 + 30 - i * 14, 14, 55 + R() * 20, 14, '#c9c3b4', '#5d6b74', 500 + i); env.prop('distant tower block', 8, 'back');
  for (let i = 0; i < 40; i++) townBlock((i % 2 ? 1 : -1) * (60 + R() * 70), Z1 + 60 - i * 5, 10, 9 + R() * 6, 10, walls[i % 4], roofs[i % 3], 600 + i); env.prop('hillside housing', 40, 'back');
  solid(heightOf((x, z) => { const t = Math.max(0, (-z - 250) / 120); return t * t * 60 * (.6 + .5 * noise(x * .02, 0, z * .02)) + 1.2 * noise(x * .15, 0, z * .15) * t - .3; }, 280, 280, 600, 340, 0, Z1 - 30), speckM('#76858d', 62, 'hill', { sz: 3 }), 0); env.prop('wooded hill', 1, 'back');
  let nt = 0; for (const s of [-1, 1]) for (let i = 0; i < 14; i++) { plant(s * (HX + 2.0), Z0 - 14 - i * 22 - (s > 0) * 8, .8); nt++; } env.prop('poplar tree', nt, 'back');
  const nl = lampRow([-(HX + .6), HX + .6], [24, 2, -20, -42, -64, -86, -108, -130, -152], LAMP, 2.2, KERB); env.prop('lamp post', nl, 'mid');
  // bus stop signs and litter bins on the footways
  { const pole = lathe([[.04, 0], [.04, 2.6], [.001, 2.62]], 8), disc = new THREE.CylinderGeometry(.3, .3, .03, 20), bin = lathe([[.25, 0], [.25, .7], [.3, .8], [.001, .82]], 12); let a = 0, b = 0;
    for (const s of [-1, 1]) for (const z of [10, -35, -70]) { const p = solid(pole, ironM, .008); p.position.set(s * (HX + 1.4), KERB, z); const d = solid(disc, mat('#e8dcc0', 'busdisc'), .006); d.rotation.x = Math.PI / 2; d.position.set(s * (HX + 1.4), KERB + 2.5, z); a++;
      const bn = solid(bin, mat('#4f5a62', 'bin', {}, { rim: .3 }), .008); bn.position.set(s * (HX + 1.3), KERB, z - 4); b++; }
    env.prop('bus stop sign', a, 'fore'); env.prop('litter bin', b, 'fore'); }
  // the jam: every lane bumper to bumper; the red Beetle is the hero
  const fl = fleet(60000); let nq = 0;
  for (const x of [-5.25, -1.75, 1.75, 5.25]) for (let i = 0; i < 17; i++) { const z = 12 - i * 6.3 - R() * .8; if (x === 1.75 && Math.abs(z - HERO.z) < 6.5) continue; drop(fl, Math.floor(R() * 6), x, z, x > 0 ? -1 : 1); nq++; }
  env.prop('queued car', nq, 'mid');
  const bee = new THREE.Group(); bee.position.set(HERO.x, 0, HERO.z); bee.rotation.y = Math.PI / 2; scene.add(bee);
  { const g = carGeo(4.07, 1.54, 1.5, [.76, .23, .16], [.76, .23, .16], 300000, 41); env.subject(solid(g, carM, .008, bee)); }
  env.heroGroup(bee); env.prop('hero red car', 1, 'fore');
  return { update() {} };
}
