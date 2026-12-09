// places/medieval/place.js — CONTENT for one place: an English village street c. 1300 at dawn, after the smith worked through
// the night to shoe the lord's warhorse (REF.md). Thatched cottages in their tofts, wattle hurdles, oaks, the church tower and
// the post mill far off; the smithy, its anvil, tongs, tub, rail of new shoes, the war saddle and the last glowing shoe up close.
// Everything is built with the craft kit (env.kit) and the engine's look (env.look); light, camera, sky, fog, post and the
// checks belong to the engine. Sizes come from spec.json (cm, each a REF.md row).
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp, seg, ss, TAU } from '/core/lib.js';

export async function build(env) {
  const { THREE, kit: K, rng, spec, scene } = env, { toon, triplanar, inked } = env.look, S = spec.sizes, m = env.m;
  const { v3, sph, ell, rcone, rbox, smin, smax, noise, netsBudget, surfaceNets, paintVerts, canvas, texOf, planks, stoneBlocks, brushwork, boxUV, lathe, css } = K;
  const HERO = env.hero;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const R = rng(13001297);
  const put = (o, x = 0, y = 0, z = 0, parent = scene) => { o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const VKC = new THREE.Color().setRGB(K.VK, K.VK, K.VK, THREE.SRGBColorSpace);
  const Y = V(0, 1, 0);

  // —— the village layout (REF.md): a 7 m hollow-way street, tofts 16 m along it, houses 9 × 4.5 m with their long side to the street
  const STREET = m(S.street.cm), PLOT = m(S.toft.cm), HL = m(S.houseLength.cm), HW = m(S.houseWidth.cm), WALL = m(S.wallHeight.cm), COAT = m(S.thatch.cm);
  const FRONT = STREET / 2 + .8;                   // front wall line: the street plus a narrow verge before the toft hurdles
  const HX = FRONT + HW / 2;                        // house centre off the street axis
  const PITCH = 50 * Math.PI / 180;                 // long-straw thatch at about 50° (REF)
  const SMITHY = { x: -(STREET / 2 + .8) - 2.5, z: -15.5, w: 5.0, l: 6.0 };   // open front on the street, behind the anvil from the push-in's lens
  const houses = [];
  for (let k = 0; k < 8; k++) { const z = 6 - k * PLOT; if (k !== 1) houses.push({ x: -HX, z, rot: 0, v: k % 3 }); }               // left side; the smithy takes plot 1
  for (let k = 0; k < 8; k++) houses.push({ x: HX, z: 13 - k * PLOT, rot: Math.PI, v: (k + 1) % 3 });                            // right side, fronts face -x
  const ANVIL = V(HERO.x - .32, 0, HERO.z - .02);

  // —— ground: rutted mud street with puddles, grass verges, trampled smithy yard
  const grassTex = texOf(canvas(512, 512, (c, w, h) => {
    const r = rng(5); c.fillStyle = '#5e7a46'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const x = r() * w, y = r() * h, f = r(); c.strokeStyle = f > .7 ? `rgba(190,210,150,${.4 + r() * .3})` : f > .3 ? 'rgba(52,84,48,.55)' : 'rgba(140,150,90,.5)'; c.lineWidth = .8 + r() * 1.8; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + (r() - .5) * 6, y - 5, x + (r() - .5) * 8, y - 8 - r() * 10); c.stroke(); }
    brushwork(c, w, h, r, { blobs: 40, strokes: 80, a: .08 });
  }));
  const mudTex = texOf(canvas(512, 512, (c, w, h) => {
    const r = rng(6); c.fillStyle = '#7d6654'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) { c.fillStyle = r() > .5 ? 'rgba(50,36,32,.45)' : 'rgba(140,112,88,.35)'; c.beginPath(); c.ellipse(r() * w, r() * h, 4 + r() * 18, 3 + r() * 8, r() * 3, 0, 7); c.fill(); }
    for (let i = 0; i < 500; i++) { c.fillStyle = r() > .5 ? 'rgba(160,140,110,.5)' : 'rgba(70,60,62,.5)'; c.fillRect(r() * w, r() * h, 2 + r() * 4, 1 + r() * 3); }
    for (let i = 0; i < 60; i++) { c.strokeStyle = 'rgba(40,28,26,.35)'; c.lineWidth = 2; const x = r() * w, y = r() * h; c.beginPath(); c.arc(x, y, 6 + r() * 5, 0, Math.PI); c.stroke(); }   // hoof prints
    brushwork(c, w, h, r, { blobs: 30, strokes: 40, a: .07 });
  }));
  const blotTex = texOf(canvas(256, 256, (c, w, h) => { const r = rng(7); c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); for (let i = 0; i < 160; i++) { const g = r(); c.fillStyle = `rgba(${g > .5 ? 255 : 0},${g > .5 ? 255 : 0},${g > .5 ? 255 : 0},.12)`; c.beginPath(); c.arc(r() * w, r() * h, 8 + r() * 40, 0, 7); c.fill(); } }), { srgb: false });
  const groundU = { grassT: { value: grassTex }, mudT: { value: mudTex }, blotT: { value: blotTex }, sky: { value: new THREE.Color('#6a78a8') } };
  const groundM = toon('#ffffff', {}, s => {
    Object.assign(s.uniforms, groundU);
    s.vertexShader = 'varying vec3 vWP;\n' + s.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = 'varying vec3 vWP; uniform sampler2D grassT, mudT, blotT; uniform vec3 sky;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      vec2 w = vWP.xz; float bl = texture2D(blotT, w * .05).r + (texture2D(blotT, w * .23).r - .5) * .5;
      float ax = abs(w.x);
      float street = 1. - smoothstep(${(STREET / 2 - .5).toFixed(2)} + bl * .8, ${(STREET / 2 + .2).toFixed(2)} + bl * .8, ax);
      street = max(street, (1. - smoothstep(.7, 1.1, abs(w.x - ${SMITHY.x.toFixed(2)} * .5) / 3.)) * (1. - smoothstep(4.5, 5.5, abs(w.y - ${SMITHY.z.toFixed(2)}))));
      float rut = smoothstep(.2, .05, abs(ax - .85)) * street;
      vec3 g = texture2D(grassT, w * .5).rgb, so = texture2D(mudT, w * .35).rgb;
      vec3 col = mix(g, so, street);
      col = mix(col, so * vec3(.72, .7, .74), rut * .6);
      float pud = smoothstep(.71, .75, bl + rut * .1) * street;
      col = mix(col, sky * .7 + so * .15, pud * .85);
      float soot = (1. - smoothstep(1.2, 3.4, length(w - vec2(${(SMITHY.x + 3.4).toFixed(2)}, ${SMITHY.z.toFixed(2)})))) * .45;
      col = mix(col, vec3(.2, .18, .2), soot);
      diffuseColor.rgb *= col;`);
  }, 'mground');
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 320), groundM); ground.rotation.x = -Math.PI / 2; ground.position.z = -80; ground.receiveShadow = true; scene.add(ground);

  // —— painted maps: limewashed daub, straw, oak planks, stone
  const daubTex = texOf(canvas(512, 512, (c, w, h) => {
    const r = rng(21); c.fillStyle = '#d9cdb0'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { c.fillStyle = r() > .5 ? 'rgba(190,170,130,.35)' : 'rgba(245,238,220,.4)'; c.beginPath(); c.ellipse(r() * w, r() * h, 10 + r() * 40, 6 + r() * 20, r() * 3, 0, 7); c.fill(); }
    for (let i = 0; i < 26; i++) { c.strokeStyle = 'rgba(74,48,48,.45)'; c.lineWidth = 1.2; let x = r() * w, y = r() * h; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - .5) * 30; y += 8 + r() * 14; c.lineTo(x, y); } c.stroke(); }
    c.fillStyle = 'rgba(110,84,64,.5)'; c.fillRect(0, h - 40, w, 40);   // splashed mud at the foot
    brushwork(c, w, h, r, { blobs: 30, strokes: 70, a: .07 });
  }));
  const strawTex = texOf(canvas(512, 512, (c, w, h) => {
    const r = rng(23); c.fillStyle = css([.62, .52, .36]); c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2400; i++) { const x = r() * w, y = r() * h, L = 14 + r() * 30, t = r(); c.strokeStyle = t > .7 ? 'rgba(240,215,150,.6)' : t > .35 ? 'rgba(150,118,70,.55)' : 'rgba(80,62,52,.45)'; c.lineWidth = .8 + r() * 1.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - .5) * 4, y + L); c.stroke(); }
    brushwork(c, w, h, r, { blobs: 20, strokes: 40, a: .06 });
  }));
  const WOOD = planks({ base: [.42, .32, .24], n: 4, seed: 3 });
  const woodVM = toon('#d8d0d8', { map: WOOD.map, normalMap: WOOD.normal, vertexColors: true }, null, 'mwoodV');
  const STONE = stoneBlocks({ base: [.66, .62, .56], rows: 6, cols: 3, seed: 17 });
  const stoneM = toon('#ffffff', { map: STONE.map, normalMap: STONE.normal }, null, 'mstone');
  const daubM = toon('#ffffff', { map: daubTex }, null, 'mdaub', { rim: .3 });
  const ironM = toon('#4a4552', {}, null, 'miron', { rim: .5, gloss: .6 });

  // a board with its grain along its longest side and worn, lighter ends (boxUV, the kit's planks map)
  function board(w, h, d, { plank = 0, chip = 0, seed = 1, dark = 1 } = {}) {
    const g = boxUV(w, h, d, 1), uv = g.attributes.uv, P = g.attributes.position, N = g.attributes.normal, col = new Float32Array(P.count * 3), r = rng(seed);
    const long = Math.max(w, h, d), along = w === long ? 'x' : h === long ? 'y' : 'z';
    for (let i = 0; i < uv.count; i++) {
      const a = along === 'x' ? P.getX(i) : along === 'y' ? P.getY(i) : P.getZ(i);
      const n = [N.getX(i), N.getY(i), N.getZ(i)].map(Math.abs);
      const short = along === 'y' ? (n[2] > .5 ? P.getX(i) / w : P.getZ(i) / d) : along === 'x' ? (n[2] > .5 ? P.getY(i) / h : P.getZ(i) / d) : (n[0] > .5 ? P.getY(i) / h : P.getX(i) / w);
      uv.setXY(i, (plank + .5 + short * .8) / 4, a / long * .9 + .5 + r() * .02);
      const top = N.getY(i) > .5 ? 1 : 0, edge = Math.abs(a) / (long / 2);
      const k = (1 - chip * ss(seg(edge, .85, 1)) * .35) * dark; col.set([lerp(k, .93, top * .5), lerp(k, .95, top * .5), lerp(k, 1.0, top * .5)], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
  }
  const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };

  // —— the thatch: a hipped long-straw roof sculpted as a field (50° slopes, a rolled ridge, lumpy coats, eaves 30 cm deep)
  function roofField(seed, Lh, Wh, eave) {
    const r = rng(seed), t = Math.tan(PITCH), k = 1 / Math.sqrt(1 + t * t), ridge = eave + Wh * t, Lr = Math.max(.3, Lh - Wh * .8);
    const sag = .05 + r() * .08, ph = r() * 10;
    const f = p => {
      const s = Math.sin((p.z + ph) * .9) * sag * ss(seg(Math.abs(p.z), 0, Lr));
      let d = smax((p.y - ridge - s + Math.abs(p.x) * t) * k, (p.y - ridge + (Math.abs(p.z) - Lr) * t * 1.25) * k, .35);
      d = smax(d, eave - p.y, .12);
      d = smin(d, rcone(p, [0, ridge - .12 + s, -Lr - .2], [0, ridge - .12 + s, Lr + .2], .24, .24), .2);   // the ridge roll
      return d + .07 * (noise(p.x * 1.3 + ph, p.y * 1.3, p.z * 1.3) - .5) + .03 * (noise(p.x * 4.5, p.y * 4.5, p.z * 4.5 + ph) - .5);
    };
    return { f, ridge, eave, Lh, Wh, Lr, t, k };
  }
  function buildRoof(T, budget) {
    const geo = netsBudget(T.f, [-T.Wh - .4, T.eave - .3, -T.Lh - .4], [T.Wh + .4, T.ridge + .5, T.Lh + .4], budget, .07);
    const r = rng(29);
    const age = .2 + r() * .5;
    paintVerts(geo, T.f, (p, n) => {
      let c = [.78, .64, .4];
      const old = ss(seg(noise(p.x * .8, p.y * .8, p.z * .8), .35, .75)) * age;
      c = c.map((v, i) => lerp(v, [.5, .44, .38][i], old));
      const ridgeK = ss(seg(p.y, T.ridge - .5, T.ridge - .2)); c = c.map((v, i) => lerp(v, [.46, .36, .26][i], ridgeK * .7));
      const moss = ss(seg(T.eave + .9 - p.y, 0, .6)) * ss(seg(noise(p.x * 2, p.y * 2, p.z * 2), .5, .7)); c = c.map((v, i) => lerp(v, [.4, .5, .28][i], moss * .7));
      if (n.y < -.4) c = c.map(v => v * .55);   // the dark straw butts under the eave
      return c;
    }, { inkAt: .45, step: .12, light: .2 });
    return geo;
  }
  const thatchM = toon(VKC, { vertexColors: true }, triplanar(strawTex, .9, .8), 'mthatch', { rim: .7 });
  const HOUSE_ROOFS = [101, 103, 107].map(s => { const T = roofField(s, HL / 2 + .45, HW / 2 + COAT + .15, WALL); return { T, geo: buildRoof(T, 90000) }; });

  // —— the cottages: daub panels in an oak frame, a plank door and a shutter to the street (front = local +x)
  const daubGeo = boxUV(HW, WALL + .3, HL, 1.6); daubGeo.translate(0, (WALL + .3) / 2, 0);
  function frameGeo(seed) {
    const parts = [], r = rng(seed); let s = 0;
    for (const x of [-HW / 2 - .03, HW / 2 + .03]) {
      for (let z = -HL / 2; z <= HL / 2 + .01; z += HL / 6) parts.push(at(board(.16, WALL + .25, .16, { plank: Math.floor(r() * 4), chip: .8, seed: s++ }), x, (WALL + .25) / 2, z));
      parts.push(at(board(.2, .18, HL + .2, { plank: 1, chip: .6, seed: s++ }), x, .09, 0));
      parts.push(at(board(.14, .12, HL, { plank: 2, chip: .3, seed: s++ }), x, WALL * .55, 0));
    }
    for (const z of [-HL / 2 - .03, HL / 2 + .03]) for (const x of [-HW / 4, HW / 4]) parts.push(at(board(.14, WALL + .2, .14, { plank: 3, seed: s++ }), x, (WALL + .2) / 2, z));
    const dz = (r() - .5) * HL * .4;
    for (let b = 0; b < 5; b++) parts.push(at(board(.06, 1.62, .19, { plank: b % 4, chip: 1, seed: 40 + b, dark: .72 }), HW / 2 + .1, .81, dz - .38 + b * .19));
    parts.push(at(board(.08, .1, 1.1, { plank: 2, seed: 50, dark: .8 }), HW / 2 + .14, 1.66, dz));
    for (const zz of [HL / 2 - 1.4, -HL / 2 + 1.2]) if (Math.abs(zz - dz) > 1.2) {
      parts.push(at(board(.05, .46, .6, { plank: 1, chip: 1, seed: 60 + zz, dark: .85 }), HW / 2 + .1, 1.15, zz));
      parts.push(at(board(.07, .08, .7, { plank: 0, seed: 70 + zz }), HW / 2 + .12, .89, zz));
    }
    return mergeGeometries(parts);
  }
  const FRAMES = [1, 2, 3].map(frameGeo);
  const houseMat = h => new THREE.Matrix4().compose(V(h.x, 0, h.z), new THREE.Quaternion().setFromAxisAngle(Y, h.rot), V(1, 1, 1));
  {
    const dm = new THREE.InstancedMesh(daubGeo, daubM, houses.length);
    houses.forEach((h, i) => dm.setMatrixAt(i, houseMat(h))); dm.castShadow = dm.receiveShadow = true; scene.add(dm); inked(dm, .02);
    for (let v = 0; v < 3; v++) {
      const hs = houses.filter(h => h.v === v); if (!hs.length) continue;
      const rf = new THREE.InstancedMesh(HOUSE_ROOFS[v].geo, thatchM, hs.length), fr = new THREE.InstancedMesh(FRAMES[v], woodVM, hs.length);
      hs.forEach((h, i) => { const M = houseMat(h); rf.setMatrixAt(i, M); fr.setMatrixAt(i, M); });
      rf.castShadow = rf.receiveShadow = fr.castShadow = fr.receiveShadow = true; scene.add(rf, fr); inked(rf, .03); inked(fr, .012);
    }
    const far = h => h.z < -40;
    env.prop('cottage', houses.filter(h => !far(h)).length, 'mid'); env.prop('cottage', houses.filter(far).length, 'back');
    const ridge = HOUSE_ROOFS[0].T.ridge;
    houses.forEach((h, i) => env.collider(`cottage ${i}`, P => {
      const dx = Math.abs(P.x - h.x), dz = Math.abs(P.z - h.z); if (dx > 8 || dz > 10) return Math.hypot(Math.max(dx - 3, 0), Math.max(dz - 5.2, 0));
      const q = { x: P.x - h.x, y: P.y, z: P.z - h.z };
      const T = HOUSE_ROOFS[h.v].T, roof = Math.max((q.y - T.ridge + Math.abs(q.x) * T.t) * T.k, (q.y - T.ridge + (Math.abs(q.z) - T.Lr) * T.t * 1.25) * T.k, T.eave - .1 - q.y) - .1;
      return Math.min(rbox(q, [0, WALL / 2, 0], [HW / 2 + .15, WALL / 2, HL / 2 + .15]), roof, q.y > ridge + 1 ? q.y - ridge - .3 : 1e9);
    }));
  }

  // —— wattle hurdles along the toft fronts (REF: 180 × 105 cm, hazel rods woven through ten stakes)
  {
    const HH = m(S.hurdle.cm), LEN = 1.8, parts = [];
    for (let i = 0; i < 10; i++) { const g = new THREE.CylinderGeometry(.018, .024, HH + .2, 6); g.translate(-LEN / 2 + (i + .5) * LEN / 10, (HH + .2) / 2 - .1, 0); parts.push(g); }
    for (let j = 0; j < 12; j++) {
      const y = .1 + j * (HH - .16) / 11, pts = [];
      for (let k = 0; k <= 40; k++) { const x = -LEN / 2 - .04 + k * (LEN + .08) / 40; pts.push(V(x, y + .01 * Math.sin(k * .7 + j), .032 * Math.sin((x + LEN / 2) / (LEN / 10) * Math.PI + j * Math.PI))); }
      const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, .014, 5); tg.deleteAttribute('uv'); parts.push(tg);
    }
    parts.forEach(g => { if (g.attributes.uv) g.deleteAttribute('uv'); });
    const hg = mergeGeometries(parts.map(g => g.index ? g : g));
    const hurdleM = toon('#8a6a4c', {}, null, 'mhurdle', { rim: .4 });
    const mats = [], cols = [], r = rng(31);
    for (const side of [-1, 1]) for (let z = 19; z > -122; z -= LEN + .02) {
      const blocked = houses.some(h => Math.sign(h.x) === side && Math.abs(z - h.z) < HL / 2 + 1.2) || (side < 0 && Math.abs(z - SMITHY.z) < SMITHY.l / 2 + .9);
      if (blocked || r() < .08) continue;
      mats.push(new THREE.Matrix4().compose(V(side * (FRONT - .3), 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - .5) * .05, Math.PI / 2 + (r() - .5) * .06, (r() - .5) * .06)), V(1, .95 + r() * .1, 1)));
      cols.push(new THREE.Color().setScalar(.8 + r() * .35));
    }
    const im = new THREE.InstancedMesh(hg, hurdleM, mats.length); mats.forEach((M, i) => { im.setMatrixAt(i, M); im.setColorAt(i, cols[i]); });
    im.castShadow = im.receiveShadow = true; scene.add(im); inked(im, .006); env.prop('wattle hurdle', mats.length, 'mid');
  }

  // —— oaks behind the tofts: a sculpted crown of clumped masses on a trunk and limbs (REF: about 12 m)
  const OAK_H = m(S.oak.cm);
  function oakField(seed) {
    const r = rng(seed), clumps = [], cy = OAK_H * .62, rx = 4.6 + r() * .8, ry = 3.4 + r() * .5;
    for (let k = 0; k < 46; k++) { const a = r() * TAU, e = -.45 + r() * 1.8, rad = .9 + r() * .9; clumps.push([Math.cos(a) * Math.cos(e) * (rx - rad * .7), cy + Math.sin(e) * (ry - rad * .6), Math.sin(a) * Math.cos(e) * (rx - rad * .7), rad]); }
    const limbs = [0, 1, 2, 3].map(i => { const a = i / 4 * TAU + r(); return [Math.cos(a) * 2.6, cy - .6 + r(), Math.sin(a) * 2.6]; });
    const canopy = p => { let d = 1e9; for (const [x, y, z, s] of clumps) d = smin(d, Math.hypot(p.x - x, p.y - y, p.z - z) - s, .6);
      return d + .25 * (noise(p.x * .9, p.y * .9, p.z * .9) - .5) + .12 * (noise(p.x * 2.6, p.y * 2.6, p.z * 2.6) - .5); };
    const wood = p => { let d = rcone(p, [0, -.1, 0], [.1, cy - 1.2, .05], .55, .38); for (const L of limbs) d = smin(d, rcone(p, [.1, cy - 1.8, .05], L, .3, .14), .4); return d; };
    return { f: p => Math.min(canopy(p), wood(p)), canopy, wood, rx };
  }
  const leafTex = texOf(canvas(512, 512, (c, w, h) => {
    const r = rng(41); c.fillStyle = css([.36, .46, .28]); c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1100; i++) { const x = r() * w, y = r() * h, a = r() * TAU, L = 8 + r() * 12, t = r(); c.save(); c.translate(x, y); c.rotate(a);
      c.fillStyle = css(t > .66 ? [.56, .66, .36] : t > .33 ? [.34, .48, .28] : [.22, .32, .22]); c.beginPath(); c.ellipse(0, 0, L, L * .55, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(70,40,56,.5)'; c.lineWidth = 1; c.stroke(); c.restore(); }
  }));
  const oakM = toon(VKC, { vertexColors: true }, triplanar(leafTex, .6, .85), 'moak', { rim: .7, back: .3 });
  const OAKS = [5, 9].map(seed => { const T = oakField(seed), geo = netsBudget(T.f, [-6.5, -.2, -6.5], [6.5, OAK_H + .4, 6.5], 70000, .16);
    paintVerts(geo, T.f, (p, n) => T.wood(p) < T.canopy(p) + .05 ? [.36, .3, .27].map(v => v * (.8 + .4 * noise(p.x * 6, p.y * 2, p.z * 6))) : [.27, .4, .22].map((v, i) => lerp(v, [.5, .6, .3][i], .6 * Math.max(0, n.y) * noise(p.x, p.y, p.z))), { inkAt: .45, step: .25, light: .2 });
    return { T, geo }; });
  const oaks = [];
  { const r = rng(43); for (const side of [-1, 1]) for (let z = 10; z > -150; z -= 11 + r() * 8) oaks.push({ x: side * (16 + r() * 10), z, v: Math.floor(r() * 2), rot: r() * TAU, s: .85 + r() * .3 });
    for (const [x, z] of [[-9, -128], [13, -132], [-14, -140]]) oaks.push({ x, z, v: 0, rot: r() * TAU, s: 1.1 }); }
  OAKS.forEach((O, vi) => { const list = oaks.filter(o => o.v === vi), im = new THREE.InstancedMesh(O.geo, oakM, list.length);
    list.forEach((o, i) => im.setMatrixAt(i, new THREE.Matrix4().compose(V(o.x, 0, o.z), new THREE.Quaternion().setFromAxisAngle(Y, o.rot), V(o.s, o.s, o.s))));
    im.castShadow = im.receiveShadow = true; scene.add(im); inked(im, .03); });
  env.prop('oak tree', oaks.filter(o => o.z >= -40).length, 'mid'); env.prop('oak tree', oaks.filter(o => o.z < -40).length, 'back');
  oaks.forEach((o, i) => env.collider(`oak ${i}`, P => Math.hypot(P.x - o.x, P.z - o.z) - 6.5 * o.s));

  // —— the church tower at the end of the street and its nave (REF: a 17 m parish tower), rubble stone, battlements
  {
    const TW = m(S.tower.cm), g = new THREE.Group(); g.position.set(3, 0, -128); scene.add(g);
    const parts = [boxUV(5.2, TW, 5.2, 2.4).translate(0, TW / 2, 0)];
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { parts.push(boxUV(.9, .9, .5, 2.4).translate(-2.15 + i * 1.43, TW + .45, s * 2.35)); parts.push(boxUV(.5, .9, .9, 2.4).translate(s * 2.35, TW + .45, -2.15 + i * 1.43)); }
    for (const s of [-1, 1]) parts.push(boxUV(.6, TW * .7, .6, 2.4).translate(s * 2.75, TW * .35, 2.75));
    parts.push(boxUV(7, 6, 14, 2.4).translate(0, 3, -9.6));
    const tower = new THREE.Mesh(mergeGeometries(parts), stoneM); tower.castShadow = tower.receiveShadow = true; g.add(tower); inked(tower, .04);
    const nave = roofField(111, 7.6, 4.0, 6); const ng = netsBudget(nave.f, [-4.4, 5.7, -8], [4.4, nave.ridge + .5, 8], 40000, .12);
    paintVerts(ng, nave.f, () => [.56, .46, .34], { inkAt: .45, step: .15 });
    const nm = new THREE.Mesh(ng, thatchM); nm.position.set(0, 0, -9.6); nm.castShadow = nm.receiveShadow = true; g.add(nm); inked(nm, .03);
    const slit = new THREE.Mesh(boxUV(.25, 1.2, .1), toon('#3a3040')); slit.position.set(0, TW * .7, 2.62); g.add(slit);
    env.prop('church tower', 1, 'back'); env.collider('church', P => rbox({ x: P.x - 3, y: P.y, z: P.z + 132 }, [0, TW / 2, 0], [4, TW / 2 + 1, 12]));
  }

  // —— the post mill on its rise (REF: body 17 × 11 ft, 9.9 m overall), four sails turning in the dawn wind
  let SAILS;
  {
    const MH = m(S.postMill.cm), g = new THREE.Group(); g.position.set(-34, 0, -96); g.rotation.y = .5; scene.add(g);
    const moundF = p => ell(p, [0, -1.5, 0], [10, 3.6, 10]) + .3 * (noise(p.x * .3, 0, p.z * .3) - .5);
    const mg = paintVerts(surfaceNets(moundF, [-11, -.2, -11], [11, 2.4, 11], .3), moundF, () => [.4, .52, .3], { inkAt: .4, step: .3 });
    const mound = new THREE.Mesh(mg, toon(VKC, { vertexColors: true }, triplanar(grassTex, .4, .6), 'mmound')); mound.receiveShadow = true; g.add(mound);
    const base = 2.0, mm = woodVM, parts = [];
    parts.push(at(board(.4, 3.6, .4, { plank: 1, seed: 1 }), 0, base + 1.8, 0));
    for (const a of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) { parts.push(at(board(.22, 2.6, .22, { plank: 2, seed: 2 + a }), Math.cos(a) * 1.0, base + 1.0, Math.sin(a) * 1.0, Math.sin(a) * .6, 0, -Math.cos(a) * .6)); }
    parts.push(at(board(5.2, .35, 3.4, { plank: 0, seed: 7 }), 0, base + 3.6, 0));
    const body = boxUV(3.4, 4.6, 5.2, 1); body.translate(0, base + 6.0, 0); body.setAttribute('color', new THREE.BufferAttribute(new Float32Array(body.attributes.position.count * 3).fill(.95), 3)); parts.push(body);
    const roofG = lathe([[2.8, 0], [2.4, .5], [1.4, .9], [.05, 1.0]], 4); roofG.rotateY(Math.PI / 4); roofG.scale(.9, 1.2, 1.3); roofG.translate(0, base + 8.3, 0);
    roofG.setAttribute('color', new THREE.BufferAttribute(new Float32Array(roofG.attributes.position.count * 3).fill(.7), 3)); roofG.deleteAttribute('uv'); roofG.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(roofG.attributes.position.count * 2), 2)); parts.push(roofG);
    parts.push(at(board(.18, .18, 5.5, { plank: 3, seed: 9 }), 0, base + 3.2, -4.3, .5, 0, 0));
    const mill = new THREE.Mesh(mergeGeometries(parts), mm); mill.castShadow = mill.receiveShadow = true; g.add(mill); inked(mill, .03);
    SAILS = new THREE.Group(); SAILS.position.set(0, Math.min(MH - 1.6, base + 7.2), 2.8); g.add(SAILS);
    const sp = [];
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2;
      sp.push(at(board(.16, 7.6, .14, { plank: 1, seed: 20 + k }), 0, 3.8, 0, 0, 0, 0).rotateZ(a));
      for (let b = 0; b < 9; b++) sp.push(at(board(1.3, .06, .05, { plank: 0, seed: 30 + b }), .45, 1.6 + b * .7, .05).rotateZ(a));
      for (const x of [-.18, 1.1]) sp.push(at(board(.06, 6.2, .05, { plank: 2, seed: 40 + x }), x, 4.4, .05).rotateZ(a)); }
    const sails = new THREE.Mesh(mergeGeometries(sp), woodVM); sails.castShadow = true; SAILS.add(sails); inked(sails, .02);
    env.prop('post mill', 1, 'back'); env.collider('post mill', P => Math.hypot(P.x + 34, P.z + 96) - 11);
  }

  // —— the smithy: an open-fronted shed with a thatched roof, daub back and sides, oak posts to the street
  {
    const { x: sx, z: sz, w: sw, l: sl } = SMITHY, g = new THREE.Group(); g.position.set(sx, 0, sz); scene.add(g);
    const EAVE = 2.2, T = roofField(211, sl / 2 + .4, sw / 2 + .5, EAVE);
    const rg = buildRoof(T, 60000); const roof = new THREE.Mesh(rg, thatchM); roof.castShadow = roof.receiveShadow = true; g.add(roof); inked(roof, .025);
    const walls = [boxUV(.25, EAVE + .2, sl, 1.6).translate(-sw / 2, (EAVE + .2) / 2, 0)];
    for (const s of [-1, 1]) walls.push(boxUV(sw * .7, EAVE + .2, .25, 1.6).translate(-sw * .15, (EAVE + .2) / 2, s * sl / 2));
    const wm = new THREE.Mesh(mergeGeometries(walls), daubM); wm.castShadow = wm.receiveShadow = true; g.add(wm); inked(wm, .015);
    const fp = []; let s = 0;
    for (const z of [-sl / 2 + .1, 0, sl / 2 - .1]) fp.push(at(board(.2, EAVE + .3, .2, { plank: s % 4, chip: 1, seed: 300 + s++ }), sw / 2 - .1, (EAVE + .3) / 2, z));
    fp.push(at(board(.22, .2, sl + .3, { plank: 2, seed: 310 }), sw / 2 - .1, EAVE + .05, 0));
    fp.push(at(board(.7, .08, .08, { plank: 1, seed: 311 }), sw / 2 + .2, 2.25, sl / 2 - .14));                // the lantern's bracket
    const fm = new THREE.Mesh(mergeGeometries(fp), woodVM); fm.castShadow = fm.receiveShadow = true; g.add(fm); inked(fm, .01);
    env.prop('smithy', 1, 'fore');
    env.collider('smithy', P => { const q = { x: P.x - sx, y: P.y, z: P.z - sz }; return Math.min(rbox(q, [0, (T.ridge + .3) / 2, 0], [sw / 2 + .5, (T.ridge + .3) / 2, sl / 2 + .4]), 1e9); });

    // the forge hearth: a raised stone hearth, the fire's coals still glowing, the bellows beside it
    const hearth = new THREE.Mesh(boxUV(1.4, .85, 1.5, .9).translate(0, .425, 0), stoneM); put(hearth, -sw / 2 + .95, 0, 0, g); inked(hearth, .01);
    const coalF = p => { let d = ell(p, [0, 0, 0], [.42, .1, .45]); for (let k = 0; k < 14; k++) d = smin(d, sph(p, [Math.sin(k * 2.3) * .3, .06, Math.cos(k * 1.7) * .32], .07), .04); return d + .02 * (noise(p.x * 30, p.y * 30, p.z * 30) - .5); };
    const coals = new THREE.Mesh(paintVerts(surfaceNets(coalF, [-.5, -.12, -.52], [.5, .16, .52], .018), coalF, (p) => noise(p.x * 14, p.y * 14, p.z * 14) > .55 ? [.95, .42, .12] : [.24, .2, .22], { inkAt: .4, step: .02 }),
      toon(VKC, { vertexColors: true, emissive: '#ff5a14', emissiveIntensity: .55 }, null, 'mcoal'));
    put(coals, -sw / 2 + .95, .86, 0, g); inked(coals, .004);
    const hood = new THREE.Mesh(lathe([[.75, 0], [.55, .5], [.2, 1.1], [.18, 1.6]], 4).rotateY(Math.PI / 4), toon('#8a7a70')); put(hood, -sw / 2 + .95, 1.45, 0, g); inked(hood, .01);
    const bellowsF = p => { const q = { x: p.x, y: p.y - .08 * Math.max(0, p.x + .5), z: p.z }; let d = ell(q, [0, 0, 0], [.55, .14, .32]); d = smax(d, Math.abs(q.z) - .3 + .25 * Math.max(0, p.x), .04); d = smin(d, rcone(p, [.5, 0, 0], [.85, -.04, 0], .06, .03), .05); return d; };
    const bel = new THREE.Mesh(paintVerts(surfaceNets(bellowsF, [-.62, -.22, -.36], [.92, .22, .36], .02), bellowsF, (p, n) => Math.abs(n.y) > .7 ? [.46, .34, .24] : [.5, .3, .2], { inkAt: .45, step: .03 }), toon(VKC, { vertexColors: true }, null, 'mbellows'));
    put(bel, -sw / 2 + .55, 1.05, 1.15, g); bel.rotation.y = -.5; inked(bel, .006);
    env.prop('forge hearth', 1, 'fore');

    // the rail of new shoes between the front posts: a night's work (14 shoes)
    const rail = new THREE.Mesh(board(.08, .08, 2.6, { plank: 2, seed: 320 }), woodVM); put(rail, sw / 2 + .02, 1.55, -1.4, g); inked(rail, .004);
    g.userData.railZ = -1.4;
  }

  // —— horseshoes (REF: 11.2 × 10.6 cm, six nail holes, calkins): one sculpt, the hero and the rail share it
  const SH = m(S.horseshoe.cm), RR = SH * .366, WEB = SH * .21, ARM = SH * .52, TH = .009;
  const shoeF = p => {
    const r = Math.hypot(p.x, p.z), ang = Math.atan2(p.x, p.z);
    const wav = .0025 * Math.cos(ang * 7);
    let d2 = p.z >= 0 ? Math.abs(r - RR) - WEB / 2 - wav : Math.min(Math.hypot(Math.abs(p.x) - RR, Math.max(0, -p.z - ARM) + Math.max(0, p.z)) - WEB / 2 - .002 * Math.cos(p.z * 120), 1e9);
    d2 = Math.max(d2, -p.z - ARM);
    let d = smax(d2, Math.abs(p.y) - TH / 2, .002);
    for (let k = 0; k < 6; k++) { const a = (-1.15 + k * .46) + (k > 2 ? .0 : 0), hx = Math.sin(a) * RR * 1.08, hz = Math.cos(a) * RR * 1.08 - (Math.abs(a) > 1 ? .01 : 0); d = smax(d, -(Math.hypot(p.x - hx, p.z - hz) - .0032), .0012); }
    for (const s of [-1, 1]) d = smin(d, rbox(p, [s * RR, -TH * .9, -ARM + .006], [WEB * .45, TH * .7, .007], .002), .002);
    return d;
  };
  const shoeGeo = surfaceNets(shoeF, [-.07, -.022, -.072], [.07, .014, .065], .0016);
  paintVerts(shoeGeo, shoeF, (p, n) => [.36, .34, .4].map(v => v * (.85 + .3 * noise(p.x * 200, p.y * 200, p.z * 200))), { inkAt: .4, step: .003 });
  {
    const im = new THREE.InstancedMesh(shoeGeo, toon(VKC, { vertexColors: true }, null, 'mshoe', { rim: .6, gloss: .8 }), 14), d = new THREE.Object3D(), r = rng(51);
    for (let k = 0; k < 14; k++) { d.position.set(SMITHY.x + SMITHY.w / 2 + .1, 1.55 - .06, SMITHY.z - 1.4 - 1.2 + k * .185); d.rotation.set(Math.PI / 2 + (r() - .5) * .2, Math.PI / 2, (r() - .5) * .2); d.updateMatrix(); im.setMatrixAt(k, d.matrix); }
    im.castShadow = true; scene.add(im); inked(im, .002); env.prop('rail of new horseshoes', 14, 'fore');
  }

  // —— the anvil in its elm stump (REF: face at 80 cm), the tongs with the last shoe, the hammer laid on the reins
  {
    const FACE = m(S.anvil.cm), ST = FACE - .18;
    const stumpF = p => { let d = rcone(p, [0, -.05, 0], [0, ST - .03, 0], .27, .24); d = smax(d, p.y - ST, .02); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + .4; d = smin(d, rcone(p, [0, .05, 0], [Math.cos(a) * .42, -.04, Math.sin(a) * .42], .1, .04), .08); } return d + .012 * (noise(p.x * 18, p.y * 4, p.z * 18) - .5); };
    const sg = paintVerts(surfaceNets(stumpF, [-.55, -.08, -.55], [.55, ST + .04, .55], .016), stumpF, (p, n) => n.y > .8 ? [.66, .52, .38].map(v => v * (.85 + .3 * Math.sin(Math.hypot(p.x, p.z) * 120))) : [.38, .3, .26].map(v => v * (.8 + .4 * noise(p.x * 30, p.y * 6, p.z * 30))), { inkAt: .45, step: .02 });
    const stump = new THREE.Mesh(sg, toon(VKC, { vertexColors: true }, null, 'mstump')); put(stump, ANVIL.x, 0, ANVIL.z); inked(stump, .005);
    const anvilF = p => { let d = rbox(p, [0, .09, 0], [.13, .09, .075], .012); d = smin(d, rcone(p, [0, .155, -.07], [0, .165, -.2], .04, .012), .02); d = smax(d, -(rbox(p, [.07, .18, 0], [.012, .02, .012])), .002); d = smin(d, rbox(p, [0, .02, 0], [.15, .03, .09], .01), .02); return d; };
    const ag = paintVerts(surfaceNets(anvilF, [-.18, -.02, -.24], [.18, .2, .12], .005), anvilF, (p, n) => n.y > .8 && p.y > .17 ? [.62, .6, .66] : [.3, .28, .33].map(v => v * (.85 + .3 * noise(p.x * 40, p.y * 40, p.z * 40))), { inkAt: .45, step: .008 });
    const anvil = new THREE.Mesh(ag, toon(VKC, { vertexColors: true }, null, 'manvil', { rim: .6, gloss: .9 })); put(anvil, ANVIL.x, ST, ANVIL.z); inked(anvil, .004);
    env.prop('anvil on a stump', 1, 'fore');
    env.collider('anvil and stump', P => Math.min(rbox({ x: P.x - ANVIL.x, y: P.y, z: P.z - ANVIL.z }, [0, FACE / 2, 0], [.15, FACE / 2, .1]), rbox({ x: P.x - ANVIL.x, y: P.y, z: P.z - ANVIL.z }, [0, .3, 0], [.28, .3, .28])));

    // the tongs: two reins over the anvil face, a rivet, the jaws biting the shoe's heel
    const QS = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -.35).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), .6)).multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.PI / 2));
    const jaw = V(RR, 0, -ARM + .012).applyQuaternion(QS).add(HERO), piv = V(ANVIL.x + .1, FACE + .03, ANVIL.z - .01);
    const tongsM = ironM, tp = [];
    for (const s of [-1, 1]) {
      const c = new THREE.CatmullRomCurve3([V(ANVIL.x - .28, FACE + .012, ANVIL.z + s * .03), V(ANVIL.x - .05, FACE + .014, ANVIL.z + s * .02), piv.clone().add(V(0, 0, s * .006)), jaw.clone().add(V(-.03, s * .006, 0)), jaw.clone().add(V(.004, s * .007, 0))]);
      tp.push(new THREE.TubeGeometry(c, 40, .0105, 8));
    }
    const tongs = new THREE.Mesh(mergeGeometries(tp), tongsM); put(tongs); inked(tongs, .0025);
    const rivet = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, .03, 10), tongsM); put(rivet, piv.x, piv.y, piv.z); rivet.rotation.x = Math.PI / 2;
    const ham = new THREE.Group(); ham.position.set(ANVIL.x - .14, FACE + .03, ANVIL.z + .01); ham.rotation.y = .9; scene.add(ham);
    const handle = new THREE.Mesh(lathe([[.013, 0], [.016, .1], [.014, .3], [.011, .36]], 10), toon('#8a6a4c')); handle.rotation.z = Math.PI / 2; handle.position.x = -.18; handle.castShadow = true; ham.add(handle); inked(handle, .002);
    const headF = p => smin(rbox(p, [0, 0, 0], [.022, .022, .055], .006), rcone(p, [0, 0, .03], [0, 0, .075], .02, .01), .01);
    const head = new THREE.Mesh(paintVerts(surfaceNets(headF, [-.03, -.03, -.07], [.03, .03, .09], .003), headF, () => [.38, .36, .42], { step: .005 }), toon(VKC, { vertexColors: true }, null, 'mhead', { gloss: .7 }));
    head.position.x = -.19; head.rotation.y = Math.PI / 2; head.castShadow = true; ham.add(head); inked(head, .002);
    env.prop('tongs and hammer', 1, 'fore');

    // the hero: the last shoe, glowing orange, tilted to the lens in the tongs' jaws
    const hero = new THREE.Group(); hero.position.copy(HERO); scene.add(hero);
    const hotGeo = shoeGeo.clone();
    paintVerts(hotGeo, shoeF, (p) => { const cool = ss(seg(-p.z, ARM * .5, ARM)); return [lerp(1, .78, cool), lerp(.5, .3, cool), lerp(.16, .12, cool)]; }, { inkAt: .3, step: .003, light: .1 });
    const shoe = new THREE.Mesh(hotGeo, toon(VKC, { vertexColors: true, emissive: '#ff5a10', emissiveIntensity: .7 }, null, 'mhot', { rim: .4 }));
    shoe.quaternion.copy(QS);
    shoe.castShadow = shoe.receiveShadow = true; hero.add(env.subject(shoe)); inked(shoe, .0012);
    env.heroGroup(hero); env.prop('glowing horseshoe in the tongs', 1, 'fore');
    var HOT = shoe.material;
  }

  // —— the quench tub (REF: Ø 60 cm): oak staves, two iron hoops, dark water
  {
    const TR = m(S.tub.cm) / 2, staveTex = planks({ base: [.5, .38, .28], n: 8, seed: 61 });
    const tub = new THREE.Mesh(lathe([[TR * .9, 0], [TR, .5], [TR * .93, .52], [TR * .88, .5], [TR * .8, .05]], 28), toon('#ffffff', { map: staveTex.map, normalMap: staveTex.normal, side: THREE.DoubleSide }, null, 'mtub'));
    put(tub, HERO.x - .85, 0, HERO.z + .95); inked(tub, .005);
    for (const y of [.1, .42]) { const hoop = new THREE.Mesh(new THREE.TorusGeometry(TR * (.92 + y * .14), .008, 6, 40), ironM); hoop.rotation.x = Math.PI / 2; put(hoop, HERO.x - .85, y, HERO.z + .95); }
    const water = new THREE.Mesh(new THREE.CircleGeometry(TR * .88, 28), toon('#3c4a5e', {}, null, 'mwater', { gloss: 1 })); water.rotation.x = -Math.PI / 2; put(water, HERO.x - .85, .44, HERO.z + .95);
    env.prop('quench tub', 1, 'fore'); env.collider('quench tub', P => Math.max(Math.hypot(P.x - HERO.x + .85, P.z - HERO.z - .95) - TR, P.y - .53));
  }

  // —— the hitching rail with the lord's war saddle and its red cloth
  {
    const hx = -3.15, z0 = -7.2, z1 = -9.6, parts = [];
    for (const z of [z0, z1]) parts.push(at(board(.14, 1.25, .14, { plank: 1, chip: 1, seed: z }), hx, .62, z));
    parts.push(at(board(.1, .1, 2.7, { plank: 2, chip: .6, seed: 81 }), hx, 1.08, (z0 + z1) / 2));
    const hr = new THREE.Mesh(mergeGeometries(parts), woodVM); hr.castShadow = hr.receiveShadow = true; scene.add(hr); inked(hr, .005);
    env.prop('hitching rail', 1, 'fore'); env.collider('hitching rail', P => rbox({ x: P.x - hx, y: P.y, z: P.z - (z0 + z1) / 2 }, [0, .65, 0], [.12, .65, 1.4]));
    const saddleF = p => {
      let d = ell(p, [0, .06, 0], [.2, .07, .3]);
      d = smin(d, rcone(p, [-.15, .08, -.26], [.15, .08, -.26], .04) , .05);
      d = smin(d, ell(p, [0, .2, -.27], [.17, .17, .04]), .06);                                // the high cantle
      d = smin(d, ell(p, [0, .17, .27], [.13, .14, .04]), .06);                                // the pommel
      d = smin(d, ell(p, [0, -.12, 0], [.24, .26, .25]), .03);
      d = smax(d, -ell(p, [0, -.16, 0], [.2, .24, .26]), .02);                                  // hollow over the rail
      return d + .004 * (noise(p.x * 30, p.y * 30, p.z * 30) - .5);
    };
    const sg = paintVerts(surfaceNets(saddleF, [-.3, -.42, -.36], [.3, .4, .36], .009), saddleF, (p, n) => {
      if (p.y < .02) { const band = Math.abs(((p.z * 9) % 1 + 1) % 1 - .5) < .1; return band ? [.92, .74, .24] : [.7, .14, .16]; }   // red wool with yellow bands
      return [.42, .26, .18].map(v => v * (.85 + .3 * noise(p.x * 20, p.y * 20, p.z * 20)));
    }, { inkAt: .45, step: .015 });
    const saddle = new THREE.Mesh(sg, toon(VKC, { vertexColors: true }, null, 'msaddle', { rim: .5, gloss: .3 })); put(saddle, hx, 1.2, -8.5); saddle.rotation.y = .1; inked(saddle, .004);
    env.prop('war saddle on the rail', 1, 'fore');
  }

  // —— the smith's horn lantern on the smithy post: its body where the engine's practical light is (spec.practicals)
  {
    const L = env.practicals[0].pos, g = new THREE.Group(); g.position.copy(L); scene.add(g);
    const cap = new THREE.Mesh(lathe([[.1, 0], [.085, .05], [.03, .14], [.012, .2]], 12), toon('#5a5660')); cap.position.y = .05; cap.castShadow = true; g.add(cap); inked(cap, .003);
    const base = new THREE.Mesh(lathe([[.001, -.02], [.09, -.02], [.09, 0], [.001, 0]], 12), toon('#5a5660')); base.position.y = -.13; g.add(base); inked(base, .003);
    for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .19, 5), toon('#4a4650')); b.position.set(Math.cos(k * Math.PI / 2 + .78) * .085, -.035, Math.sin(k * Math.PI / 2 + .78) * .085); g.add(b); }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.03, .005, 6, 16), toon('#4a4650')); ring.position.y = .27; g.add(ring);
    const hook = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, .14, 5), toon('#4a4650')); hook.position.y = .36; g.add(hook);
    env.prop("smith's lantern", 1, 'fore');
  }

  // —— the charcoal heap by the smithy's end, nearly spent
  {
    const r = rng(91), lumps = Array.from({ length: 40 }, () => { const a = r() * TAU, d = r() * .5; return [Math.cos(a) * d, .03 + (.5 - d) * .3 * r(), Math.sin(a) * d, .04 + r() * .05]; });
    const cf = p => { let d = ell(p, [0, -.05, 0], [.6, .18, .5]); for (const [x, y, z, s] of lumps) d = smin(d, sph(p, [x, y, z], s), .02); return d; };
    const cg = paintVerts(surfaceNets(cf, [-.7, -.06, -.6], [.7, .3, .6], .014), cf, (p) => [.2, .19, .22].map(v => v * (.8 + .5 * noise(p.x * 30, p.y * 30, p.z * 30))), { inkAt: .4, step: .02 });
    const heap = new THREE.Mesh(cg, toon(VKC, { vertexColors: true }, null, 'mchar', { gloss: .4 })); put(heap, SMITHY.x + SMITHY.w / 2 + .5, 0, SMITHY.z - SMITHY.l / 2 - .7); inked(heap, .004);
    const sackF = p => ell(p, [0, .25, 0], [.24, .3, .2]) + .015 * (noise(p.x * 16, p.y * 16, p.z * 16) - .5);
    const skg = paintVerts(surfaceNets(sackF, [-.3, -.02, -.26], [.3, .58, .26], .016), sackF, () => [.6, .52, .4], { inkAt: .45, step: .03 });
    const sack = new THREE.Mesh(skg, toon(VKC, { vertexColors: true }, null, 'msack')); put(sack, SMITHY.x + SMITHY.w / 2 - .2, 0, SMITHY.z - SMITHY.l / 2 - 1.2); sack.rotation.z = .35; inked(sack, .004);
    env.prop('charcoal heap', 1, 'fore'); env.collider('charcoal heap', P => Math.hypot(P.x - SMITHY.x - SMITHY.w / 2 - .3, P.y, P.z - SMITHY.z + SMITHY.l / 2 + .9) - 1.0);
  }

  // —— a handcart left at the verge, loaded with sacks (fore band: it passes close to the lens in the flight)
  {
    const g = new THREE.Group(); g.position.set(2.75, 0, 1.2); g.rotation.y = -.25; scene.add(g);
    const parts = [];
    for (let b = 0; b < 5; b++) parts.push(at(board(1.0, .04, .3, { plank: b % 4, chip: 1, seed: 100 + b }), 0, .62, -.6 + b * .3));
    for (const s of [-1, 1]) { parts.push(at(board(.05, .3, 1.5, { plank: 2, chip: 1, seed: 110 + s }), s * .5, .78, 0)); parts.push(at(board(.07, .07, 3.0, { plank: 1, seed: 120 + s }), s * .42, .4, .9, -.28, 0, 0)); }
    const bed = new THREE.Mesh(mergeGeometries(parts), woodVM); bed.castShadow = bed.receiveShadow = true; g.add(bed); inked(bed, .006);
    for (const s of [-1, 1]) {
      const w = new THREE.Group(); w.position.set(s * .64, .55, -.1); g.add(w);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(.51, .04, 8, 36), toon('#6a5444')); rim.rotation.y = Math.PI / 2; rim.castShadow = true; w.add(rim); inked(rim, .004);
      const hub = new THREE.Mesh(lathe([[.06, -.1], [.09, -.05], [.09, .05], [.06, .1]], 14), toon('#5a4636')); hub.rotation.z = Math.PI / 2; w.add(hub); inked(hub, .003);
      for (let k = 0; k < 8; k++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(.016, .02, .48, 6), toon('#7a6050')); sp.position.set(0, Math.cos(k / 8 * TAU) * .25, Math.sin(k / 8 * TAU) * .25); sp.rotation.x = k / 8 * TAU; w.add(sp); }
    }
    const sackF = p => ell(p, [0, .2, 0], [.26, .2, .2]) + .015 * (noise(p.x * 16, p.y * 16, p.z * 16) - .5);
    const skg = paintVerts(surfaceNets(sackF, [-.32, -.02, -.26], [.32, .42, .26], .016), sackF, () => [.58, .5, .4], { inkAt: .45, step: .03 });
    for (const [x, z, r] of [[-.2, -.3, .3], [.2, .15, -.2], [-.1, .5, .9]]) { const sk = new THREE.Mesh(skg, toon(VKC, { vertexColors: true }, null, 'msack')); put(sk, x, .64, z, g); sk.rotation.y = r; inked(sk, .004); }
    env.prop('handcart', 1, 'fore'); env.collider('handcart', P => rbox({ x: P.x - 2.75, y: P.y, z: P.z - 1.2 }, [0, .6, 0], [.85, .65, 1.9]));
  }


  // —— the ale-stake over the street (an alehouse's sign: a pole with a bush), ale barrels at its door, a woodpile across the way
  {
    const fx = FRONT, z = -3.6, g = new THREE.Group(); scene.add(g);
    const pole = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(fx + .1, 2.3, z), V(fx - 1.2, 2.55, z), V(fx - 2.4, 2.72, z)]), 20, .05, 8), toon('#6a5444')); put(pole, 0, 0, 0, g); inked(pole, .006);
    const r = rng(101), tw = Array.from({ length: 34 }, () => [(r() - .5) * .5, -(r() * .5), (r() - .5) * .5, .07 + r() * .08]);
    const bushF = p => { let d = 1e9; for (const [x, y, zz, s] of tw) d = smin(d, sph(p, [x, y, zz], s), .06); return d + .05 * (noise(p.x * 14, p.y * 14, p.z * 14) - .5); };
    const bg = paintVerts(netsBudget(bushF, [-.45, -.75, -.45], [.45, .2, .45], 20000, .02), bushF, (p, n) => [.34, .46, .24].map((v, i) => lerp(v, [.55, .6, .3][i], .5 * Math.max(0, n.y))), { inkAt: .45, step: .03 });
    const bush = new THREE.Mesh(bg, toon(VKC, { vertexColors: true }, null, 'mbush', { rim: .6, back: .4 })); put(bush, fx - 2.4, 2.6, z, g); inked(bush, .005);
    env.prop('ale-stake', 1, 'fore'); env.collider('ale-stake', P => Math.min(rcone(P, [fx + .1, 2.3, z], [fx - 2.4, 2.72, z], .1), sph(P, [fx - 2.4, 2.35, z], .55)));
    const staves = planks({ base: [.52, .38, .26], n: 8, seed: 103 });
    const brl = lathe([[.001, 0], [.24, 0], [.29, .2], [.31, .38], [.29, .56], [.24, .76], [.001, .76]], 24);
    const bm = toon('#ffffff', { map: staves.map, normalMap: staves.normal }, null, 'mbarrel');
    for (const [x, y, zz, rx, rz] of [[fx - .45, 0, -1.3, 0, 0], [fx - .4, 0, -.6, 0, 0], [fx - .5, .3, -2.1, Math.PI / 2, 0]]) { const b = new THREE.Mesh(brl, bm); b.rotation.set(rx, 0, rz); put(b, x, y, zz, g); inked(b, .004);
      for (const k of [.12, .64]) { const h = new THREE.Mesh(new THREE.TorusGeometry(.27 + (k > .3 && k < .5 ? .04 : 0), .008, 5, 28), ironM); h.rotation.x = Math.PI / 2; h.position.y = k; b.add(h); } }
    env.prop('ale barrel', 3, 'fore'); env.collider('ale barrels', P => rbox(P, [fx - .45, .4, -1.3], [.4, .45, 1.2]));
    const logG = lathe([[.001, 0], [.085, 0], [.09, .02], [.09, .68], [.085, .7], [.001, .7]], 10); logG.rotateX(Math.PI / 2);
    const logs = new THREE.InstancedMesh(logG, toon('#8a6c52', {}, null, 'mlog'), 60), d = new THREE.Object3D(); let n = 0;
    for (let row = 0; row < 5; row++) for (let k = 0; k < 12 - row; k++) { d.position.set(-fx + .45 + (r() - .5) * .05, .09 + row * .165, 3 + (k + row * .5) * .185); d.rotation.set(0, Math.PI / 2 + (r() - .5) * .15, 0); d.updateMatrix(); logs.setMatrixAt(n++, d.matrix); }
    logs.count = n; logs.castShadow = logs.receiveShadow = true; scene.add(logs); inked(logs, .004);
    env.prop('woodpile', n, 'fore'); env.collider('woodpile', P => rbox(P, [-fx + .45, .5, 4.1], [.4, .5, 1.2]));
  }


  // —— the street's own litter: stones trodden into the ruts and wisps of straw blown from the thatch
  {
    const r = rng(121), stoneF = p => ell(p, [0, 0, 0], [.07, .04, .055]) + .012 * (noise(p.x * 30, p.y * 30, p.z * 30) - .5);
    const sg = paintVerts(surfaceNets(stoneF, [-.09, -.06, -.08], [.09, .06, .08], .008), stoneF, (p, n) => [.6, .57, .54].map(v => v * (.8 + .3 * n.y)), { inkAt: .4, step: .01 });
    const st = new THREE.InstancedMesh(sg, toon(VKC, { vertexColors: true }, null, 'mpebble'), 500), d = new THREE.Object3D();
    for (let i = 0; i < 500; i++) { d.position.set((r() - .5) * STREET * .95, .01, 14 - r() * 60); d.rotation.set(0, r() * TAU, 0); d.scale.setScalar(.6 + r() * 1.4); d.updateMatrix(); st.setMatrixAt(i, d.matrix); }
    st.receiveShadow = st.castShadow = true; scene.add(st); inked(st, .003); env.prop('street stone', 500, 'fore');
    const wisp = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.12, .005, 0), V(0, .015, .02), V(.12, .005, -.01)]), 6, .004, 3);
    const ws = new THREE.InstancedMesh(wisp, toon('#c9a868', {}, null, 'mwisp'), 900);
    for (let i = 0; i < 900; i++) { d.position.set((r() - .5) * (STREET + 1.2), 0, 14 - r() * 60); d.rotation.set(0, r() * TAU, 0); d.scale.setScalar(.6 + r()); d.updateMatrix(); ws.setMatrixAt(i, d.matrix); }
    ws.receiveShadow = true; scene.add(ws); env.prop('straw wisp', 900, 'fore');
  }

  // low mist banks down the street (the engine draws them in the fog's colour)
  { const r = rng(71); for (let k = 0; k < 26; k++) env.mist({ x: (r() - .5) * 40, y: .4 + r() * .5, z: -45 - r() * 70, sx: 8 + r() * 6, sy: 1.4 + r() * .6, a: .1 + r() * .14 }); }

  return {
    update(t, L) {
      if (SAILS) SAILS.rotation.z = -t * lerp(.5, .9, L.sun);
      HOT.emissiveIntensity = .7 - .06 * ss(seg(t, 6, 10));
    },
  };
}
