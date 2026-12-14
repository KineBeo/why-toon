// places/closed-section/place.js: A section of the new Stuttgart road in 1969 closed with a line of red and white barriers:  (REF.md). Built with the craft kit; light, camera, fog and checks belong to the engine.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export async function build(env) {
  const { THREE, kit: K, rng, spec, scene } = env, { toon, inked } = env.look, S = spec.sizes, m = env.m;
  const { sph, ell, rcone, rbox, smin, smax, noise, netsBudget, paintVerts, canvas, texOf, normalFrom, brushwork, boxUV, lathe, planks, stoneBlocks } = K;
  const HERO = env.hero, R = rng(19690303);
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
  // —— layout (REF.md): the new 4-lane road (14 m) is shut at one line by 2 m barriers (top edge 1.0 m); old 7 m streets run beside it
  const LW = m(S.lane.cm), KERB = m(S.kerb.cm), LAMP = m(S.lamp.cm), BH = m(S.barrier.cm), BL = m(S.barLen.cm), OLD = m(S.oldStreet.cm);
  const HX = LW * 2, Z0 = 40, Z1 = -300, L = Z0 - Z1, ZC = (Z0 + Z1) / 2, ZB = HERO.z, OX = HX + 2.4 + OLD / 2;   // old street centre x
  const roadM = speckM('#4f5a62', 81, 'road', { sz: 2, n: 7000 }, { gloss: .2 }), oldM = speckM('#6c7378', 82, 'old', { sz: 3, n: 9000, lo: 'rgba(30,30,40,.3)' }), walkM = speckM('#b9b3a2', 83, 'walk', { line: 'rgba(60,50,60,.5)' });
  const grassM = speckM('#9bb07a', 84, 'grass', { sz: 3, n: 9000, hi: 'rgba(210,230,170,.3)', lo: 'rgba(60,80,40,.25)' }), lineM = mat('#f4f1ea', 'mark');
  slab(HX * 2, .5, L, 0, -.25, ZC, roadM, 0, 3);
  for (const s of [-1, 1]) { slab(2.4, KERB + .02, L, s * (HX + 1.2), KERB / 2 - .01, ZC, walkM, .006, 2); slab(OLD, .5, L, s * OX, -.25, ZC, oldM, 0, 3); slab(7.0, KERB + .02, L, s * (OX + OLD / 2 + 3.5), KERB / 2 - .01, ZC, walkM, .006, 2); }
  env.prop('kerb', 2, 'fore');
  const marks = [];
  for (let z = Z0 - 2; z > Z1; z -= 9) for (const x of [-LW, LW]) marks.push(B(.12, .02, 3, x, .012, z - 1.5));
  for (const dx of [-.14, .14]) marks.push(B(.12, .02, L, dx, .012, ZC));
  for (const s of [-1, 1]) marks.push(B(.12, .02, L, s * (HX - .2), .012, ZC), B(.12, .02, L, s * OX, .012, ZC));
  solid(merge(marks), lineM, 0).castShadow = false; env.prop('lane marking', marks.length, 'mid');
  // the barrier line: legs, two striped boards (red slanted stripes are one mesh, white another), an amber lamp on every second one
  const redM = toon('#e02a1a', {}, null, 'barRed', { rim: .3 }), whiteM = toon('#f4f1ea', {}, null, 'barWhite', { rim: .3 }), amberM = toon('#ffb938', { emissive: new THREE.Color('#ffa21c'), emissiveIntensity: .45 }, null, 'amberLamp');
  const stripes = (y0, h) => { const red = [], white = [], n = Math.round(BL / .25); for (let i = 0; i < n; i++) { const x0 = -BL / 2 + i * BL / n, w = BL / n, sh = new THREE.Shape(); sh.moveTo(x0, y0); sh.lineTo(x0 + w, y0); sh.lineTo(x0 + w + h * .6, y0 + h); sh.lineTo(x0 + h * .6, y0 + h); sh.closePath();
      let g = new THREE.ExtrudeGeometry(sh, { depth: .05, bevelEnabled: false }); g.translate(0, 0, -.025); const cx = x0 + w / 2 + h * .3; (i % 2 ? white : red).push(cx > BL / 2 + .02 || cx < -BL / 2 - .02 ? new THREE.BufferGeometry() : g); } return { red: red.filter(g => g.attributes.position), white: white.filter(g => g.attributes.position) }; };
  const s1 = stripes(BH - .25, .25), s2 = stripes(BH - .55, .25);
  const barRed = merge([...s1.red, ...s2.red]), barWhite = merge([...s1.white, ...s2.white]), barLegs = merge([B(.07, BH - .1, .07, -BL / 2 + .1, (BH - .1) / 2, 0), B(.07, BH - .1, .07, BL / 2 - .1, (BH - .1) / 2, 0), B(.07, .25, .5, -BL / 2 + .1, .125, 0), B(.07, .25, .5, BL / 2 - .1, .125, 0)]);
  const lampG = new THREE.CylinderGeometry(.09, .1, .16, 12); let nbar = 0;
  for (let i = -3; i <= 3; i++) { const x = i * (BL + .2), hero = i === 0; const g = new THREE.Group(); g.position.set(x, 0, ZB); scene.add(g);
    const r = solid(barRed, redM, .006, g); solid(barWhite, whiteM, .006, g); solid(barLegs, whiteM, .006, g); if (hero) env.subject(r);
    if (i % 2 === 0) { const l = new THREE.Mesh(lampG, amberM); l.position.set(0, BH + .1, 0); g.add(l); }
    if (hero) { env.heroGroup(g); env.prop('hero barrier', 1, 'fore'); } else { nbar++; env.collider(`barrier ${i}`, P => rbox(P, [x, BH / 2, ZB], [BL / 2, BH / 2, .3], .05)); } }
  env.prop('barrier row', nbar, 'mid');
  // a 'road closed' sign (red ring, white disc) on a pole on each verge, sand heaps behind the barriers, warning lamps count
  { const pole = lathe([[.04, 0], [.04, 2.4], [.001, 2.42]], 8), ring = new THREE.CylinderGeometry(.35, .35, .03, 24), disc = new THREE.CylinderGeometry(.27, .27, .035, 24); let n = 0;
    for (const s of [-1, 1]) { const x = s * (HX - 1.0), p = solid(pole, ironM, .008); p.position.set(x, 0, ZB + 2.5); const a = solid(ring, mat('#d23a2e', 'ring'), .006); a.rotation.x = Math.PI / 2; a.position.set(x, 2.3, ZB + 2.5); const b = solid(disc, whiteM, .004); b.rotation.x = Math.PI / 2; b.position.set(x, 2.3, ZB + 2.53); n++; env.collider(`sign ${s}`, P => rcone(P, [x, 0, ZB + 2.5], [x, 2.6, ZB + 2.5], .4)); }
    env.prop('road closed sign', n, 'fore');
    const sandF = p => ell(p, [0, .4, 0], [1.8, .6, 1.4]) + .05 * noise(p.x * 3, p.y * 3, p.z * 3), sand = netsBudget(sandF, [-2.2, 0, -1.8], [2.2, 1.2, 1.8], 30000, .05); paintVerts(sand, sandF, (p, n2) => [.78, .7, .52], { inkAt: .4, step: .05, light: .2, seed: 3 });
    for (const x of [-4.5, 5.5]) { const o = solid(sand, toon(VKC, { vertexColors: true }, null, 'sand'), .01); o.position.set(x, 0, ZB - 4.5); env.collider(`sand ${x}`, P => ell(P, [x, .4, ZB - 4.5], [1.9, .7, 1.5])); }
    env.prop('sand heap', 2, 'fore'); }
  // grass verges with poplars, old houses along the old streets, the tower blocks and hills far off
  for (const s of [-1, 1]) slab(OX - OLD / 2 - HX - 2.4, .06, L, s * ((OX - OLD / 2 + HX + 2.4) / 2), -.03, ZC, grassM, 0, 3);
  let nt = 0; for (const s of [-1, 1]) for (let i = 0; i < 13; i++) { plant(s * (HX + 5), Z0 - 6 - i * 24 - (s > 0) * 11, .75); nt++; } env.prop('poplar tree', nt, 'back');
  const walls = ['#e8dcc0', '#c9c3b4', '#d9cfb8', '#b9b3a2'], roofs = ['#8c5a4a', '#5d6b74', '#b5412f']; let nh = 0;
  for (const s of [-1, 1]) for (let i = 0; i < 24; i++) { const w = 9 + R() * 6, h = 11 + R() * 6, z = Z0 - 4 - i * 14 - R() * 3; townBlock(s * (OX + OLD / 2 + 7 + w / 2), z, w, h, 10, walls[(i + (s > 0)) % 4], roofs[i % 3], 800 + nh); nh++; }
  env.prop('old town house', nh, 'mid');
  for (let i = 0; i < 8; i++) townBlock((i % 2 ? 1 : -1) * (46 + R() * 40), Z1 + 30 - i * 14, 14, 55 + R() * 20, 14, '#c9c3b4', '#5d6b74', 900 + i); env.prop('distant tower block', 8, 'back');
  solid(heightOf((x, z) => { const t = Math.max(0, (-z - 250) / 120); return t * t * 60 * (.6 + .5 * noise(x * .02, 0, z * .02)) + 1.2 * noise(x * .15, 0, z * .15) * t - .3; }, 280, 280, 600, 340, 0, Z1 - 30), speckM('#76858d', 62, 'hill', { sz: 3 }), 0); env.prop('wooded hill', 1, 'back');
  const nl = lampRow([-(OX + OLD / 2 + .6), OX + OLD / 2 + .6], [24, 0, -26, -52, -78, -104, -130], LAMP, 2.0, KERB); env.prop('lamp post', nl, 'mid');
  // old streets keep moving: a few cars on each, both ways
  const fl = fleet(90000); let nq = 0;
  for (const s of [-1, 1]) for (const dx of [-1.75, 1.75]) for (let i = 0; i < 7; i++) { const z = 22 - i * 20 - R() * 6; drop(fl, Math.floor(R() * 6), s * OX + dx, z, dx > 0 ? -1 : 1); nq++; }
  env.prop('moving car', nq, 'mid');
  return { update() {} };
}
