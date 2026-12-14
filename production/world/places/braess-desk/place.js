// places/braess-desk/place.js: A mathematician study in West Germany, 1968: an oak desk by a sunny window, an A4 sheet wi (REF.md). Built with the craft kit; light, camera, fog and checks belong to the engine.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export async function build(env) {
  const { THREE, kit: K, rng, spec, scene } = env, { toon, inked } = env.look, S = spec.sizes, m = env.m;
  const { sph, ell, rcone, rbox, smin, smax, noise, netsBudget, paintVerts, canvas, texOf, normalFrom, brushwork, boxUV, lathe, planks, stoneBlocks } = K;
  const HERO = env.hero, R = rng(19680101);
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
  // —— layout (REF.md): a 5 x 5 m study, 3 m high; a 160 x 80 cm writing desk 75 cm high; an A4 sheet; a 17.5 cm pencil; window on the left
  const DH = m(S.deskH.cm), DW = m(S.deskW.cm), DD = m(S.deskD.cm), RH = m(S.room.cm), A4 = m(S.a4.cm), PEN = m(S.pencil.cm), MUG = m(S.mug.cm), WINW = m(S.window.cm), SEAT = m(S.seat.cm);
  const RX = 2.5, ZB = -3, ZF = 2, DZ = -.8;   // room half width, back wall z, front wall z, desk centre z
  const plasterM = speckM('#efe6d2', 91, 'plaster', { n: 3000, hi: 'rgba(255,255,255,.2)', lo: 'rgba(120,100,80,.14)' }, { back: .3 });
  const WY0 = .95, WY1 = WY0 + 1.45, WZ0 = ZB + .25, WZ1 = WZ0 + WINW;       // the window opening in the left wall
  wallRect('z', ZB, -RX, RX, 0, RH, 1, 175, plasterM); wallRect('z', ZF, -RX, RX, 0, RH, -1, 40, plasterM); wallRect('x', RX, ZB, ZF, 0, RH, -1, 175, plasterM);
  wallRect('x', -RX, ZB, ZF, 0, WY0, 1, 100, plasterM); wallRect('x', -RX, ZB, ZF, WY1, RH, 1, 100, plasterM); wallRect('x', -RX, WZ1, ZF, WY0, WY1, 1, 100, plasterM); wallRect('x', -RX, ZB, WZ0, WY0, WY1, 1, 100, plasterM);
  env.prop('plaster wall', 1, 'back');
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(RX * 2, ZF - ZB), plasterM); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, RH, (ZB + ZF) / 2); scene.add(ceil);
  // parquet floor: a fine sculpted sheet with plank texture
  { const PK = planks({ base: [.55, .38, .22], n: 6, seed: 7 }); for (const t of [PK.map, PK.normal]) t.repeat.set(2.5, 2.5);
    const g = new THREE.PlaneGeometry(RX * 2, ZF - ZB, 700, 500); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, .0015 * noise(p.getX(i) * 40, 0, p.getZ(i) * 40)); g.computeVertexNormals(); g.translate(0, 0, (ZB + ZF) / 2);
    const f = new THREE.Mesh(g, toon('#ffffff', { map: PK.map, normalMap: PK.normal }, null, 'parquet', { gloss: .3 })); f.receiveShadow = true; scene.add(f); }
  // window: white frame, cross bars, sill; outside the old town of Stuttgart
  { const fr = mat('#efe6d2', 'frame'), parts = [B(.07, WY1 - WY0, WINW, -RX, (WY0 + WY1) / 2, (WZ0 + WZ1) / 2, 1), B(.06, .07, WINW, -RX, (WY0 + WY1) / 2, (WZ0 + WZ1) / 2, 1)]; 
    solid(merge([B(.12, .06, WINW + .2, -RX + .02, WY0 - .03, (WZ0 + WZ1) / 2), B(.06, .06, WINW + .1, -RX, WY1 + .03, (WZ0 + WZ1) / 2), B(.06, WY1 - WY0, .06, -RX, (WY0 + WY1) / 2, WZ0 + .03), B(.06, WY1 - WY0, .06, -RX, (WY0 + WY1) / 2, WZ1 - .03), B(.06, .05, WINW, -RX, (WY0 + WY1) / 2, (WZ0 + WZ1) / 2), B(.05, WY1 - WY0, .05, -RX, (WY0 + WY1) / 2, (WZ0 + WZ1) / 2)]), fr, .006);
    env.prop('window', 1, 'back');
    slab(80, .2, 80, -RX - 42, -.1, -10, speckM('#b9b3a2', 92, 'out'), 0, 3);
    const walls = ['#e8dcc0', '#c9c3b4', '#d9cfb8'], roofs = ['#8c5a4a', '#5d6b74', '#b5412f']; let n = 0; for (let i = 0; i < 14; i++) { townBlock(-RX - 14 - R() * 12 - (i % 3) * 6, -2 - Math.floor(i / 2) * 6 + R() * 2, 9 + R() * 4, 10 + R() * 8, 9, walls[i % 3], roofs[i % 3], 1000 + i); n++; }
    env.prop('city roofs outside', n, 'back'); }
  // the desk: oak top, pedestal drawers, legs
  const WOOD = planks({ base: [.47, .35, .22], n: 3, seed: 5 }), woodM = toon('#ffffff', { map: WOOD.map, normalMap: WOOD.normal }, null, 'wood', { rim: .2 });
  slab(DW, .04, DD, 0, DH - .02, DZ, woodM, .006, .4); slab(.45, DH - .04, DD - .06, DW / 2 - .26, (DH - .04) / 2, DZ, woodM, .006, .4);
  for (const x of [-DW / 2 + .06]) for (const z of [DZ - DD / 2 + .06, DZ + DD / 2 - .06]) slab(.06, DH - .04, .06, x, (DH - .04) / 2, z, woodM, .006);
  slab(DW - .5, .22, .02, -.22, DH - .15, DZ - DD / 2 + .05, woodM, .006);
  env.collider('desk', P => rbox(P, [0, DH / 2 - .02, DZ], [DW / 2, DH / 2 - .02, DD / 2], .02)); env.prop('writing desk', 1, 'mid');
  // chair: bentwood style, sculpted (SDF), pulled out in front of the desk
  { const cx = .38, cz = DZ + 1.1, f = p => { let d = rbox(p, [0, SEAT, 0], [.23, .025, .22], .02); d = smin(d, rbox(p, [0, SEAT + .3, .21], [.21, .17, .018], .02), .03); for (const sx of [-1, 1]) for (const sz of [-1, 1]) d = Math.min(d, rcone(p, [sx * .19, 0, sz * .18], [sx * .21, SEAT, sz * .2], .018, .02));
      d = Math.min(d, rcone(p, [-.19, SEAT, .2], [-.19, SEAT + .46, .22], .016), rcone(p, [.19, SEAT, .2], [.19, SEAT + .46, .22], .016)); return d; };
    const g = netsBudget(f, [-.3, 0, -.3], [.3, SEAT + .55, .3], 90000, .006); paintVerts(g, f, () => [.45, .32, .2], { inkAt: .45, step: .02, light: .2, seed: 9 });
    const c = solid(g, toon(VKC, { vertexColors: true }, null, 'chair'), .006); c.position.set(cx, 0, cz); c.rotation.y = Math.PI * .3; env.collider('chair', P => rbox(P, [cx, .5, cz], [.3, .5, .3], .05)); env.prop('chair', 1, 'fore'); }
  // desk lamp (grey enamel, cream shade) at the back right
  { const lx = .62, lz = DZ - .28, ym = new THREE.Group(); ym.position.set(lx, DH, lz); scene.add(ym); const gm = mat('#2c2c2c', 'lampMetal', {}, { rim: .4, gloss: .5 });
    solid(lathe([[.1, 0], [.1, .02], [.04, .05], [.02, .12], [.001, .13]], 200), gm, .006, ym);
    const arm = solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, .1, 0), V(-.04, .34, .02), V(-.16, .5, .05), V(-.3, .5, .08)]), 60, .012, 12), gm, .004, ym);
    const sh = solid(lathe([[.03, 0], [.08, .06], [.14, .16], [.145, .17], [.13, .17], [.075, .06], [.025, .02]], 220), mat('#efe6d2', 'shade', { side: THREE.DoubleSide }, { back: .6 }), .005, ym); sh.position.set(-.3, .38, .08); sh.rotation.z = .35;
    env.collider('lamp', P => Math.min(rcone(P, [lx, DH, lz], [lx - .04, DH + .34, lz + .02], .12), sph(P, [lx - .3, DH + .46, lz + .08], .18))); env.prop('desk lamp', 1, 'mid'); }
  // books on the desk (palette colours) and a bookshelf on the back wall
  { const cols = ['#7a5c3a', '#2c2c2c', '#3e5a7a', '#efe6d2', '#a2552f']; let y = DH; for (let i = 0; i < 5; i++) { const h = .03 + R() * .02; const b = slab(.26 - R() * .03, h, .19, -.62 + R() * .02, y + h / 2, DZ - .2, mat(cols[i], 'bk' + i), .005, 1); b.rotation.y = (R() - .5) * .3; y += h; } env.prop('book stack', 1, 'fore');
    const shelf = [B(1.6, 1.9, .03, 0, .95, ZB + .02, .5)], bk = []; for (let r = 0; r < 4; r++) { shelf.push(B(1.6, .03, .28, 0, .35 + r * .45, ZB + .16, 1)); for (let i = 0; i < 26; i++) bk.push(B(.035 + R() * .03, .26 + R() * .08, .2, -.74 + i * .058, .38 + r * .45 + .15, ZB + .17, 1)); }
    shelf.push(B(.03, 1.9, .28, -.8, .95, ZB + .16, 1), B(.03, 1.9, .28, .8, .95, ZB + .16, 1)); solid(merge(shelf), woodM, .006); solid(merge(bk), mat('#7a5c3a', 'bkcol', { vertexColors: false }), .004); env.prop('bookshelf', 1, 'back'); }
  // mug, inkwell with ink (the 'ink pot'), pencil
  { const mug = solid(merge([lathe([[.001, 0], [.04, 0], [.043, .004], [.043, MUG], [.039, MUG], [.039, .008], [.001, .008]], 256), new THREE.TorusGeometry(.025, .005, 20, 40, Math.PI).rotateZ(-Math.PI / 2).translate(.043, MUG / 2, 0)]), mat('#efe6d2', 'mug', {}, { gloss: .7, rim: .3 }), .004); mug.position.set(.36, DH, DZ + .05); env.prop('coffee mug', 1, 'fore');
    const ink = solid(lathe([[.001, 0], [.04, 0], [.04, .06], [.02, .075], [.016, .09], [.016, .105], [.001, .105]], 256), mat('#2c2c2c', 'ink', {}, { gloss: .9, rim: .4 }), .004); ink.position.set(-.34, DH, DZ + .1); env.prop('ink pot', 1, 'fore'); }
  // the hero: an A4 sheet with a hand-drawn road network (dots and lines), a red pencil laid on it
  const sheet = new THREE.Group(); sheet.position.set(.02, DH + .002, DZ + .22); sheet.rotation.y = -.12; scene.add(sheet);
  { const tex = texOf(canvas(1024, 1448, (c, w, h) => { const r = rng(1968); c.fillStyle = '#f2ead7'; c.fillRect(0, 0, w, h); brushwork(c, w, h, r, { blobs: 20, strokes: 30, a: .04 });
      c.strokeStyle = 'rgba(70,90,140,.25)'; c.lineWidth = 1.5; for (let y = 160; y < h; y += 44) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      const N = { S: [150, 520], A: [512, 250], B: [512, 790], T: [880, 520] }, E = [['S', 'A', 'x / 100'], ['S', 'B', '45'], ['A', 'T', '45'], ['B', 'T', 'x / 100'], ['A', 'B', '0']];
      const wob = (a, b) => { c.beginPath(); c.moveTo(...a); for (let i = 1; i <= 12; i++) { const t = i / 12; c.lineTo(a[0] + (b[0] - a[0]) * t + (r() - .5) * 5, a[1] + (b[1] - a[1]) * t + (r() - .5) * 5); } c.stroke(); };
      c.strokeStyle = '#2c2c2c'; c.lineWidth = 7; c.lineCap = 'round'; c.fillStyle = '#2c2c2c'; c.font = '800 54px "Baloo 2"'; c.textAlign = 'center';
      for (const [a, b, lab] of E) { wob(N[a], N[b]); const mx = (N[a][0] + N[b][0]) / 2, my = (N[a][1] + N[b][1]) / 2, dx = a === 'A' && b === 'B' ? 70 : (N[a][1] < N[b][1] ? -1 : 1) * 0; c.fillText(lab, mx + (a === 'A' && b === 'B' ? 90 : (a === 'S' ? -70 : 70) * (b === 'A' || a === 'B' ? 1 : 1)), my + (a === 'A' && b === 'B' ? 18 : (b === 'A' || a === 'B' ? -30 : 50))); }
      for (const [k, [x, y]] of Object.entries(N)) { c.beginPath(); c.arc(x, y, 26, 0, 7); c.fill(); c.fillText(k === 'S' ? 'Start' : k === 'T' ? 'Ziel' : k, x, y + (k === 'B' ? 90 : -45)); }
      c.fillStyle = '#2c2c2c'; c.font = '700 40px "Baloo 2"'; c.textAlign = 'left'; c.fillText('Fahrzeit je Strasse, 4000 Fahrer', 70, 110);
      c.strokeStyle = 'rgba(194,59,42,.85)'; c.lineWidth = 9; wob(N.S, N.A); wob(N.A, N.B); wob(N.B, N.T); }));
    const g = new THREE.PlaneGeometry(A4 * .707, A4, 100, 140); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, .0015 * Math.sin(p.getX(i) * 40) + .002 * Math.max(0, p.getZ(i) - .08) * 6);
    g.computeVertexNormals(); const o = new THREE.Mesh(g, toon('#ffffff', { map: tex }, null, 'sheet', { rim: .2 })); o.receiveShadow = o.castShadow = true; sheet.add(o); inked(o, .0015);
    const penCol = new THREE.Group(); penCol.position.set(.0, .005, .05); penCol.rotation.y = .5; sheet.add(penCol);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(.0037, .0037, PEN - .025, 6), toon('#d82a18', {}, null, 'pencil', { rim: .3, gloss: .5 })); body.rotation.z = Math.PI / 2; body.castShadow = true; penCol.add(body); inked(body, .0008); env.subject(body);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(.0037, .025, 6), toon('#e2c79a', {}, null, 'pencilWood')); tip.rotation.z = Math.PI / 2; tip.position.x = (PEN - .025) / 2 + .0125; penCol.add(tip); inked(tip, .0008);
    // the sheet's lower pad of loose papers
    for (let i = 0; i < 3; i++) { const q = new THREE.Mesh(new THREE.PlaneGeometry(A4 * .707, A4, 40, 56).rotateX(-Math.PI / 2), mat('#f2ead7', 'loose' + i, { side: THREE.DoubleSide })); q.position.set(-.4 + i * .01, DH + .002 + i * .0008, DZ + .1 - i * .03); q.rotation.y = .3 + i * .22; q.receiveShadow = true; scene.add(q); } env.prop('loose sheet', 3, 'fore');
    env.heroGroup(sheet); env.prop('hero road-network sheet', 1, 'fore'); env.prop('red pencil', 1, 'fore'); }
  return { update() {} };
}
