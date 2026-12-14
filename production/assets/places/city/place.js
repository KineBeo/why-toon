// places/city/place.js — CONTENT for one place: a Flatbush shopping street, Brooklyn, dawn on 5 October 1955, the morning
// after the Dodgers won the World Series (REF.md). Walk-ups, shops, fire escapes, sedans, lamp posts, the night's litter and the
// dawn bundle of the Daily News. Everything is built with the craft kit (env.kit) and the engine's look (env.look); light,
// camera, sky, fog, post and the checks belong to the engine. Sizes come from spec.json (cm, each a REF.md row).
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp, seg, ss, hash, TAU } from '/core/lib.js';

export async function build(env) {
  const { THREE, kit: K, rng, spec, scene } = env, { toon, triplanar, inked } = env.look, S = spec.sizes, m = env.m;
  const { sph, ell, rcone, rbox, smin, smax, noise, netsBudget, surfaceNets, paintVerts, canvas, texOf, normalFrom, planks, brushwork, boxUV, lathe, extrude, css, stoneBlocks } = K;
  const HERO = env.hero;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const R = rng(19551005);
  const VKC = new THREE.Color().setRGB(K.VK, K.VK, K.VK, THREE.SRGBColorSpace);
  const B = (w, h, d, x, y, z, tile = 1) => { const g = boxUV(w, h, d, tile); g.translate(x, y, z); return g; };
  const merge = a => mergeGeometries(a.map(g => g.index ? g.toNonIndexed() : g).map(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }));
  const solid = (geo, mat, ink = .01, parent = scene) => { const o = new THREE.Mesh(geo, mat); o.castShadow = o.receiveShadow = true; parent.add(o); if (ink) inked(o, ink); return o; };

  // —— layout (REF.md): roadway 10.5 m curb to curb, 4.57 m sidewalks, 25 ft lots, 4 m shops, 3.2 m storeys
  const CURB_X = m(S.roadway.cm) / 2, FACE_X = CURB_X + m(S.sidewalk.cm), LOT = m(S.lot.cm), SHOP = m(S.shopStorey.cm), ST = m(S.storey.cm), CURB_H = m(S.curb.cm);
  const Z0 = 40, Z1 = -215;   // the street runs from behind the first camera key to the fog at its end

  // —— street: asphalt with patches and tar seams, a concrete gutter, wet spill marks; sidewalks of 5 ft flags; granite curbs
  const asphaltTex = texOf(canvas(512, 512, (c, w, h) => {
    const r = rng(3); c.fillStyle = '#6a6672'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const g = r(); c.fillStyle = g > .6 ? 'rgba(160,154,160,.5)' : g > .3 ? 'rgba(60,54,66,.5)' : 'rgba(120,110,100,.4)'; c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
    for (let i = 0; i < 14; i++) { c.strokeStyle = 'rgba(40,34,46,.6)'; c.lineWidth = 2 + r() * 2; c.beginPath(); let x = r() * w, y = r() * h; c.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (r() - .5) * 60; y += (r() - .5) * 60; c.lineTo(x, y); } c.stroke(); }
    brushwork(c, w, h, r, { blobs: 40, strokes: 60, a: .08 });
  }));
  const blotTex = texOf(canvas(256, 256, (c, w, h) => { const r = rng(7); c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); for (let i = 0; i < 160; i++) { const g = r(); c.fillStyle = `rgba(${g > .5 ? 255 : 10},${g > .5 ? 255 : 10},${g > .5 ? 255 : 10},.12)`; c.beginPath(); c.arc(r() * w, r() * h, 8 + r() * 40, 0, 7); c.fill(); } }), { srgb: false });
  const roadU = { asT: { value: asphaltTex }, blotT: { value: blotTex } };
  const roadM = toon('#ffffff', {}, s => {
    Object.assign(s.uniforms, roadU);
    s.vertexShader = 'varying vec3 vWP;\n' + s.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = 'varying vec3 vWP; uniform sampler2D asT, blotT;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      vec2 w = vWP.xz; float bl = texture2D(blotT, w * .05).r + (texture2D(blotT, w * .23).r - .5) * .5;
      vec3 col = texture2D(asT, w * .4).rgb;
      float gx = ${CURB_X.toFixed(3)} - abs(w.x);
      float gut = step(gx, .45); vec3 conc = vec3(.74, .71, .69) * (.85 + .3 * texture2D(blotT, w * .5).r);
      col = mix(col, conc, gut);
      float pch = step(.62, texture2D(blotT, floor(w / vec2(2.6, 3.4)) * .37).r) * (1. - gut);
      col = mix(col, col * vec3(.78, .76, .84), pch * .8);
      float wet = smoothstep(.5, .66, bl) * (.4 + .6 * smoothstep(1.6, 0., gx));
      col = mix(col, col * vec3(.55, .56, .7), wet * .75);
      col *= .92 + .08 * smoothstep(0., 3., gx);
      diffuseColor.rgb *= col;`);
  }, 'road', { gloss: .25 });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(CURB_X * 2 + .02, Z0 - Z1, 1, 1), roadM); road.rotation.x = -Math.PI / 2; road.position.z = (Z0 + Z1) / 2; road.receiveShadow = true; scene.add(road);
  const flagTex = texOf(canvas(512, 512, (c, w, h) => {
    const r = rng(9); c.fillStyle = '#d2cbc2'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { c.fillStyle = r() > .5 ? 'rgba(150,140,140,.35)' : 'rgba(240,236,228,.4)'; c.fillRect(r() * w, r() * h, 1.5, 1.5); }
    for (let i = 0; i < 18; i++) { c.fillStyle = 'rgba(90,82,92,.22)'; c.beginPath(); c.ellipse(r() * w, r() * h, 6 + r() * 30, 4 + r() * 16, r() * 3, 0, 7); c.fill(); }
    for (let i = 0; i < 30; i++) { c.fillStyle = 'rgba(70,64,74,.45)'; c.beginPath(); c.arc(r() * w, r() * h, 2 + r() * 3, 0, 7); c.fill(); }   // old gum
    c.strokeStyle = 'rgba(74,58,70,.75)'; c.lineWidth = 5; c.strokeRect(0, 0, w, h);
    c.strokeStyle = 'rgba(80,66,76,.4)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(r() * w, 0); c.lineTo(r() * w, r() * h); c.lineTo(r() * w, h); c.stroke();
    brushwork(c, w, h, r, { blobs: 20, strokes: 40, a: .07 });
  }));
  const flagM = toon('#ffffff', { map: flagTex }, null, 'flags');
  const GRAN = stoneBlocks({ base: [.62, .6, .62], rows: 1, cols: 1, seed: 12 });
  const curbM = toon('#ffffff', { map: GRAN.map, normalMap: GRAN.normal }, null, 'curb');
  for (const side of [-1, 1]) {
    const sw = FACE_X - CURB_X - .2, L = Z0 - Z1;
    const walk = new THREE.Mesh(B(sw, CURB_H, L, side * (CURB_X + .2 + sw / 2), CURB_H / 2, (Z0 + Z1) / 2, 1.524), flagM); walk.receiveShadow = true; scene.add(walk);
    const curb = new THREE.Mesh(B(.2, CURB_H + .1, L, side * (CURB_X + .1), (CURB_H - .1) / 2, (Z0 + Z1) / 2, 1.8), curbM); curb.receiveShadow = curb.castShadow = true; scene.add(curb); inked(curb, .006);
  }
  env.prop('curb', 2, 'fore');
  // manhole covers: cast iron discs with a waffle pattern
  {
    const mt = texOf(canvas(256, 256, (c, w, h) => { c.fillStyle = '#4a4652'; c.beginPath(); c.arc(128, 128, 126, 0, 7); c.fill(); c.strokeStyle = 'rgba(150,140,150,.6)'; c.lineWidth = 3;
      for (let k = -6; k <= 6; k++) { c.beginPath(); c.moveTo(128 + k * 18, 6); c.lineTo(128 + k * 18, 250); c.stroke(); c.beginPath(); c.moveTo(6, 128 + k * 18); c.lineTo(250, 128 + k * 18); c.stroke(); }
      c.strokeStyle = '#352834'; c.lineWidth = 8; c.beginPath(); c.arc(128, 128, 122, 0, 7); c.stroke(); c.fillStyle = 'rgba(220,210,200,.7)'; c.font = '800 26px "Baloo 2"'; c.textAlign = 'center'; c.fillText('N.Y.C. SEWER', 128, 136); }));
    const mg = new THREE.CircleGeometry(.36, 32); mg.rotateX(-Math.PI / 2);
    for (const z of [12, -22, -58, -96]) { const o = new THREE.Mesh(mg, toon('#ffffff', { map: mt, transparent: false }, null, 'manhole', { gloss: .4 })); o.position.set(.6, .004, z); o.receiveShadow = true; scene.add(o); }
  }

  // —— brick, stone, painted wood, glass
  function brickMaps(seed, base) {
    const N = 512, r = rng(seed), rows = 15, cols = 5, bh = N / rows, bw = N / cols;
    const col = canvas(N, N, c => { c.fillStyle = "#a89a92"; c.fillRect(0, 0, N, N);
      for (let j = 0; j < rows; j++) for (let i = -1; i <= cols; i++) { const x = (i + (j % 2) * .5) * bw, k = .78 + r() * .26, burnt = r() < .12 ? .72 : 1;
        c.fillStyle = css(base.map((v, q) => v * k * burnt * (q === 0 ? 1 + (r() - .5) * .08 : 1))); c.fillRect(x + 2, j * bh + 2, bw - 4, bh - 4);
        if (r() < .3) { c.fillStyle = 'rgba(255,240,220,.12)'; c.fillRect(x + 4, j * bh + 3, bw - 10, 3); } }
      brushwork(c, N, N, r, { blobs: 30, strokes: 60, a: .07 });
      for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(60,50,60,.10)'; c.beginPath(); c.ellipse(r() * N, r() * N, 30 + r() * 80, 60 + r() * 120, 0, 0, 7); c.fill(); }   // soot streaks
    });
    const hgt = canvas(N, N, c => { c.fillStyle = '#303030'; c.fillRect(0, 0, N, N); c.fillStyle = '#c8c8c8'; for (let j = 0; j < rows; j++) for (let i = -1; i <= cols; i++) c.fillRect((i + (j % 2) * .5) * bw + 3, j * bh + 3, bw - 6, bh - 6); });
    return { map: texOf(col), normal: normalFrom(hgt, 2.2) };
  }
  const BRICKS = [[.8, .32, .22], [.64, .36, .26], [.88, .64, .4]].map((b, i) => brickMaps(40 + i, b));
  const brickM = BRICKS.map((b, i) => toon('#ffffff', { map: b.map, normalMap: b.normal }, null, 'brick' + i));
  const stoneM = toon('#d9d0bf', {}, null, 'stone');
  const trimM = [toon('#e8e2d2', {}, null, 'trimCream'), toon('#3f5e48', {}, null, 'trimGreen'), toon('#6a3a3a', {}, null, 'trimMaroon')];
  const WOOD = planks({ base: [.5, .4, .32], n: 4, seed: 3 });
  const woodM = toon('#c8c0c8', { map: WOOD.map, normalMap: WOOD.normal }, null, 'wood');
  const glassM = toon('#3a4766', {}, null, 'winGlass', { gloss: .9, rim: .5 });
  const litM = toon('#ffd690', { emissive: new THREE.Color('#ffae52'), emissiveIntensity: 1 }, null, 'winLit');
  const shopGlassM = toon('#3e4a62', {}, null, 'shopGlass', { gloss: 1.0, rim: .4 });
  const blindM = toon('#e6d6b0', { side: THREE.DoubleSide }, null, 'blind', { back: .6 });
  const ironM = toon('#46404e', {}, null, 'iron', { rim: .4 });

  // —— a walk-up's front, built in its own frame: facade at z = 0 facing +z, x across the lot, y up; nUp floors over the shop
  const WIN_X = [-2.3, 0, 2.3];
  function facade(nUp) {
    const H = SHOP + nUp * ST, hl = LOT / 2, brick = [], stone = [], trim = [], wood = [], shopG = [];
    brick.push(B(LOT, H + .7, 13.6, 0, (H + .7) / 2, -.4 - 6.8));                                 // the body and its parapet
    brick.push(B(.45, SHOP, .4, -hl + .225, SHOP / 2, -.2), B(.45, SHOP, .4, hl - .225, SHOP / 2, -.2), B(LOT - .9, .95, .4, 0, SHOP - .475, -.2));
    stone.push(B(LOT, .14, .12, 0, SHOP + .02, .04), B(LOT + .02, .18, .1, 0, H + .55, .03));
    wood.push(B(LOT - .9, .55, .3, 0, .275, -.25), B(6.5, .85, .06, 0, SHOP - .5, .03));          // bulkhead, sign board
    shopG.push(B(LOT - .95, 2.5, .03, 0, 1.8, -.3));
    for (const x of [-1.4, 1.25]) trim.push(B(.08, 2.5, .08, x, 1.8, -.26));
    trim.push(B(LOT - .9, .07, .08, 0, 2.55, -.26), B(.95, 2.3, .05, 2.55, 1.7, -.25), B(LOT - .9, .06, .1, 0, 3.05, -.24));
    for (let k = 0; k < nUp; k++) {
      const y0 = SHOP + k * ST, ys = y0 + .85, yt = ys + 1.75;
      brick.push(B(LOT, .85, .4, 0, y0 + .425, -.2), B(LOT, y0 + ST - yt, .4, 0, (yt + y0 + ST) / 2, -.2));
      for (const [a, b] of [[-hl, -2.8], [-1.8, -.5], [.5, 1.8], [2.8, hl]]) brick.push(B(b - a, 1.75, .4, (a + b) / 2, ys + .875, -.2));
      for (const x of WIN_X) {
        stone.push(B(1.25, .08, .16, x, ys - .04, .05), B(1.3, .24, .07, x, yt + .12, .03));
        trim.push(B(.07, 1.75, .1, x - .465, ys + .875, -.22), B(.07, 1.75, .1, x + .465, ys + .875, -.22), B(1.0, .07, .1, x, yt - .035, -.22), B(1.0, .06, .12, x, ys + .03, -.2), B(.86, .05, .07, x, ys + .875, -.2));
      }
    }
    return { H, brick: merge(brick), stone: merge(stone), trim: merge(trim), wood: merge(wood), shopG: merge(shopG) };
  }
  const FAC = { 3: facade(3), 4: facade(4) };

  // the sheet-metal cornice: frieze, dentils, scrolled modillions, the projecting corona (an SDF sculpt)
  const corF = p => {
    let d = rbox(p, [0, -.42, .05], [3.83, .2, .06], .01);
    d = Math.min(d, rbox(p, [0, -.13, .2], [3.83, .1, .21], .03));
    d = smin(d, rbox(p, [0, .03, .27], [3.83, .05, .28], .02), .03);
    const xm = ((p.x % .635) + .635) % .635 - .3175, q = { x: xm, y: p.y, z: p.z };
    d = smin(d, smin(rbox(q, [0, -.34, .17], [.06, .13, .16], .03), ell(q, [0, -.45, .06], [.065, .1, .08]), .05), .02);
    const xd = ((p.x % .16) + .16) % .16 - .08; d = Math.min(d, rbox({ x: xd, y: p.y, z: p.z }, [0, -.25, .1], [.035, .04, .05], .006));
    return smax(d, Math.abs(p.x) - 3.82, .005);
  };
  const corGeo = netsBudget(corF, [-3.9, -.7, -.05], [3.9, .14, .62], 36000, .03);
  const corM = toon('#b8aea4', {}, null, 'cornice', { rim: .3 });

  // a striped canvas awning on its iron frame, with a scalloped valance (sculpt; stripes painted on three axes)
  const seg2 = (y, z, ay, az, by, bz) => { const dy = by - ay, dz = bz - az, t = Math.max(0, Math.min(1, ((y - ay) * dy + (z - az) * dz) / (dy * dy + dz * dz))); return Math.hypot(y - ay - dy * t, z - az - dz * t); };
  const awnF = p => {
    const sag = .04 * Math.sin(p.x * Math.PI / .95) ** 2 * Math.min(1, p.z / .3);
    let d = seg2(p.y + sag, p.z, 3.95, 0, 3.18, 1.25) - .028;
    let v = seg2(p.y, p.z, 3.18, 1.25, 2.7, 1.25) - .024; v = smax(v, 2.84 + .07 * Math.abs(Math.sin(p.x * Math.PI / .38)) - p.y, .01);
    d = smin(d, v, .03);
    d = Math.min(d, rcone(p, [-3.12, 3.32, 0], [-3.12, 3.17, 1.24], .018), rcone(p, [3.12, 3.32, 0], [3.12, 3.17, 1.24], .018));
    return smax(d, Math.abs(p.x) - 3.15, .02);
  };
  const awnGeo = netsBudget(awnF, [-3.25, 2.65, -.1], [3.25, 4.05, 1.35], 30000, .024);
  const stripes = (a, b) => texOf(canvas(256, 64, (c, w, h) => { const r = rng(a.length); for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? b : a; c.fillRect(i * 32, 0, 32, h); } brushwork(c, w, h, r, { blobs: 6, strokes: 20, a: .08 }); }));
  const awnM = [['#2f6a4c', '#efe6d2'], ['#b8402e', '#f0e6d0'], ['#2c4a84', '#efe8d8'], ['#7a4a2a', '#e8d8b0']].map(([a, b], i) => toon('#ffffff', { side: THREE.DoubleSide }, triplanar(stripes(a, b), 1.25, .95), 'awn' + i, { back: .5 }));

  // shop signs: painted fascia boards with the trade in a period face
  const TRADES = [['DELICATESSEN', '#3f5e48', '#f2e6c8'], ['BARBER SHOP', '#efe6d0', '#8a2a26'], ['CANDY · SODA', '#8a2a26', '#f6e8c0'], ['BAR & GRILL', '#2a2c48', '#f0c060'], ['HARDWARE', '#e8dcc0', '#2c4a84'],
    ['SHOE REPAIR', '#5a3a2a', '#f0e0c0'], ['DRY CLEANERS', '#2c4a84', '#f4f0e0'], ['BAKERY', '#f0e2c8', '#7a3a26'], ['5 & 10¢', '#a8302a', '#f8e8a0'], ['PHARMACY', '#2e5a5a', '#f4ead0'], ['TAILOR', '#3a2a3a', '#e8d0a0'], ['FLORIST', '#f2ead8', '#3f6a40']];
  const signM = TRADES.map(([t, bg, fg], i) => toon('#ffffff', { map: texOf(canvas(1024, 128, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h); brushwork(c, w, h, rng(60 + i), { blobs: 10, strokes: 40, a: .08 });
    c.strokeStyle = fg; c.lineWidth = 5; c.strokeRect(10, 10, w - 20, h - 20); c.fillStyle = fg; c.font = '800 84px "Baloo 2"'; c.textAlign = 'center'; c.fillText(t, w / 2, 96);
    c.strokeStyle = 'rgba(53,40,52,.8)'; c.lineWidth = 6; c.strokeRect(2, 2, w - 4, h - 4);
  })) }, null, 'sign' + i));
  const signGeo = new THREE.PlaneGeometry(6.3, .79);

  // a cast-iron fire escape: slatted platforms, railings with balusters, steep stairs between floors (one merge per height)
  function fireEscape(nUp) {
    const g = [], X0 = -3.05, X1 = .65, W = X1 - X0, XC = (X0 + X1) / 2;
    for (let k = 0; k < nUp; k++) {
      const y = SHOP + k * ST + .02;
      for (let i = 0; i < 8; i++) g.push(B(W, .03, .07, XC, y, .1 + i * .118));
      g.push(B(W, .07, .05, XC, y, .97), B(.05, .07, .95, X0, y, .5), B(.05, .07, .95, X1, y, .5));
      for (const yy of [.5, .98]) { g.push(B(W, .04, .04, XC, y + yy, .97)); for (const x of [X0, X1]) g.push(B(.04, .04, .95, x, y + yy, .5)); }
      for (let x = X0; x <= X1 + 1e-6; x += .15) g.push(B(.018, .98, .018, x, y + .49, .97));
      for (const x of [X0, X1]) for (let z = .12; z < .95; z += .15) g.push(B(.018, .98, .018, x, y + .49, z));
      for (const x of [X0 + .15, X1 - .15]) { const br = B(.05, .05, 1.25, 0, 0, 0); br.rotateX(.72); br.translate(x, y - .42, .46); g.push(br); }
      if (k < nUp - 1) {   // stairs to the next platform
        const run = 2.3, ang = Math.atan2(ST, run), len = Math.hypot(run, ST);
        for (const z of [.36, .78]) { const s = B(len, .16, .03, 0, 0, 0); s.rotateZ(ang); s.translate(X1 - .4 - run / 2, y + ST / 2, z); g.push(s); }
        for (let t = 1; t < 13; t++) { const u = t / 13; g.push(B(.18, .025, .42, X1 - .4 - run * u, y + ST * u, .57)); }
      }
    }
    return merge(g);
  }
  const FIRE = { 3: fireEscape(3), 4: fireEscape(4) };

  // —— the two rows of walk-ups
  const lots = [], winLit = [], winDark = [], blinds = [], tapeHooks = [];
  const paneGeo = new THREE.PlaneGeometry(.84, .8), blindGeo = new THREE.PlaneGeometry(.88, 1);
  let ti = 0, fireN = 0, awnN = 0, signN = 0;
  for (const side of [-1, 1]) {
    for (let z = Z0 - LOT / 2 - (side > 0 ? 2.1 : 0), k = 0; z > Z1; z -= LOT, k++) {
      const r = rng(1000 + k * 7 + (side > 0 ? 500 : 0)), nUp = r() < .55 ? 3 : 4, F = FAC[nUp];
      const g = new THREE.Group(); g.position.set(side * FACE_X, 0, z); g.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2; scene.add(g);
      const bannerLot = side > 0 && Math.abs(z - -22) < LOT / 2;
      const hasFire = bannerLot || r() < .6, hasAwn = r() < .72, near = z > -60;
      solid(F.brick, brickM[Math.floor(r() * 3)], near ? .02 : 0, g); solid(F.stone, stoneM, near ? .008 : 0, g); solid(F.trim, trimM[Math.floor(r() * 3)], near ? .005 : 0, g); solid(F.wood, woodM, near ? .006 : 0, g);
      const sg = new THREE.Mesh(F.shopG, shopGlassM); sg.receiveShadow = true; g.add(sg);
      const cor = solid(corGeo, corM, near ? .008 : 0, g); cor.position.set(0, F.H + .5, 0);
      const sign = new THREE.Mesh(signGeo, signM[(ti++) % signM.length]); sign.position.set(0, SHOP - .5, .065); g.add(sign); signN++;
      if (hasAwn) { const a = solid(awnGeo, awnM[Math.floor(r() * awnM.length)], near ? .006 : 0, g); a.position.z = .05; awnN++; }
      if (hasFire) { const fe = solid(FIRE[nUp], ironM, near ? .004 : 0, g); fireN++; if (near) tapeHooks.push({ g, nUp }); }
      g.updateMatrixWorld(true);
      for (let f = 0; f < nUp; f++) for (const x of WIN_X) {
        const ys = SHOP + f * ST + .85, lit = r() < (near ? .16 : .1);
        for (const yy of [.45, 1.3]) { const M = new THREE.Matrix4().makeTranslation(x, ys + yy, -.24).premultiply(g.matrixWorld); (lit ? winLit : winDark).push(M); }
        if (r() < .45) { const drop = .3 + r() * .9, M = new THREE.Matrix4().compose(V(x, ys + 1.75 - drop / 2, -.215), new THREE.Quaternion(), V(1, drop, 1)).premultiply(g.matrixWorld); blinds.push(M); }
      }
      lots.push({ g, z, side, nUp, H: F.H, hasFire, bannerLot });
      env.prop('walk-up building', 1, z > -30 ? 'mid' : 'back');
    }
  }
  env.prop('fire escape', fireN, 'mid'); env.prop('shop awning', awnN, 'mid'); env.prop('shop sign', signN, 'mid');
  for (const [list, mat, geo] of [[winDark, glassM, paneGeo], [winLit, litM, paneGeo], [blinds, blindM, blindGeo]]) {
    const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((M, i) => im.setMatrixAt(i, M)); im.receiveShadow = true; scene.add(im);
  }
  // the building rows are colliders: the face, plus what hangs off it above the shop (awnings, fire escapes, cornices)
  for (const side of [-1, 1]) env.collider(`buildings ${side < 0 ? 'left' : 'right'}`, P => FACE_X - side * P.x - (P.y > 2.6 ? 1.35 : .1));

  // —— rooftop water tanks: cedar staves, steel hoops, a conical cap, on a steel stand (REF: 10–12 ft)
  {
    const TW = m(S.waterTank.cm), r0 = TW / 2, tex = WOOD.map.clone(); tex.repeat.set(10, 1); tex.needsUpdate = true;
    const staveM = toon('#c8b8a8', { map: tex }, null, 'tank');
    const body = lathe([[r0 + .03, 0], [r0, TW], [r0 - .1, TW], [r0 - .1, .1]], 40), cap = lathe([[r0 + .1, 0], [r0 * .55, .55], [.15, .8], [.02, .95]], 32);
    const hoop = new THREE.TorusGeometry(r0 + .035, .025, 6, 40); hoop.rotateX(Math.PI / 2);
    const capM = toon('#5a5462'), steelM = toon('#4a4552');
    let n = 0;
    for (const L of lots) {
      if (hash(L.z * 3.1 + L.side) > .42) continue;
      const t = new THREE.Group(); t.position.set(-1.2 + hash(L.z) * 2.4, L.H + .7, -4 - hash(L.z + 1) * 4); L.g.add(t);
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) solid(B(.12, 2.2, .12, x * r0 * .7, 1.1, z * r0 * .7), steelM, .006, t);
      solid(B(TW + .3, .15, TW + .3, 0, 2.25, 0), steelM, .008, t);
      const b = solid(body, staveM, .012, t); b.position.y = 2.33;
      for (let k = 0; k < 6; k++) { const h = solid(hoop, steelM, 0, t); h.position.y = 2.6 + k * TW / 6.3; }
      const c = solid(cap, capM, .012, t); c.position.y = 2.33 + TW;
      n++;
    }
    env.prop('water tank', n, 'back');
  }

  // —— 1955 sedans: an SDF sculpt (body, greenhouse, hooded lamps, arches cut, tyres with whitewalls, chrome bumpers), painted per vertex
  const CAR_L = m(S.car.cm), CH = CAR_L / 2 - .1;
  const carF = p => {
    const az = Math.abs(p.z);
    let d = rbox(p, [0, .68, 0], [CH, .3, .89], .14);
    d = smin(d, ell(p, [CH - .25, .84, .66 * Math.sign(p.z || 1)], [.32, .17, .2]), .1);
    const tx = Math.max(0, p.y - .98);
    d = smin(d, rbox(p, [-.2, 1.2, 0], [1.05 - tx * .4, .25, .76 - tx * .5], .13), .09);
    for (const wx of [1.46, -1.46]) {
      d = smax(d, -smax(Math.hypot(p.x - wx, p.y - .37) - .45, .5 - az, .02), .03);
      d = Math.min(d, smax(Math.hypot(p.x - wx, p.y - .37) - .36, Math.abs(az - .74) - .11, .03));
    }
    d = smin(d, Math.min(rcone(p, [CH + .06, .46, -.86], [CH + .06, .46, .86], .065), rcone(p, [-CH - .06, .46, -.86], [-CH - .06, .46, .86], .065)), .03);
    return d;
  };
  function carPaint(c1, c2) {
    return (p, n) => {
      const az = Math.abs(p.z);
      for (const wx of [1.46, -1.46]) { const rr = Math.hypot(p.x - wx, p.y - .37); if (rr < .38 && az > .6) return rr < .14 ? [.82, .84, .88] : rr < .27 && rr > .2 ? [.92, .9, .86] : [.2, .18, .24]; }
      if (Math.abs(p.x) > CH - .02 && p.y < .55) return [.84, .86, .9];
      if (p.y > .98 && p.y < 1.4 && n.y < .55 && Math.abs(p.x + .2) < 1.12 && !(Math.abs(p.x + .25) < .06)) return [.26, .32, .46];
      if (p.y > 1.36 && n.y > .5) return c2;
      if (p.x > CH - .1 && p.y > .68 && p.y < .95 && az > .5 && az < .84) return [1, .95, .76];
      if (Math.abs(p.y - .8) < .018 && az > .8) return [.86, .88, .92];
      return c1;
    };
  }
  const CARS = [[[.36, .72, .7], [.95, .94, .9]], [[.88, .48, .4], [.96, .94, .88]], [[.3, .27, .4], [.9, .88, .82]], [[.92, .82, .5], [.95, .93, .86]]].map(([c1, c2], i) => {
    const geo = netsBudget(carF, [-CH - .2, -.02, -1.0], [CH + .2, 1.55, 1.0], 90000, .026);
    paintVerts(geo, carF, carPaint(c1, c2), { inkAt: .45, step: .04, light: .2, seed: i }); return geo;
  });
  const carM = toon(VKC, { vertexColors: true }, null, 'car', { rim: .6, gloss: .8 });
  const CAR_AT = [[4.25, 11, 1], [4.25, -2.5, 0], [4.25, -16.5, 2], [4.25, -31, 3], [4.25, -47, 1], [-4.25, 4, 3], [-4.25, -37, 0], [-4.25, -53, 2], [4.25, -63, 0], [-4.25, -70, 1]];
  for (const [x, z, v] of CAR_AT) {
    const c = solid(CARS[v], carM, .008); c.position.set(x, 0, z); c.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2;
    env.collider(`sedan ${x},${z}`, P => rbox(P, [x, .75, z], [.95, .75, CAR_L / 2], .1));
  }
  env.prop('parked sedan', CAR_AT.length, 'mid');

  // —— cast-iron lamp posts with a crook and a glass lantern (the near two are the spec's practicals)
  const lanternM = toon('#ffe2a8', { emissive: new THREE.Color('#ffb860'), emissiveIntensity: 1, transparent: true, opacity: .85 }, null, 'lantern');
  const POST_H = m(S.lampPost.cm);
  const postGeo = merge([
    lathe([[.2, 0], [.2, .12], [.15, .2], [.13, .55], [.16, .62], [.1, .75], [.085, 1.3], [.075, 3.9], [.065, POST_H - .62], [.001, POST_H - .6]], 16),
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, POST_H - .65, 0), V(.06, POST_H - .2, 0), V(.32, POST_H, 0), V(.6, POST_H - .1, 0), V(.66, POST_H - .27, 0)]), 24, .03, 8),
    (() => { const c = lathe([[.2, 0], [.12, .1], [.03, .16], [.001, .2]], 16); c.translate(.66, POST_H - .47, 0); return c; })()]);
  const lanternGeo = lathe([[.06, 0], [.14, .08], [.16, .2], [.12, .28], [.001, .28]], 16);
  const LAMPS = [[-1, -8], [1, 6], [-1, -33], [1, -19], [-1, 17], [1, -44], [-1, -58], [1, -70]];
  for (const [side, z] of LAMPS) {
    const g = new THREE.Group(); g.position.set(side * (CURB_X + .35), CURB_H, z); g.rotation.y = side < 0 ? 0 : Math.PI; scene.add(g);
    solid(postGeo, ironM, .01, g);
    const ln = new THREE.Mesh(lanternGeo, lanternM); ln.position.set(.66, POST_H - .75, 0); ln.castShadow = false; g.add(ln);
    const bx = side * (CURB_X + .35);
    env.collider(`lamp post ${z}`, P => Math.min(rcone(P, [bx, 0, z], [bx, POST_H, z], .2), sph(P, [bx - side * .66, POST_H - .4, z], .25)));
  }
  env.prop('lamp post', LAMPS.length, 'mid');

  // —— fire hydrants (REF: ~76 cm), red with silver caps
  {
    const HH = m(S.hydrant.cm), k = HH / .76;
    const body = lathe([[.16, 0], [.16, .05], [.11, .07], [.1, .1], [.1, .55], [.125, .57], [.125, .61], [.1, .63], [.09, .68], [.06, .72], [.035, .735], [.035, .76], [.001, .76]].map(([r, y]) => [r * k, y * k]), 28);
    const noz = new THREE.CylinderGeometry(.045, .05, .14, 14); noz.rotateZ(Math.PI / 2);
    const hydM = toon('#c4382a', {}, null, 'hydrant', { gloss: .5, rim: .4 }), capM = toon('#c8ccd4', {}, null, 'hydCap', { gloss: .7 });
    for (const [x, z] of [[CURB_X + .45, -6.5], [-(CURB_X + .45), 9.5], [CURB_X + .45, -52]]) {
      const g = new THREE.Group(); g.position.set(x, CURB_H, z); g.rotation.y = hash(z) * TAU; scene.add(g);
      solid(body, hydM, .005, g);
      for (const a of [0, Math.PI]) { const n = solid(noz, capM, .003, g); n.position.set(Math.cos(a) * .15, .45, Math.sin(a) * .15); n.rotation.y = a; }
      env.collider(`hydrant ${z}`, P => rcone(P, [x, 0, z], [x, HH + CURB_H, z], .17));
    }
    env.prop('fire hydrant', 3, 'fore');
  }

  // —— galvanised garbage cans (REF: 66 cm, Ø 48 cm): ribbed lathe, lid; one knocked over in the gutter
  const CAN_H = m(S.can.cm);
  const canProf = []; for (let i = 0; i <= 24; i++) { const y = i / 24 * CAN_H; canProf.push([.235 + .012 * Math.max(0, Math.cos(y * 38)) ** 8 + .006 * y, y]); }
  canProf.push([.26, CAN_H], [.25, CAN_H + .01], [.22, CAN_H], [.215, .05]);
  const canGeo = lathe(canProf, 40), lidGeo = lathe([[.265, 0], [.26, .03], [.2, .06], [.04, .085], [.04, .12], [.001, .125]], 36);
  const canM = toon('#b0b0bc', {}, null, 'can', { gloss: .6, rim: .5 });
  {
    const up = [[-(CURB_X + .5), 2.2], [-(CURB_X + .5), 2.75], [CURB_X + .55, 14]];
    for (const [x, z] of up) { const c = solid(canGeo, canM, .005); c.position.set(x, CURB_H, z); const l = solid(lidGeo, canM, .004); l.position.set(x, CURB_H + CAN_H, z); env.collider(`can ${z}`, P => rcone(P, [x, 0, z], [x, CAN_H + .3, z], .28)); }
    const tx = CURB_X - .35, tz = -9.6, c = solid(canGeo, canM, .005); c.position.set(tx, .25, tz); c.rotation.set(0, .5, Math.PI / 2 - .05);
    const l = solid(lidGeo, canM, .004); l.position.set(tx - 1.0, .02, tz + .8); l.rotation.set(.1, 0, .08);
    env.collider('knocked-over can', P => rcone(P, [tx + .35, .25, tz - .2], [tx - .3, .25, tz + .15], .28));
    env.prop('garbage can', 4, 'fore');
  }

  // —— the newsstand (REF: 240 cm), shut for the night: green boards, closed shutter, tin signs
  const NS = { x: -(FACE_X - 1.95), z: HERO.z - .4, w: m(S.newsstand.cm) };
  {
    const g = new THREE.Group(); g.position.set(NS.x, CURB_H, NS.z); g.rotation.y = Math.PI / 2; scene.add(g);   // its front (local +z) faces the street
    const W = NS.w, D = 1.1, Hh = 2.3, greenM = toon('#ffffff', { map: planks({ base: [.3, .46, .34], n: 4, seed: 77 }).map }, null, 'nsGreen');
    const parts = [B(W, Hh, D, 0, Hh / 2, 0)];
    solid(merge(parts), greenM, .008, g);
    solid(B(W + .4, .08, D + .5, 0, Hh + .04, .1), toon('#3a5040'), .008, g);
    const sh = []; for (let i = 0; i < 14; i++) sh.push(B(W / 14 - .01, 1.35, .03, -W / 2 + (i + .5) * W / 14, 1.22, D / 2 + .02));
    solid(merge(sh), toon('#ffffff', { map: WOOD.map }, null, 'shutter'), .003, g);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(W, .4), toon('#ffffff', { map: texOf(canvas(768, 128, (c, w, h) => { c.fillStyle = '#f2e8cc'; c.fillRect(0, 0, w, h); c.fillStyle = '#8a2a26'; c.font = '800 96px "Baloo 2"'; c.textAlign = 'center'; c.fillText('NEWS', w / 2, 100); c.strokeStyle = '#352834'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8); })) }, null, 'nsSign'));
    sign.position.set(0, 2.05, D / 2 + .03); g.add(sign);
    for (const [x, txt, bg] of [[-.75, 'DAILY NEWS', '#f4f0e4'], [.75, 'BROOKLYN EAGLE', '#e8d8a8']]) {
      const t = new THREE.Mesh(new THREE.PlaneGeometry(.62, .22), toon('#ffffff', { map: texOf(canvas(384, 128, (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = '#2a2a48'; c.font = '800 46px "Baloo 2"'; c.textAlign = 'center'; c.fillText(txt, w / 2, 82); c.strokeStyle = '#352834'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6); })) }, null, 'tin' + x));
      t.position.set(x, .32, D / 2 + .035); g.add(t);
    }
    env.collider('newsstand', P => rbox(P, [NS.x, CURB_H + Hh / 2, NS.z], [D / 2, Hh / 2 + .1, W / 2], .02));
    env.prop('newsstand', 1, 'fore');
  }

  // —— beer bottles (REF: 24 cm): standing in rows on the curb, a few tipped into the gutter
  {
    const BH = m(S.bottle.cm), k = BH / .24;
    const geo = lathe([[.031, 0], [.033, .006], [.033, .14], [.03, .16], [.015, .19], [.012, .222], [.0145, .228], [.0135, .24], [.001, .24]].map(([r, y]) => [r * k, y * k]), 14);
    const mats = [], d = new THREE.Object3D(), r = rng(91);
    const spots = [[-(CURB_X + .15), -10.6, 5], [-(CURB_X + .35), 1.2, 4], [CURB_X + .2, -4.6, 6], [CURB_X + .25, 8.0, 3], [CURB_X + .2, -24, 5], [-(CURB_X + .2), -27, 4]];
    for (const [x, z, n] of spots) for (let i = 0; i < n; i++) {
      const tip = r() < .35, y = CURB_H + (tip ? .033 : 0), xx = x + (r() - .5) * .25, zz = z + (i - n / 2) * .11 + (r() - .5) * .05;
      if (tip) { d.position.set(xx - Math.sign(x) * .35, .033, zz); d.rotation.set(0, r() * TAU, Math.PI / 2); } else { d.position.set(xx, y, zz); d.rotation.set(0, r() * TAU, 0); }
      d.updateMatrix(); mats.push(d.matrix.clone());
    }
    const im = new THREE.InstancedMesh(geo, toon('#6a3c1c', {}, null, 'bottle', { gloss: 1.2, rim: .6 }), mats.length); mats.forEach((M, i) => im.setMatrixAt(i, M)); im.castShadow = im.receiveShadow = true; scene.add(im); inked(im, .002);
    env.prop('beer bottle', mats.length, 'fore');
  }

  // —— torn paper and confetti from the night: thickest in the gutters, thinner on the walks and the crown of the road
  {
    const shapes = [0, 1, 2].map(s => { const r = rng(200 + s), sh = new THREE.Shape(), n = 6; for (let i = 0; i < n; i++) { const a = i / n * TAU, rr = .35 + r() * .25; i ? sh.lineTo(Math.cos(a) * rr * 1.4, Math.sin(a) * rr) : sh.moveTo(Math.cos(a) * rr * 1.4, Math.sin(a) * rr); } const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); return g; });
    const confM = toon('#ffffff', { side: THREE.DoubleSide }, null, 'confetti', { back: .5 });
    const TINTS = [[.95, .94, .9], [.9, .88, .82], [.82, .82, .8], [.96, .86, .86], [.84, .9, .98], [.98, .94, .76], [.98, .98, .96]];
    const r = rng(211), d = new THREE.Object3D(), per = [[], [], []], cols = [[], [], []];
    for (let i = 0; i < 42000; i++) {
      const u = r(), side = r() < .5 ? -1 : 1; let x, y;
      if (u < .45) { x = side * (CURB_X - .05 - Math.abs(r() * r()) * 1.1); y = .004; }        // gutter
      else if (u < .75) { x = side * (CURB_X + .25 + r() * (FACE_X - CURB_X - .3)); y = CURB_H + .003; }   // sidewalk
      else { x = (r() - .5) * 2 * (CURB_X - .4); y = .004; }                                // road
      const z = 30 - r() * 85 * (u < .75 ? 1 : .8);
      if (Math.hypot(x - HERO.x, z - HERO.z) < .32) continue;
      d.position.set(x, y + r() * .006, z); d.rotation.set((r() - .5) * .3, r() * TAU, (r() - .5) * .3); const s = .015 + r() * r() * .05; d.scale.set(s, 1, s); d.updateMatrix();
      const v = Math.floor(r() * 3); per[v].push(d.matrix.clone()); const t = TINTS[Math.floor(r() * TINTS.length)]; cols[v].push(new THREE.Color().setRGB(...t, THREE.SRGBColorSpace));
    }
    let n = 0;
    per.forEach((L, v) => { const im = new THREE.InstancedMesh(shapes[v], confM, L.length); L.forEach((M, i) => { im.setMatrixAt(i, M); im.setColorAt(i, cols[v][i]); }); im.receiveShadow = true; scene.add(im); n += L.length; });
    env.prop('confetti', n, 'fore');
  }

  // —— ticker tape: paper ribbons hanging from the fire escapes and lamp crooks, and curled on the ground
  {
    const pos = [], nor = [], col = [], idx = []; let vbase = 0, nStrips = 0;
    const strip = (pts, w, tint, twist) => {
      const N = pts.length;
      for (let i = 0; i < N; i++) {
        const t = pts[Math.min(N - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), a = twist * i / N, side = V(Math.cos(a), 0, Math.sin(a)); side.sub(t.clone().multiplyScalar(side.dot(t))).normalize();
        const nn = t.clone().cross(side).normalize();
        for (const s of [-.5, .5]) { const p = pts[i].clone().addScaledVector(side, s * w); pos.push(p.x, p.y, p.z); nor.push(nn.x, nn.y, nn.z); col.push(...tint); }
        if (i < N - 1) { const a0 = vbase + i * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
      }
      vbase += N * 2; nStrips++;
    };
    const r = rng(303), tintOf = () => { const t = [[.97, .96, .92], [.94, .92, .86], [.98, .9, .9], [.88, .92, 1]][Math.floor(r() * 4)]; const c = new THREE.Color().setRGB(...t, THREE.SRGBColorSpace); return [c.r, c.g, c.b]; };
    const hang = (top, len) => { const pts = [], ph = r() * TAU, sw = .05 + r() * .15; for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push(top.clone().add(V(Math.sin(ph + u * 5) * sw * u, -u * len, Math.cos(ph + u * 4) * sw * u))); } strip(pts, .019, tintOf(), (r() - .5) * 18); };
    for (const { g, nUp } of tapeHooks) for (let k = 0; k < nUp; k++) for (let i = 0; i < 6; i++) {
      const top = g.localToWorld(V(-3.0 + r() * 3.6, SHOP + k * ST + 1.0, .98)); hang(top, .4 + r() * 1.8);
    }
    for (const [side, z] of LAMPS.slice(0, 5)) for (let i = 0; i < 7; i++) hang(V(side * (CURB_X + .35) - side * (.1 + r() * .5), POST_H + CURB_H - .05 - r() * .1, z + (r() - .5) * .06), .5 + r() * 1.6);
    for (let i = 0; i < 260; i++) {   // curls on the ground
      const side = r() < .5 ? -1 : 1, x0 = side * (r() < .6 ? CURB_X - .1 - r() * .8 : CURB_X + .3 + r() * 3.5), y0 = Math.abs(x0) > CURB_X ? CURB_H + .006 : .006, z0 = 25 - r() * 70, pts = [];
      if (Math.hypot(x0 - HERO.x, z0 - HERO.z) < .5) continue;
      let a = r() * TAU, x = x0, z = z0; for (let k = 0; k <= 30; k++) { a += (r() - .5) * .9; x += Math.cos(a) * .04; z += Math.sin(a) * .04; pts.push(V(x, y0 + .01 * Math.max(0, Math.sin(k * .7)), z)); }
      strip(pts, .019, tintOf(), 0);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
    const o = new THREE.Mesh(geo, toon('#ffffff', { vertexColors: true, side: THREE.DoubleSide }, null, 'tape', { back: .8 })); o.castShadow = true; o.receiveShadow = true; scene.add(o);
    env.prop('ticker tape', nStrips, 'fore');
  }

  // —— newsprint: the page texture for loose sheets (columns of grey type, a photo block, a headline bar)
  const newsprint = (seed, head) => canvas(512, 680, (c, w, h) => {
    const r = rng(seed); c.fillStyle = '#ece6d6'; c.fillRect(0, 0, w, h); brushwork(c, w, h, r, { blobs: 12, strokes: 20, a: .06 });
    if (head) { c.fillStyle = '#2c2832'; c.font = '800 64px "Baloo 2"'; c.textAlign = 'center'; c.fillText(head, w / 2, 70); }
    c.fillStyle = 'rgba(80,74,84,.9)'; c.fillRect(24, 96, w * .55, h * .3);
    for (let col = 0; col < 4; col++) for (let y = 110; y < h - 20; y += 9) { const x0 = 24 + col * 120; if (col < 2 && y < 96 + h * .3 + 10) continue; c.fillStyle = `rgba(70,64,74,${.35 + r() * .3})`; c.fillRect(x0, y, 100 - r() * 20, 3); }
  });
  {
    const tex = [texOf(newsprint(501, 'BUMS NO MORE')), texOf(newsprint(502, 'DODGERS 2, YANKS 0')), texOf(newsprint(503, ''))];
    const mats = tex.map((t, i) => toon('#ffffff', { map: t, side: THREE.DoubleSide }, null, 'sheet' + i, { back: .6 }));
    const r = rng(411); let n = 0;
    const SPOTS = [[-(CURB_X + 1.6), -6.5], [-(CURB_X + 2.6), -15], [-(CURB_X - .6), -12], [CURB_X - .5, -8.4], [CURB_X + 1.2, -1], [1.2, -4], [-1.6, 6], [CURB_X + 2.2, 9], [-(CURB_X + 1.1), 6.5], [-.8, -18], [CURB_X - .3, -20], [-(CURB_X - .4), -25], [2.4, -30], [-(CURB_X + 2.0), -29]];
    for (const [x, z] of SPOTS) {
      const g = new THREE.PlaneGeometry(.58, .38, 12, 8), P = g.attributes.position, ph = r() * 9;
      for (let i = 0; i < P.count; i++) { const px = P.getX(i), py = P.getY(i); P.setZ(i, .03 * noise(px * 6 + ph, py * 6, ph) + .06 * Math.max(0, px - .1) ** 2 * 8 * (r() < .5 ? 1 : .2) + .012 * Math.abs(Math.sin(px * 11))); }
      g.computeVertexNormals(); g.rotateX(-Math.PI / 2);
      const o = new THREE.Mesh(g, mats[n % 3]); const y = Math.abs(x) > CURB_X ? CURB_H + .004 : .004; o.position.set(x, y, z); o.rotation.y = r() * TAU; o.castShadow = o.receiveShadow = true; scene.add(o); n++;
    }
    env.prop('loose newspaper', n, 'fore');
  }

  // —— the bedsheet banner on a fire escape: DODGERS / WORLD CHAMPS!, hand-painted, sagging between its ties
  {
    const L = lots.find(l => l.bannerLot), y0 = SHOP + 1 * ST;
    const tex = texOf(canvas(1024, 600, (c, w, h) => {
      const r = rng(77); c.fillStyle = '#f2eee4'; c.fillRect(0, 0, w, h); brushwork(c, w, h, r, { blobs: 16, strokes: 30, a: .07 });
      c.strokeStyle = 'rgba(150,140,150,.35)'; c.lineWidth = 3; for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(r() * w, 0); c.lineTo(r() * w, h); c.stroke(); }
      c.textAlign = 'center'; c.fillStyle = '#1f4fa0'; c.font = '800 190px "Baloo 2"'; c.fillText('DODGERS', w / 2, 230);
      c.fillStyle = '#c4302a'; c.font = '800 128px "Baloo 2"'; c.fillText('WORLD CHAMPS!', w / 2, 430);
      for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? 'rgba(31,79,160,.8)' : 'rgba(196,48,42,.8)'; const x = 90 + r() * (w - 180), y0 = i % 2 ? 240 : 440; c.fillRect(x, y0, 5, 20 + r() * 60); }
      c.fillStyle = '#1f4fa0'; c.font = '800 60px "Baloo 2"'; c.fillText('1955  ·  WE WAITED!', w / 2, 560);
    }));
    const g = new THREE.PlaneGeometry(2.8, 1.6, 28, 16), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), u = (.8 - y) / 1.6; P.setY(i, y - .12 * Math.cos(x / 1.4 * Math.PI / 2) * (1 - u) * 0); P.setZ(i, .05 * Math.sin(x * 4 + y * 2) * u + .1 * u); }
    g.computeVertexNormals();
    const o = new THREE.Mesh(g, toon('#ffffff', { map: tex, side: THREE.DoubleSide }, null, 'banner', { back: .7 })); o.position.set(-1.2, y0 + 1.0 - .82, 1.0); o.castShadow = o.receiveShadow = true; L.g.add(o);
    env.prop('bedsheet banner', 1, 'mid');
  }

  // —— bunting strung across the street between fire escapes (red, white and blue pennants on a sagging line)
  {
    const flag = new THREE.BufferGeometry(); flag.setAttribute('position', new THREE.Float32BufferAttribute([-.14, 0, 0, .14, 0, 0, 0, -.3, 0], 3)); flag.computeVertexNormals();
    const mats = [], cols = [], d = new THREE.Object3D(), C3 = ['#c4302a', '#f2eee4', '#2c5aa8'];
    for (const z of [-14, -39, -64]) { const yA = 8.6, sag = 1.1; for (let i = 0; i <= 40; i++) { const u = i / 40, x = lerp(-FACE_X + .6, FACE_X - .6, u); d.position.set(x, yA - sag * 4 * u * (1 - u), z); d.rotation.set(0, hash(i + z) * .6 - .3, 0); d.updateMatrix(); mats.push(d.matrix.clone()); cols.push(new THREE.Color(C3[i % 3])); } }
    const im = new THREE.InstancedMesh(flag, toon('#ffffff', { side: THREE.DoubleSide }, null, 'bunting', { back: .6 }), mats.length); mats.forEach((M, i) => { im.setMatrixAt(i, M); im.setColorAt(i, cols[i]); }); im.castShadow = true; scene.add(im);
  }

  // —— the back band: the Williamsburgh Savings Bank tower, a painted silhouette far down the street (fog-free, like the hills)
  const towerM = new THREE.MeshBasicMaterial({ color: '#1c2458', fog: false });
  {
    const g = new THREE.Group(); g.position.set(-36, -2, -340); scene.add(g);
    const add = geo => { const o = new THREE.Mesh(geo, towerM); g.add(o); return o; };
    add(B(16, 10, 12, 0, 5, 0)); add(B(9, 26, 9, 0, 22, 0)); add(B(7, 6, 7, 0, 38, 0)); add(B(5, 4, 5, 0, 43, 0));
    const dome = add(lathe([[2.6, 0], [2.4, 1.6], [1.4, 3.2], [.4, 4], [.15, 5.6], [.001, 5.8]], 24)); dome.position.y = 45;
    for (const [x, z] of [[-20, -10], [22, 6], [40, -20], [-48, 8]]) add(B(10 + hash(x) * 10, 8 + hash(z) * 12, 10, x, 4, z));
    env.prop('bank tower', 1, 'back');
  }

  // —— morning steam from a manhole and a low haze far down the street (the engine draws mist in the fog's colour)
  for (let k = 0; k < 4; k++) env.mist({ x: .6 + (k - 1.5) * .1, y: .5 + k * .7, z: -22, sx: 1.4 + k * .6, sy: 1 + k * .3, a: .32 - k * .05 });
  { const r = rng(88); for (let k = 0; k < 14; k++) env.mist({ x: (r() - .5) * 16, y: 1 + r() * 2, z: -50 - r() * 90, sx: 14 + r() * 10, sy: 3 + r() * 2, a: .2 + r() * .15 }); }

  // —— the hero: the dawn bundle of the Daily News (REF: 38 cm tabloid, ~25 cm bundle), twine, the front page, a Brooklyn pennant
  const hero = new THREE.Group(); hero.position.copy(HERO); hero.rotation.y = -.093; scene.add(hero);
  {
    const BX = m(S.paper.cm) / 2, BY = .125, BZ = .145;
    const rr2 = (a, b, ha, hb, r) => { const qa = Math.abs(a) - ha + r, qb = Math.abs(b) - hb + r; return Math.hypot(Math.max(qa, 0), Math.max(qb, 0)) + Math.min(Math.max(qa, qb), 0) - r; };
    const LA = .09, LB = -.07;
    const loopA = p => Math.hypot(Math.abs(rr2(p.y, p.z, BY + .001, BZ + .001, .02)), p.x - LA) - .0042;   // round the short way, near the page foot
    const loopB = p => Math.hypot(Math.abs(rr2(p.x, p.y, BX + .001, BY + .001, .02)), p.z - LB) - .0042;   // round the long way
    const paper = p => { let d = rbox(p, [0, 0, 0], [BX, BY, BZ], .012); d += .0025 * (noise(p.x * 30, p.y * 30, p.z * 30) - .5); return d; };
    const bundleF = p => smin(paper(p), Math.min(loopA(p), loopB(p)), .003);
    const geo = netsBudget(bundleF, [-BX - .02, -BY - .02, -BZ - .02], [BX + .02, BY + .02, BZ + .02], 150000, .0028);
    paintVerts(geo, bundleF, (p, n) => {
      if (Math.min(loopA(p), loopB(p)) < paper(p) + .0005) return [.74, .6, .4].map(v => v * (.9 + .2 * noise(p.x * 300, p.y * 300, p.z * 300)));
      const e = .9 + .05 * Math.sin(p.y * 1400) + .04 * noise(p.x * 60, p.y * 200, p.z * 60);
      return [.93 * e, .9 * e, .82 * e].map((v, i) => p.y < -BY + .01 ? v * [.8, .78, .82][i] : v);
    }, { inkAt: .4, step: .004, light: .18 });
    const b = new THREE.Mesh(geo, toon(VKC, { vertexColors: true }, null, 'bundle', { rim: .5 })); b.castShadow = b.receiveShadow = true; hero.add(b); inked(b, .0016);
    // the front page: masthead, WHO'S A BUM!, the grinning Brooklyn bum
    const page = canvas(640, 840, (c, w, h) => {
      const r = rng(505); c.fillStyle = '#efe9da'; c.fillRect(0, 0, w, h); brushwork(c, w, h, r, { blobs: 10, strokes: 20, a: .05 });
      c.fillStyle = '#2a2632'; c.fillRect(20, 18, w - 40, 86); c.fillStyle = '#efe9da'; c.font = '800 70px "Baloo 2"'; c.textAlign = 'center'; c.fillText('DAILY NEWS', w / 2, 86);
      c.fillStyle = '#2a2632'; c.font = '700 20px "Baloo 2"'; c.fillText("NEW YORK'S PICTURE NEWSPAPER   ·   WEDNESDAY, OCTOBER 5, 1955", w / 2, 132);
      c.fillRect(20, 142, w - 40, 4);
      c.font = '800 128px "Baloo 2"'; c.fillText("WHO'S", w / 2, 262); c.fillText('A BUM!', w / 2, 384);
      // the bum: battered derby, stubble, a wide toothless grin
      const cx = w / 2, cy = 600; c.fillStyle = '#e8d2b4'; c.beginPath(); c.ellipse(cx, cy, 130, 150, 0, 0, 7); c.fill(); c.lineWidth = 7; c.strokeStyle = '#2a2632'; c.stroke();
      c.fillStyle = '#2a2632'; c.beginPath(); c.ellipse(cx, cy - 132, 175, 30, -.08, 0, 7); c.fill(); c.beginPath(); c.ellipse(cx - 4, cy - 175, 108, 72, -.08, Math.PI, 0); c.fill();
      c.fillStyle = '#efe9da'; c.beginPath(); c.moveTo(cx + 40, cy - 230); c.lineTo(cx + 62, cy - 200); c.lineTo(cx + 30, cy - 205); c.fill();
      c.fillStyle = 'rgba(42,38,50,.55)'; for (let i = 0; i < 140; i++) { const a = r() * Math.PI, rr = 60 + r() * 70; c.fillRect(cx + Math.cos(a) * rr * .95, cy + 30 + Math.sin(a) * rr * .8, 3, 3); }
      c.fillStyle = '#5a2228'; c.beginPath(); c.ellipse(cx, cy + 50, 92, 62, 0, 0, Math.PI); c.lineTo(cx - 92, cy + 50); c.fill(); c.stroke();
      c.fillStyle = '#f4f0e8'; c.fillRect(cx + 18, cy + 50, 20, 24); c.strokeRect(cx + 18, cy + 50, 20, 24);
      c.fillStyle = '#2a2632'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(cx + s * 50, cy - 30, 14, 9, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(cx + s * 80, cy - 62); c.quadraticCurveTo(cx + s * 50, cy - 80, cx + s * 22, cy - 60); c.lineWidth = 8; c.stroke(); }
      c.beginPath(); c.moveTo(cx, cy - 20); c.quadraticCurveTo(cx + 28, cy + 10, cx, cy + 20); c.lineWidth = 6; c.stroke();
      c.fillStyle = 'rgba(42,38,50,.8)'; c.font = '700 22px "Baloo 2"'; c.fillText('BROOKLYN CHAMPS OF THE WORLD — SEE PAGES 2, 3, 70, 71', w / 2, h - 26);
    });
    const pg = new THREE.PlaneGeometry(BZ * 2 - .01, BX * 2 - .01); pg.rotateX(-Math.PI / 2); pg.rotateY(Math.PI / 2);
    const pm = new THREE.Mesh(pg, toon('#ffffff', { map: texOf(page) }, null, 'frontPage', { rim: .3 })); pm.position.y = BY + .0009; pm.receiveShadow = true; hero.add(pm);
    // the pennant: Dodger-blue felt, white lettering; tucked under the short loop, over the edge and onto the walk (REF: 76 cm)
    const PL = m(S.pennant.cm), PW = .21, NU = 70, NV = 8, ppos = [], puv = [], pid = [];
    const at = s => { const top = .125, down = BY * 2 - .004, cr = .02;
      if (s < top) return V(0, BY + .0055, .02 + s);
      if (s < top + down) { const u = s - top; return V(0, BY + .0055 - u, BZ + .006 + cr * Math.sin(Math.min(1, u / cr) * Math.PI / 2) * 0); }
      const u = s - top - down; return V(.03 * Math.sin(u * 6), -BY + .003, BZ + .007 + u); };
    for (let i = 0; i <= NU; i++) { const s = i / NU * PL, w = PW * (1 - s / PL * .97), c = at(s); for (let j = 0; j <= NV; j++) { const v = j / NV; ppos.push(.1 + (v - .5) * w + (s > .5 ? .02 * Math.sin(s * 9) : 0), c.y, c.z); puv.push(s / PL, v); } }
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b2 = a + NV + 1; pid.push(a, b2, a + 1, a + 1, b2, b2 + 1); }
    const pgeo = new THREE.BufferGeometry(); pgeo.setAttribute('position', new THREE.Float32BufferAttribute(ppos, 3)); pgeo.setAttribute('uv', new THREE.Float32BufferAttribute(puv, 2)); pgeo.setIndex(pid); pgeo.computeVertexNormals();
    const ptex = texOf(canvas(1024, 288, (c, w, h) => {
      c.fillStyle = '#1f5fb4'; c.fillRect(0, 0, w, h);
      const r = rng(9); for (let i = 0; i < 3000; i++) { c.fillStyle = r() > .5 ? 'rgba(40,110,200,.35)' : 'rgba(20,70,150,.35)'; c.fillRect(r() * w, r() * h, 2, 2); }   // felt nap
      c.fillStyle = '#f4f2ec'; c.fillRect(0, 0, 44, h);
      c.save(); c.translate(80, h / 2 + 30); c.font = 'italic 800 92px "Baloo 2"'; c.textAlign = 'left'; c.fillText('Brooklyn', 0, 0); c.restore();
      c.font = '800 34px "Baloo 2"'; c.fillText('1955 CHAMPS', 520, h / 2 + 22);
    }));
    const pen = new THREE.Mesh(pgeo, toon('#ffffff', { map: ptex, side: THREE.DoubleSide, emissive: new THREE.Color('#1f5fb4'), emissiveIntensity: .22 }, null, 'pennant', { rim: .4 }));
    pen.castShadow = pen.receiveShadow = true; hero.add(env.subject(pen));
  }
  env.heroGroup(hero); env.prop('hero newspaper bundle', 1, 'fore');

  return {
    update(t, L) {
      const night = L.practical;
      litM.emissiveIntensity = .25 + .9 * night; lanternM.emissiveIntensity = .2 + 1.1 * night;
      towerM.color.set('#1c2458').lerp(new THREE.Color('#6a6aa6'), L.dawn);
    },
  };
}
