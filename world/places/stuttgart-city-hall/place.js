// places/stuttgart-city-hall/place.js: An office in Stuttgart city hall in 1969: a wide walnut desk with a telephone, and a city  (REF.md). Built with the craft kit; light, camera, fog and checks belong to the engine.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export async function build(env) {
  const { THREE, kit: K, rng, spec, scene } = env, { toon, inked } = env.look, S = spec.sizes, m = env.m;
  const { sph, ell, rcone, rbox, smin, smax, noise, netsBudget, paintVerts, canvas, texOf, normalFrom, brushwork, boxUV, lathe, planks, stoneBlocks } = K;
  const HERO = env.hero, R = rng(19690404);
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
  // —— layout (REF.md): a 6 x 5 m office in the 1956 Stuttgart city hall, 3.3 m high; a 2 m desk 75 cm high; a 140 cm road map on the back wall
  const DH = m(S.deskH.cm), DW = m(S.deskW.cm), DD = m(S.deskD.cm), RH = m(S.room.cm), MAPW = m(S.map.cm), MAPH = MAPW * .72, PH = m(S.phone.cm), CAB = m(S.cabinet.cm), WINW = m(S.window.cm), SEAT = m(S.seat.cm);
  const VCX = 1.1, VCZ = .3, VCR = Math.PI * .1;
  const RX = 3.0, ZB = -3, ZF = 2, DX = .4, DZ = -1.5, MX = .6, MY = 1.62;
  const plasterM = speckM('#d9cfb8', 191, 'plaster', { n: 3000, hi: 'rgba(255,255,255,.2)', lo: 'rgba(120,100,80,.14)' }, { back: .3 });
  const WY0 = .95, WY1 = 2.4, WZ0 = -2.3, WZ1 = WZ0 + WINW;
  const DR0 = -1.5, DR1 = -.6, DRH = 2.1;
  wallRect('z', ZB, -RX, DR0, 0, RH, 1, 175, plasterM); wallRect('z', ZB, DR1, RX, 0, RH, 1, 175, plasterM); wallRect('z', ZB, DR0, DR1, DRH, RH, 1, 175, plasterM);
  // the door to the corridor: an open doorway in the back wall, a 1.7 m wide corridor 5 m deep, a window at its far end (the back depth of the room)
  { const cw = mat('#cfc6ad', 'corridorWall'), CZ = ZB - 5, cx0 = DR0 - .35, cx1 = DR1 + .35, win = toon('#fff4d8', { emissive: new THREE.Color('#fff0cc'), emissiveIntensity: .9 }, null, 'corridorWin');
    wallRect('x', cx0, CZ, ZB, 0, RH, 1, 60, plasterM); wallRect('x', cx1, CZ, ZB, 0, RH, -1, 60, plasterM);
    const cf = new THREE.Mesh(new THREE.PlaneGeometry(cx1 - cx0, 5), speckM('#8a7a62', 193, 'corridorFloor')); cf.rotation.x = -Math.PI / 2; cf.position.set((cx0 + cx1) / 2, 0, ZB - 2.5); cf.receiveShadow = true; scene.add(cf);
    const cc = new THREE.Mesh(new THREE.PlaneGeometry(cx1 - cx0, 5), plasterM); cc.rotation.x = Math.PI / 2; cc.position.set((cx0 + cx1) / 2, RH, ZB - 2.5); scene.add(cc);
    wallRect('z', CZ, cx0, cx1, 0, RH, 1, 60, plasterM); slab(1.1, 1.4, .02, (cx0 + cx1) / 2, 1.5, CZ + .02, win, 0, 1);
    slab(.06, DRH, .1, DR0 - .03, DRH / 2, ZB, cw, .006); slab(.06, DRH, .1, DR1 + .03, DRH / 2, ZB, cw, .006); slab(DR1 - DR0 + .12, .06, .1, (DR0 + DR1) / 2, DRH + .03, ZB, cw, .006);
    env.prop('corridor door', 1, 'back'); } wallRect('z', ZF, -RX, RX, 0, RH, -1, 40, plasterM); wallRect('x', RX, ZB, ZF, 0, RH, -1, 175, plasterM);
  wallRect('x', -RX, ZB, ZF, 0, WY0, 1, 100, plasterM); wallRect('x', -RX, ZB, ZF, WY1, RH, 1, 100, plasterM); wallRect('x', -RX, WZ1, ZF, WY0, WY1, 1, 100, plasterM); wallRect('x', -RX, ZB, WZ0, WY0, WY1, 1, 100, plasterM);
  env.prop('plaster wall', 1, 'back');
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(RX * 2, ZF - ZB), plasterM); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, RH, (ZB + ZF) / 2); scene.add(ceil);
  { const PK = planks({ base: [.42, .35, .27], n: 6, seed: 17 }); for (const t of [PK.map, PK.normal]) t.repeat.set(3, 3);
    const g = new THREE.PlaneGeometry(RX * 2, ZF - ZB, 760, 520); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, .0015 * noise(p.getX(i) * 40, 0, p.getZ(i) * 40)); g.computeVertexNormals(); g.translate(0, 0, (ZB + ZF) / 2);
    const f = new THREE.Mesh(g, toon('#ffffff', { map: PK.map, normalMap: PK.normal }, null, 'parquet', { gloss: .3 })); f.receiveShadow = true; scene.add(f); }
  { const fr = mat('#d9cfb8', 'frame'), cz = (WZ0 + WZ1) / 2;
    solid(merge([B(.12, .06, WINW + .2, -RX + .02, WY0 - .03, cz), B(.06, .06, WINW + .1, -RX, WY1 + .03, cz), B(.06, WY1 - WY0, .06, -RX, (WY0 + WY1) / 2, WZ0 + .03), B(.06, WY1 - WY0, .06, -RX, (WY0 + WY1) / 2, WZ1 - .03), B(.06, .05, WINW, -RX, (WY0 + WY1) / 2, cz), B(.05, WY1 - WY0, .05, -RX, (WY0 + WY1) / 2, cz)]), fr, .006);
    env.prop('window', 1, 'back'); slab(80, .2, 80, -RX - 42, -.1, -10, speckM('#b9b3a2', 192, 'out'), 0, 3);
    const walls = ['#e8dcc0', '#c9c3b4', '#d9cfb8'], roofs = ['#8c5a4a', '#5d6b74', '#b5412f']; let n = 0; for (let i = 0; i < 14; i++) { townBlock(-RX - 14 - R() * 12 - (i % 3) * 6, -2 - Math.floor(i / 2) * 6 + R() * 2, 9 + R() * 4, 10 + R() * 8, 9, walls[i % 3], roofs[i % 3], 1100 + i); n++; }
    env.prop('city roofs outside', n, 'back'); }
  // the director's desk (walnut), a chair behind it, a filing cabinet, a coat stand
  const WOOD = planks({ base: [.4, .3, .2], n: 3, seed: 15 }), woodM = toon('#ffffff', { map: WOOD.map, normalMap: WOOD.normal }, null, 'wood', { rim: .2 });
  slab(DW, .04, DD, DX, DH - .02, DZ, woodM, .006, .4); slab(.5, DH - .04, DD - .06, DX + DW / 2 - .28, (DH - .04) / 2, DZ, woodM, .006, .4); slab(.5, DH - .04, DD - .06, DX - DW / 2 + .28, (DH - .04) / 2, DZ, woodM, .006, .4);
  slab(DW - 1.1, .3, .02, DX, DH - .19, DZ - DD / 2 + .05, woodM, .006);
  env.collider('desk', P => rbox(P, [DX, DH / 2 - .02, DZ], [DW / 2, DH / 2 - .02, DD / 2], .02)); env.prop('writing desk', 1, 'mid');
  { const cx = DX, cz = DZ - 1.0, f = p => { let d = rbox(p, [0, SEAT, 0], [.25, .03, .24], .03); d = smin(d, rbox(p, [0, SEAT + .33, .22], [.23, .2, .025], .03), .04); d = Math.min(d, rcone(p, [0, 0, 0], [0, SEAT, 0], .03)); for (let a = 0; a < 5; a++) d = Math.min(d, rcone(p, [0, .04, 0], [Math.sin(a * 1.2566) * .24, .03, Math.cos(a * 1.2566) * .24], .016));
      return d; };
    const g = netsBudget(f, [-.32, 0, -.3], [.32, SEAT + .6, .32], 90000, .006); paintVerts(g, f, () => [.36, .26, .17], { inkAt: .45, step: .02, light: .2, seed: 9 });
    const c = solid(g, toon(VKC, { vertexColors: true }, null, 'chair'), .006); c.position.set(cx, 0, cz); c.rotation.y = Math.PI * 1.05; env.collider('chair', P => rbox(P, [cx, .5, cz], [.3, .5, .3], .05)); env.prop('chair', 1, 'mid');
    // the visitor's chair, back to the lens, drawn up to the desk: the foreground of the shot
    const v = solid(g, c.material, .006); v.position.set(VCX, 0, VCZ); v.rotation.y = VCR; v.scale.setScalar(1.1); env.collider('visitor chair', P => rbox(P, [VCX, .5, VCZ], [.35, .6, .35], .05)); env.prop('visitor chair', 1, 'fore'); }
  { const cb = []; cb.push(B(.5, CAB, .6, 0, CAB / 2, 0, 1)); const cg = solid(merge(cb), mat('#8a8f90', 'cab', {}, { rim: .3 }), .008); cg.position.set(RX - .5, 0, ZB + .5);
    for (let i = 0; i < 4; i++) { const h = solid(boxUV(.2, .03, .03, 1), mat('#4f5a62', 'hdl'), .004); h.position.set(RX - .5 - .0, .2 + i * .32, ZB + .5 + .31); }
    env.collider('cabinet', P => rbox(P, [RX - .5, CAB / 2, ZB + .5], [.25, CAB / 2, .3], .02)); env.prop('filing cabinet', 1, 'mid');
    const stand = solid(merge([lathe([[.2, 0], [.2, .03], [.03, .06], [.025, 1.6], [.06, 1.62], [.001, 1.7]], 24), ...[0, 1.2, 2.4, 3.6, 4.8].map(a => new THREE.CylinderGeometry(.012, .012, .25, 8).rotateZ(Math.PI / 2 - .5).translate(Math.cos(a) * .1, 1.62, Math.sin(a) * .1))]), woodM, .006); stand.position.set(RX - 1.2, 0, ZB + .4); env.collider('coat stand', P => rcone(P, [RX - 1.2, 0, ZB + .4], [RX - 1.2, 1.7, ZB + .4], .25)); env.prop('coat stand', 1, 'back'); }
  { const lx = DX - .9, lz = DZ - .3, ym = new THREE.Group(); ym.position.set(lx, DH, lz); scene.add(ym); const gm = mat('#6b5a45', 'lampMetal', {}, { rim: .4, gloss: .5 });
    solid(lathe([[.1, 0], [.1, .02], [.04, .05], [.02, .4], [.001, .42]], 200), gm, .006, ym); solid(lathe([[.03, 0], [.1, .06], [.17, .2], [.15, .21], [.08, .07], [.025, .02]], 220), mat('#d9cfb8', 'shade', { side: THREE.DoubleSide }, { back: .6 }), .005, ym).position.set(0, .36, 0);
    env.collider('lamp', P => rcone(P, [lx, DH, lz], [lx, DH + .5, lz], .17)); env.prop('desk lamp', 1, 'mid'); }
  // on the desk: a dial telephone, a blotter, a stack of papers
  { const ph = new THREE.Group(); ph.position.set(DX + .55, DH, DZ + .08); scene.add(ph); const pm = mat('#6b5a45', 'phone', {}, { gloss: .7, rim: .3 });
    solid(lathe([[.001, 0], [.12, 0], [.125, .02], [.1, .06], [.04, PH * .8], [.001, PH * .8]], 128), pm, .005, ph);
    solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.09, PH * .82, 0), V(-.08, PH * .9, 0), V(0, PH, 0), V(.08, PH * .9, 0), V(.09, PH * .82, 0)]), 40, .016, 14), pm, .005, ph);
    const dial = solid(new THREE.CylinderGeometry(.055, .055, .008, 40), mat('#efe6d2', 'dial'), .003, ph); dial.position.set(0, PH * .55, .0); dial.rotation.x = .9; env.prop('telephone', 1, 'fore');
    const bl = slab(.6, .01, .42, DX - .2, DH + .005, DZ + .15, mat('#3e5a7a', 'blotter'), .004, 1); bl.rotation.y = .06; env.prop('blotter', 1, 'fore');
    const stack = []; for (let i = 0; i < 18; i++) stack.push(B(.21 + R() * .01, .0012, .297, 0, i * .0012 + .0006, 0, 1)); const sp = solid(merge(stack), mat('#efe6d2', 'papers'), .004); sp.position.set(DX - .85, DH + .01, DZ + .1); sp.rotation.y = .2; env.prop('paper stack', 1, 'fore'); }
  // the hero: a city road map pinned to the back wall, the planned road in red tape (the subject), pins
  const map = new THREE.Group(); map.position.set(MX, MY, ZB + .012); scene.add(map);
  { const RT = [[.04, .78], [.2, .7], [.34, .58], [.5, .5], [.66, .46], [.82, .36], [.96, .3]], ROADS = [[[0, .2], [.3, .3], [.55, .22], [1, .26]], [[.1, 1], [.22, .62], [.18, .3], [.26, 0]], [[.5, 1], [.52, .5], [.62, .25], [.7, 0]], [[.84, 1], [.8, .6], [.9, .35], [1, .2]], [[0, .55], [.3, .6], [.58, .8], [1, .78]], [[.35, 1], [.4, .75], [.38, .45]]];
    const tex = texOf(canvas(1400, 1008, (c, w, h) => { const r = rng(1969); c.fillStyle = '#e8dfc8'; c.fillRect(0, 0, w, h); brushwork(c, w, h, r, { blobs: 24, strokes: 40, a: .05 });
      c.fillStyle = 'rgba(155,176,122,.5)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w * .35, 0); c.quadraticCurveTo(w * .25, h * .3, 0, h * .4); c.fill(); c.beginPath(); c.moveTo(w, h); c.lineTo(w * .6, h); c.quadraticCurveTo(w * .8, h * .8, w, h * .7); c.fill();
      c.strokeStyle = '#3e5a7a'; c.lineWidth = 46; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, h * .9); c.bezierCurveTo(w * .25, h * .75, w * .4, h * .98, w * .6, h * .86); c.bezierCurveTo(w * .8, h * .74, w * .9, h * .92, w, h * .8); c.stroke();
      c.strokeStyle = 'rgba(62,90,122,.3)'; c.lineWidth = 6; for (let y = 0; y < h; y += 56) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } for (let x = 0; x < w; x += 56) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      c.strokeStyle = '#6b5a45'; for (const q of ROADS) { c.lineWidth = 14; c.beginPath(); q.forEach(([u, v], i) => i ? c.lineTo(u * w, (1 - v) * h) : c.moveTo(u * w, (1 - v) * h)); c.stroke(); }
      for (let i = 0; i < 160; i++) { c.fillStyle = 'rgba(107,90,69,.35)'; c.fillRect(r() * w, r() * h, 18 + r() * 40, 4); }
      c.fillStyle = '#2c2c2c'; c.font = '800 70px "Baloo 2"'; c.textAlign = 'left'; c.fillText('STUTTGART', 60, 110); c.font = '700 34px "Baloo 2"'; c.fillText('Stadtplan 1:20 000', 64, 160); c.fillStyle = '#3e5a7a'; c.font = 'italic 700 40px "Baloo 2"'; c.fillText('Neckar', w * .66, h * .95); }));
    const board = new THREE.Mesh(new THREE.PlaneGeometry(MAPW, MAPH, 120, 86), toon('#ffffff', { map: tex }, null, 'map', { rim: .2 })); { const p = board.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, .003 * Math.sin(p.getX(i) * 9) * Math.cos(p.getY(i) * 7)); board.geometry.computeVertexNormals(); }
    board.receiveShadow = board.castShadow = true; map.add(board); inked(board, .002);
    const tapeM = toon('#c23b2a', {}, null, 'tape', { rim: .3, gloss: .3 });
    for (let i = 0; i < RT.length - 1; i++) { const [u0, v0] = RT[i], [u1, v1] = RT[i + 1], x0 = (u0 - .5) * MAPW, y0 = (v0 - .5) * MAPH, x1 = (u1 - .5) * MAPW, y1 = (v1 - .5) * MAPH, len = Math.hypot(x1 - x0, y1 - y0);
      const t = new THREE.Mesh(boxUV(len + .01, .02, .004, 1), tapeM); t.position.set((x0 + x1) / 2, (y0 + y1) / 2, .004); t.rotation.z = Math.atan2(y1 - y0, x1 - x0); t.castShadow = true; map.add(env.subject(t)); }
    const pinM = mat('#2c2c2c', 'pin'); for (const [u, v] of [RT[0], RT[3], RT[6]]) { const pn = new THREE.Mesh(new THREE.SphereGeometry(.012, 14, 10), pinM); pn.position.set((u - .5) * MAPW, (v - .5) * MAPH, .012); map.add(pn); }
    for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const pn = new THREE.Mesh(new THREE.SphereGeometry(.011, 14, 10), mat('#3e5a7a', 'cornerPin')); pn.position.set(sx * (MAPW / 2 - .02), sy * (MAPH / 2 - .02), .01); map.add(pn); }
    env.heroGroup(map); env.prop('hero city map', 1, 'mid'); }
  return { update() {} };
}
