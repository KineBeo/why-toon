// places/orchard/place.js — CONTENT for one place: a Florida orange grove the morning after a frost-protection night (REF.md).
// Trees, fruit, ice, dressing. Everything is built with the craft kit (env.kit) and the engine's look (env.look); light,
// camera, sky, fog, post and the checks belong to the engine. Sizes come from spec.json (cm, each a REF.md row).
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp, seg, ss, hash, TAU } from '/core/lib.js';

export async function build(env) {
  const { THREE, kit: K, rng, spec, scene } = env, { toon, triplanar, inked } = env.look, S = spec.sizes, m = env.m;
  const { v3, sph, ell, rcone, smin, smax, noise, netsBudget, surfaceNets, paintVerts, canvas, texOf, normalFrom, planks, brushwork, boxUV, lathe, css } = K;
  const HERO = env.hero, camAt = env.camAt, LU = env.sun.uniforms, SUN_DIR = env.sun.dir;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const R = rng(20261208);
  const put = (o, x = 0, y = 0, z = 0, parent = scene) => { o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const lin = rgb => new THREE.Color().setRGB(...rgb, THREE.SRGBColorSpace);

  // —— the grove's layout (REF.md): rows 6.5 m apart, trees 3.6 m apart
  const ROW = m(S.rowSpacing.cm), STEP = m(S.treeSpacing.cm);
  const ROW_X = Array.from({ length: 9 }, (_, i) => (i - 4.5) * ROW);              // -29.25 … 22.75
  const TREE_Z = Array.from({ length: 26 }, (_, k) => 9 - k * STEP);              // 9 … -81
  const HERO_TREE = { x: -ROW / 2, z: -12.6 };
  const HERO_OUT = .12;   // the hero's shoot holds it this far out of the crown (v1 carved a tunnel instead: it showed as an alcove)

  // —— ground: frosted grass middles, wet beds under the rows, tyre ruts
  const grassTex = texOf(canvas(512, 512, (c, w, h) => {
    const r = rng(5); c.fillStyle = '#7f9a86'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const x = r() * w, y = r() * h, f = r(); c.strokeStyle = f > .55 ? `rgba(235,244,255,${.5 + r() * .4})` : f > .25 ? 'rgba(70,104,80,.55)' : 'rgba(150,170,120,.5)'; c.lineWidth = .8 + r() * 1.8; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + (r() - .5) * 6, y - 5, x + (r() - .5) * 8, y - 8 - r() * 10); c.stroke(); }
    brushwork(c, w, h, r, { blobs: 40, strokes: 80, a: .08 });
  }), { repeat: [1, 1] });
  const soilTex = texOf(canvas(512, 512, (c, w, h) => {
    const r = rng(6); c.fillStyle = '#5a4a46'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { c.fillStyle = r() > .5 ? 'rgba(40,30,34,.5)' : 'rgba(120,100,90,.35)'; c.beginPath(); c.ellipse(r() * w, r() * h, 4 + r() * 18, 3 + r() * 8, r() * 3, 0, 7); c.fill(); }
    for (let i = 0; i < 90; i++) { c.fillStyle = 'rgba(205,225,245,.55)'; c.beginPath(); c.ellipse(r() * w, r() * h, 3 + r() * 14, 2 + r() * 5, r() * 3, 0, 7); c.fill(); }
    for (let i = 0; i < 400; i++) { c.fillStyle = 'rgba(150,110,70,.5)'; c.fillRect(r() * w, r() * h, 2 + r() * 4, 1 + r() * 2); }
    brushwork(c, w, h, r, { blobs: 30, strokes: 40, a: .07 });
  }));
  const blotTex = texOf(canvas(256, 256, (c, w, h) => { const r = rng(7); c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); for (let i = 0; i < 160; i++) { const g = r(); c.fillStyle = `rgba(${g > .5 ? 255 : 0},${g > .5 ? 255 : 0},${g > .5 ? 255 : 0},.12)`; c.beginPath(); c.arc(r() * w, r() * h, 8 + r() * 40, 0, 7); c.fill(); } }), { srgb: false });
  const groundU = { grassT: { value: grassTex }, soilT: { value: soilTex }, blotT: { value: blotTex }, frost: { value: 1 }, wetCol: { value: new THREE.Color('#4a4458') } };
  const groundM = toon('#ffffff', {}, s => {
    Object.assign(s.uniforms, groundU);
    s.vertexShader = 'varying vec3 vWP;\n' + s.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = 'varying vec3 vWP; uniform sampler2D grassT, soilT, blotT; uniform float frost; uniform vec3 wetCol;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      vec2 w = vWP.xz; float bl = texture2D(blotT, w * .045).r + (texture2D(blotT, w * .21).r - .5) * .5;
      float d = abs(mod(w.x, ${ROW.toFixed(2)}) - ${(ROW / 2).toFixed(3)});
      float bed = 1. - smoothstep(1.25 + bl * .6, 1.9 + bl * .6, d) ; bed *= step(w.y, 10.8);
      float rut = smoothstep(.22, .08, abs(d - 2.45)) * step(w.y, 10.8);
      vec3 g = texture2D(grassT, w * .55).rgb, so = texture2D(soilT, w * .38).rgb;
      g = mix(g, g * vec3(.8, .86, .95) + vec3(.12, .14, .17) * frost, smoothstep(.45, .6, bl) * frost);
      vec3 col = mix(g, so, bed);
      float wet = bed * smoothstep(.42, .58, bl + .2 * (1. - d / 2.));
      col = mix(col, wetCol + so * .25, wet * .7);
      col = mix(col, so * vec3(.9, .88, .92), rut * .45);
      diffuseColor.rgb *= col;`);
  }, 'ground');
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 240), groundM); ground.rotation.x = -Math.PI / 2; ground.position.z = -60; ground.receiveShadow = true; scene.add(ground);

  // —— the orange tree: the kit's sculpt (kit/trees/orange-tree.js), three seeds of it
  const FROST = K.ORANGE_TREE.palette.frost;
  const VKC = new THREE.Color().setRGB(K.VK, K.VK, K.VK, THREE.SRGBColorSpace);
  const treeMat = K.leafMaterial(K, { rng, toon, triplanar });
  const TREES = [11, 23, 37].map(seed => { const tree = K.makeOrangeTree(K, { seed, rng }); return { T: tree.field, geo: K.treeMesh(K, tree) }; });
  const treeList = [];
  for (const x of ROW_X) for (const z of TREE_Z) {
    if (Math.abs(x) > 23 && z < -60) continue;
    const tx = x + (R() - .5) * .25, tz = z + (R() - .5) * .3;
    const hero = x === HERO_TREE.x && Math.abs(z - HERO_TREE.z) < .01;
    treeList.push({ x: tx, z: tz, v: hero ? 0 : Math.floor(R() * 3), rot: hero ? 0 : R() * TAU, s: .92 + R() * .16, hero });
  }
  // the hero tree: turn its crown (24 tries) to the angle that leaves the push-in the most room, then hang the orange on an
  // outer shoot HERO_OUT clear of the uncarved crown; only leaf cards in the lens path are left out
  {
    const ht = treeList.find(t => t.hero), T = TREES[0].T, ly = HERO.y, lz = HERO.z - HERO_TREE.z, p = v3(), Y = V(0, 1, 0);
    const fit = rot => { let rS = 2.3; while (rS > 0 && T.canopy(p.set(rS, ly, lz).applyAxisAngle(Y, -rot)) > 0) rS -= .005;
      const cx = HERO.x - rS - HERO_OUT; let clr = 1e9;
      for (let f = 230; f <= 300; f += 2) { const P = camAt(f / 30).pos; clr = Math.min(clr, T.canopy(p.set(P.x - cx, P.y, P.z - HERO_TREE.z).applyAxisAngle(Y, -rot))); }
      return { rot, rS, clr }; };
    const best = Array.from({ length: 24 }, (_, k) => fit(k / 24 * TAU)).sort((a, b) => b.clr - a.clr)[0];
    ht.rot = best.rot; ht.x = HERO.x - best.rS - HERO_OUT; ht.z = HERO_TREE.z; ht.s = 1; ht.v = 0;
    const toL = w => V(w.x - ht.x, w.y, w.z - ht.z).applyAxisAngle(Y, -ht.rot);
    const PATH = Array.from({ length: 11 }, (_, k) => toL(camAt(7.9 + k * .21).pos)), segs = PATH.slice(1).map((q, k) => [PATH[k], q]);
    TREES[0].lensPath = p => { let d = 1e9; for (const [u, w] of segs) d = Math.min(d, rcone(p, [u.x, u.y, u.z], [w.x, w.y, w.z], .25, .25)); return d; };
  }
  const treeMats = treeList.map(t => new THREE.Matrix4().compose(V(t.x, 0, t.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), t.rot), V(t.s, t.s, t.s)));
  TREES.forEach((TV, vi) => {
    const idx = treeList.map((t, i) => [t, i]).filter(([t]) => t.v === vi);
    const im = new THREE.InstancedMesh(TV.geo, treeMat, idx.length);
    idx.forEach(([, i], k) => im.setMatrixAt(k, treeMats[i]));
    im.castShadow = im.receiveShadow = true; scene.add(im); inked(im, .013);
  });
  // the back band: rows beyond 40 m down the grove or beyond the next two rows
  const far = t => t.z < -40 || Math.abs(t.x) > 13;
  env.prop('orange tree', treeList.filter(t => !far(t)).length, 'mid'); env.prop('orange tree', treeList.filter(far).length, 'back');
  // every crown is a collider: the lens and the hero's sun ray are measured against it
  const q = v3(), Yax = V(0, 1, 0);
  treeList.forEach((t, i) => env.collider(`crown ${i}${t.hero ? ' (hero)' : ''}`, P => {
    const hd = Math.hypot(P.x - t.x, P.z - t.z); if (hd > 3.2) return hd - 2.2;   // beyond 3.2 m a lower bound (crowns reach ≤ 2.05 m from the trunk)
    q.set(P.x - t.x, P.y, P.z - t.z).applyAxisAngle(Yax, -t.rot).multiplyScalar(1 / t.s); return TREES[t.v].T.canopy(q) * t.s; }));

  // —— leaf cards: a painted sprig with plum edges, two sides, scattered on every canopy (break the sculpt's silhouette)
  const sprigTex = texOf(canvas(256, 256, (c, w, h) => {
    const r = rng(13); c.clearRect(0, 0, w, h);
    c.strokeStyle = '#5b4436'; c.lineWidth = 3; c.beginPath(); c.moveTo(128, 250); c.quadraticCurveTo(120, 140, 132, 20); c.stroke();
    for (let i = 0; i < 9; i++) { const y = 225 - i * 23, side = i % 2 ? 1 : -1, a = side * (.7 + r() * .3), L = 52 + r() * 22, t = r();
      c.save(); c.translate(126 + (i * 1.5) % 6, y); c.rotate(-Math.PI / 2 + a);
      c.fillStyle = css(t > .6 ? [.5, .66, .4] : t > .3 ? [.32, .5, .32] : [.22, .38, .28]); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * .5, -L * .26, L, 0); c.quadraticCurveTo(L * .5, L * .26, 0, 0); c.fill();
      c.strokeStyle = '#3a2622'; c.lineWidth = 2.4; c.stroke(); c.strokeStyle = 'rgba(225,240,200,.6)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(4, 0); c.lineTo(L * .85, 0); c.stroke();
      c.fillStyle = 'rgba(235,245,255,.75)'; c.beginPath(); c.moveTo(L * .2, -L * .12); c.quadraticCurveTo(L * .55, -L * .25, L * .9, -L * .03); c.lineTo(L * .5, -L * .1); c.fill();
      c.restore(); }
  }));
  const sprigGeo = new THREE.PlaneGeometry(.42, .42); sprigGeo.translate(0, .19, 0);
  const sprigMat = toon('#ffffff', { map: sprigTex, alphaTest: .45, side: THREE.DoubleSide }, null, 'sprig', { rim: .5, back: 1.0 });
  const surf = TREES.map(TV => {
    const P = TV.geo.attributes.position, N = TV.geo.attributes.normal, out = [];
    for (let i = 0; i < P.count; i++) { const p = V(P.getX(i), P.getY(i), P.getZ(i)); if (TV.T.canopy(p) > TV.T.wood(p)) continue; out.push([p, V(N.getX(i), N.getY(i), N.getZ(i))]); }
    return out;
  });
  const camLane = (x, z) => Math.abs(x) < 6 && z > -20;
  {
    const mats = [], cols = [], d = new THREE.Object3D(), r = rng(17), qq = new THREE.Quaternion(), up = V(0, 1, 0);
    treeList.forEach((t, ti) => {
      const SS = surf[t.v], n = camLane(t.x, t.z) ? 420 : 110;
      for (let k = 0; k < n; k++) {
        const [p, nn] = SS[Math.floor(r() * SS.length)];
        d.position.copy(p).addScaledVector(nn, -.04); qq.setFromUnitVectors(up, nn.clone().lerp(up, .3).normalize()); d.quaternion.copy(qq); d.rotateY(r() * TAU); d.rotateX((r() - .5) * .8);
        d.scale.setScalar(.75 + r() * .6); d.updateMatrix(); const M = new THREE.Matrix4().multiplyMatrices(treeMats[ti], d.matrix);
        if (t.hero && (V(0, 0, 0).setFromMatrixPosition(M).distanceTo(HERO) < .2 || TREES[0].lensPath(p) < .15)) continue; mats.push(M);
        cols.push(new THREE.Color().setScalar(.8 + r() * .35));
      }
    });
    const im = new THREE.InstancedMesh(sprigGeo, sprigMat, mats.length);
    mats.forEach((mm, i) => { im.setMatrixAt(i, mm); im.setColorAt(i, cols[i]); });
    im.castShadow = true; im.receiveShadow = true; im.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: sprigTex, alphaTest: .45 });
    scene.add(im); env.prop('leaf sprig cards', mats.length, 'mid');
  }

  // —— oranges: peel with pores and a navel (a painted map and its relief). The subject: its colour is never tinted.
  function peel(N, seed, pr = 1, bump = 2.2) {
    const r = rng(seed), w = N, h = N / 2;
    const col = canvas(w, h, c => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f2a23a'); g.addColorStop(.5, '#f08a1c'); g.addColorStop(1, '#e2761a'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (let i = 0; i < w * h / 30; i++) { const x = r() * w, y = r() * h; c.fillStyle = r() > .5 ? 'rgba(180,80,10,.35)' : 'rgba(255,190,90,.3)'; c.fillRect(x, y, 1.3 * pr, 1.3 * pr); }
      brushwork(c, w, h, r, { blobs: 20, strokes: 30, a: .05 });
      c.fillStyle = 'rgba(120,70,20,.55)'; c.fillRect(0, h - h * .035, w, h * .035);
      c.fillStyle = 'rgba(90,110,40,.8)'; c.fillRect(0, 0, w, h * .018);
    });
    const rel = canvas(w, h, c => { const r2 = rng(seed); c.fillStyle = '#909090'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < w * h / 22 / (pr * pr); i++) { c.fillStyle = 'rgba(40,40,40,.45)'; c.beginPath(); c.arc(r2() * w, r2() * h, (.9 + r2() * .9) * pr, 0, 7); c.fill(); }
      for (let k = 0; k < 6; k++) { c.fillStyle = `rgba(30,30,30,${.15 + k * .05})`; c.fillRect(0, h - h * .06 + k * h * .008, w, h * .01); } });
    const map = texOf(col); map.flipY = true; return { map, normal: normalFrom(rel, bump) };
  }
  const PEEL = peel(512, 3), PEEL_HI = peel(2048, 5, 2.4, 3.4);
  const orangeMat = toon('#ffffff', { map: PEEL.map, normalMap: PEEL.normal, emissive: lin([.5, .2, .02]), emissiveIntensity: .12 }, null, 'peel', { rim: .5, gloss: .5 });
  const ORANGE_R = m(S.orange.cm) / 2;
  const orangeGeo = new THREE.SphereGeometry(ORANGE_R, 18, 12); orangeGeo.scale(1, .96, 1);
  const FRUIT = [];
  {
    const mats = [], d = new THREE.Object3D(), r = rng(19), tmp = V(0, 0, 0);
    treeList.forEach((t, ti) => {
      const SS = surf[t.v], n = camLane(t.x, t.z) ? 60 : 26;
      for (let k = 0; k < n; k++) {
        const [p, nn] = SS[Math.floor(r() * SS.length)]; if (nn.y > .55 || p.y > 3.0) { k -= .5; continue; }
        d.position.copy(p).addScaledVector(nn, .018); d.rotation.set(r() * .4, r() * TAU, r() * .4); d.scale.setScalar(.92 + r() * .16); d.updateMatrix();
        const mm = new THREE.Matrix4().multiplyMatrices(treeMats[ti], d.matrix); tmp.setFromMatrixPosition(mm);
        if (tmp.distanceTo(HERO) < .22) continue;
        mats.push(mm); FRUIT.push(tmp.clone());
      }
    });
    const im = new THREE.InstancedMesh(orangeGeo, orangeMat, mats.length); mats.forEach((mm, i) => im.setMatrixAt(i, mm));
    im.castShadow = im.receiveShadow = true; scene.add(env.subject(im)); inked(im, .0035); env.prop('orange on the tree', mats.length, 'mid');
  }

  // —— ice: a fresnel glass with a stepped (toon) sun glint and the lamp's glint
  const LAMP = env.practicals[0].pos;
  const iceMat = new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: SUN_DIR.clone() }, sunCol: { value: new THREE.Color('#ffd7a0') }, sunAmt: { value: 0 }, tint: { value: new THREE.Color('#bfe2ff') }, lampPos: { value: LAMP.clone() }, lampAmt: { value: 1 },
      fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 2 } }, transparent: true, depthWrite: false, fog: true,
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position,1.);
        #ifdef USE_INSTANCING
          w = modelMatrix * instanceMatrix * vec4(position,1.); vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        #else
          vN = normalize(mat3(modelMatrix) * normal);
        #endif
        vW = w.xyz; vec4 mvPosition = viewMatrix * w; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW; uniform vec3 sunDir, sunCol, tint, lampPos; uniform float sunAmt, lampAmt;
      #include <fog_pars_fragment>
      void main(){ vec3 n = normalize(vN), v = normalize(vV); float f = pow(1. - abs(dot(n, v)), 2.);
        float sp = pow(max(dot(reflect(-sunDir, n), v), 0.), 40.); float sp2 = pow(max(dot(-sunDir, v), 0.), 6.) * f;
        vec3 l = normalize(lampPos - vW); float lp = step(.6, pow(max(dot(reflect(-l, n), v), 0.), 30.)) * lampAmt;
        float g = step(.35, sp) * sunAmt + step(.45, sp2) * sunAmt;
        vec3 c = mix(tint, vec3(1.), f * .6) + sunCol * g * 1.6 + vec3(1., .85, .6) * lp;
        float a = clamp(.05 + f * .5 + g + lp, 0., 1.);
        gl_FragColor = vec4(c, a);
        #include <fog_fragment>
      }`
  });
  const iceMesh = (geo, inst = 0) => { const o = inst ? new THREE.InstancedMesh(geo, iceMat, inst) : new THREE.Mesh(geo, iceMat); o.renderOrder = 3; o.castShadow = false; return o; };
  // ice shells on the low fruit near the sprinklers (REF: the under-tree water glazes fruit near the emitter)
  {
    const shellF = p => { let d = sph(p, [0, 0, 0], .046) + .004 * (noise(p.x * 60, p.y * 60, p.z * 60) - .5);
      for (const [x, z, L] of [[-.012, .01, .05], [.014, -.006, .035], [.002, -.016, .025]]) d = smin(d, rcone(p, [x, -.035, z], [x * 1.2, -.04 - L, z * 1.2], .007, .0012), .012);
      return d; };
    const geo = surfaceNets(shellF, [-.06, -.11, -.06], [.06, .06, .06], .005);
    const low = FRUIT.filter(p => p.y < 1.15 && Math.abs(p.x) < 13 && p.z > -40);
    const im = iceMesh(geo, low.length), d = new THREE.Object3D();
    low.forEach((p, i) => { d.position.copy(p); d.rotation.set(0, hash(i) * TAU, 0); d.scale.setScalar(1); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
    im.frustumCulled = false; scene.add(im); env.prop('ice-cased low orange', low.length, 'fore');
  }
  // icicles hanging from the skirts of the trees near the flight
  {
    const icG = new THREE.ConeGeometry(.007, 1, 6); icG.rotateX(Math.PI); icG.translate(0, -.5, 0);
    const near = treeList.filter(t => Math.abs(t.x) < 4 && t.z > -20), per = 70, im = iceMesh(icG, near.length * per), d = new THREE.Object3D(), r = rng(23); let i = 0;
    near.forEach(t => { const SS = surf[t.v].filter(([p, n]) => n.y < -.35 && p.y < 1.1); for (let k = 0; k < per; k++) { const [p] = SS[Math.floor(r() * SS.length)];
      const wp = p.clone().multiplyScalar(t.s).applyAxisAngle(V(0, 1, 0), t.rot).add(V(t.x, 0, t.z)); d.position.copy(wp); const L = .03 + r() * r() * .14; d.scale.set(1 + L * 6, L, 1 + L * 6); d.updateMatrix(); im.setMatrixAt(i++, d.matrix); } });
    im.frustumCulled = false; scene.add(im); env.prop('icicle', i, 'fore');
  }

  // —— the hero: a navel orange cased in clear ice, icicles, stem, leaves
  const hero = new THREE.Group(); hero.position.copy(HERO); scene.add(hero);
  let GLINT;
  {
    const o = new THREE.Mesh(new THREE.SphereGeometry(ORANGE_R, 64, 48), toon('#ffffff', { map: PEEL_HI.map, normalMap: PEEL_HI.normal, emissive: lin([.5, .2, .02]), emissiveIntensity: .12 }, null, 'peelHi', { rim: .7, gloss: 1.1 }));
    o.geometry.scale(1, .95, 1); o.rotation.set(.2, .6, -.15); o.castShadow = o.receiveShadow = true; hero.add(env.subject(o)); inked(o, .0016);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.0028, .0035, .09, 8), toon('#5c6a3a')); stem.position.set(.006, .078, -.012); stem.rotation.set(-.25, 0, -.12); hero.add(stem); inked(stem, .001);
    const twig = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(.012, .12, -.03), V(-.04, .2, -.06), V(-.16, .27, -.08), V(-.36, .33, -.1)]), 24, .005, 7), toon('#5b4436')); twig.castShadow = true; hero.add(twig); inked(twig, .0015);
    const cal = new THREE.Mesh(new THREE.CylinderGeometry(.009, .012, .006, 10), toon('#6b7d3c')); cal.position.set(.001, .036, -.002); hero.add(cal); inked(cal, .001);
    const bladeF = p => { const qq = { x: p.x, y: p.y - .008 * Math.sin(p.x * 30), z: p.z }; let d = ell(qq, [0, 0, 0], [.055, .0035, .022]); d = smax(d, -ell(qq, [0, .004, 0], [.05, .0016, .0012]), .001); return d; };
    const bg = paintVerts(surfaceNets(bladeF, [-.06, -.012, -.026], [.06, .012, .026], .0022), bladeF, (p, n) => { const fr = ss(seg(n.y, .4, .9)) * ss(seg(noise(p.x * 80, 0, p.z * 80), .4, .7)); return [.2, .42, .24].map((v, i) => lerp(v, FROST[i], fr * .8)); }, { inkAt: .4, step: .002 });
    const leafM = toon(VKC, { vertexColors: true, side: THREE.DoubleSide }, null, 'heroLeaf', { rim: .9, back: .8 });
    for (const [x, y, z, ry, rz] of [[.05, .1, -.03, .4, .35], [-.035, .11, -.04, 2.6, -.3]]) { const l = new THREE.Mesh(bg, leafM); l.position.set(x, y, z); l.rotation.set(.2, ry, rz); l.castShadow = true; hero.add(l); inked(l, .0012); }
    // the ice case: a lumpy shell over fruit, calyx and stem, with icicles dripping from its low side
    const caseF = p => {
      let d = ell(p, [0, -.002, 0], [.049, .047, .049]) + .003 * (noise(p.x * 90, p.y * 90, p.z * 90) - .5);
      d = smin(d, rcone(p, [0, .03, -.004], [.007, .085, -.018], .0075, .0045), .01);
      for (const [x, z, L] of [[-.018, .012, .07], [.01, .02, .045], [.022, -.006, .055], [-.004, -.02, .032], [-.026, -.01, .024]]) d = smin(d, rcone(p, [x, -.035, z], [x * 1.3, -.042 - L, z * 1.3], .008, .0012), .01);
      return d;
    };
    const cg = surfaceNets(caseF, [-.07, -.13, -.07], [.07, .11, .07], .0018);
    // real glass (transmission, ior of ice 1.31), a dawn-sky reflection, frost glitter, and a stepped rim.
    // Harvest fix: v2's shell read faint (a thin ice ghost); the rim steps are stronger and the body a touch frosted, so the case reads.
    const glass = new THREE.MeshPhysicalMaterial({ color: '#f2faff', transmission: 1, thickness: .018, ior: 1.31, roughness: .06, metalness: 0,
      attenuationColor: new THREE.Color('#bfe4ff'), attenuationDistance: .25, specularIntensity: 1, envMap: env.sun.env(), envMapIntensity: .9 });
    glass.onBeforeCompile = s => { Object.assign(s.uniforms, LU);
      s.vertexShader = 'varying vec3 vOP2;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vOP2 = position;');
      s.fragmentShader = 'varying vec3 vOP2; uniform vec3 sunV, sunC; uniform float sunAmt;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
        { vec3 cell = floor(vOP2 * 900.); float hsh = fract(sin(dot(cell, vec3(12.99, 78.23, 37.71))) * 43758.55);
          vec3 V2 = normalize(vViewPosition), fn = normalize(vec3(fract(hsh * 7.1), fract(hsh * 13.7), fract(hsh * 3.3)) - .5);
          float tw = pow(max(dot(reflect(-sunV, normalize(normal + fn * .9)), V2), 0.), 40.);
          outgoingLight += sunC * sunAmt * step(.97, hsh) * step(.4, tw) * 3.;
          float fr = pow(1. - abs(dot(normalize(normal), V2)), 3.);
          outgoingLight += mix(vec3(.75, .88, 1.), sunC, .5) * (step(.1, fr) * .3 + step(.3, fr) * .4 + step(.6, fr) * .4); }
        #include <opaque_fragment>`); };
    glass.customProgramCacheKey = () => 'heroGlass';
    const ice = new THREE.Mesh(cg, glass); ice.renderOrder = 3; hero.add(ice);
    // the glint: a four-point star where the sun catches the ice
    GLINT = new THREE.Sprite(new THREE.SpriteMaterial({ map: texOf(canvas(128, 128, (c, w, h) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 20); g.addColorStop(0, 'rgba(255,250,235,1)'); g.addColorStop(1, 'rgba(255,220,160,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,245,225,.95)'; for (const a of [0, Math.PI / 2]) { c.save(); c.translate(64, 64); c.rotate(a + .3); c.beginPath(); c.moveTo(-62, 0); c.quadraticCurveTo(0, -3, 62, 0); c.quadraticCurveTo(0, 3, -62, 0); c.fill(); c.restore(); }
    })), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, fog: false }));
    GLINT.position.set(-.032, .026, -.03); GLINT.renderOrder = 6; hero.add(GLINT);
  }
  const DRIPS = Array.from({ length: 5 }, (_, k) => { const o = new THREE.Mesh(new THREE.SphereGeometry(.0028, 8, 6), new THREE.MeshBasicMaterial({ color: '#e8f6ff', transparent: true, opacity: .9 })); o.visible = false; hero.add(o); return { m: o, x: [-.0234, .013, .0286, -.0052, -.0338][k], z: [.0156, .026, -.0078, -.026, -.013][k], y: [-.112, -.087, -.097, -.074, -.066][k], t0: 7.7 + k * .47 + hash(k) * .2 }; });
  env.heroGroup(hero); env.prop('hero orange in ice (glass)', 1, 'fore');

  // —— kitbash: boards with the kit's planks texture and wear
  const WOOD = planks({ base: [.55, .46, .38], n: 4, seed: 3 });
  const CRATE = planks({ base: [.66, .5, .34], n: 4, seed: 9 });
  const woodM = toon('#d8d0d8', { map: WOOD.map, normalMap: WOOD.normal }, null, 'wood');
  function board(w, h, d, { plank = 0, chip = 0, seed = 1 } = {}) {
    const g = boxUV(w, h, d, 1), uv = g.attributes.uv, P = g.attributes.position, N = g.attributes.normal, col = new Float32Array(P.count * 3), r = rng(seed);
    const long = Math.max(w, h, d), along = w === long ? 'x' : h === long ? 'y' : 'z';
    for (let i = 0; i < uv.count; i++) {
      const a = along === 'x' ? P.getX(i) : along === 'y' ? P.getY(i) : P.getZ(i);
      uv.setXY(i, (plank + .1 + .8 * (uv.getX(i) % 1 + 1) % 1) / 4, a / long * .9 + .5 + r() * .02);
      const top = N.getY(i) > .5 ? 1 : 0, edge = Math.abs(a) / (long / 2);
      const k = 1 - chip * ss(seg(edge, .85, 1)) * .35; col.set([lerp(k, .93, top * .7), lerp(k, .97, top * .7), lerp(k, 1.04, top * .7)], i * 3);
    }
    for (let i = 0; i < uv.count; i++) { const n = [N.getX(i), N.getY(i), N.getZ(i)].map(Math.abs); const short = along === 'y' ? (n[2] > .5 ? P.getX(i) / w : P.getZ(i) / d) : along === 'x' ? (n[2] > .5 ? P.getY(i) / h : P.getZ(i) / d) : (n[0] > .5 ? P.getY(i) / h : P.getX(i) / w);
      uv.setX(i, (plank + .5 + short * .8) / 4); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
  }
  const woodVM = toon('#d8d0d8', { map: WOOD.map, normalMap: WOOD.normal, vertexColors: true }, null, 'woodV');
  const crateVM = toon('#ffffff', { map: CRATE.map, normalMap: CRATE.normal, vertexColors: true }, null, 'crateV');
  const place = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };

  // the board fence across the row heads, a gate open into the aisle; posts every 2.4 m (REF: 120 cm, boards 15 × 2 cm)
  {
    const parts = [], r = rng(29); let boards = 0, posts = 0;
    for (let x0 = -14.4; x0 < 14.4; x0 += 2.4) {
      if (x0 > -1.3 && x0 < 1.1) continue;
      parts.push(place(board(.1, 1.45, .1, { plank: Math.floor(r() * 4), chip: .8, seed: posts }), x0, .62, 12.55, 0, 0, (r() - .5) * .03)); posts++;
      for (const y of [.32, 1.0]) parts.push(place(board(2.4, .09, .04, { plank: Math.floor(r() * 4), chip: .5, seed: 99 + boards }), x0 + 1.2, y, 12.48));
      for (let b = 0; b < 15; b++) { if (r() < .05) continue;
        const h = 1.18 + (r() - .5) * .06 - (r() < .06 ? .3 : 0);
        parts.push(place(board(.145, h, .02, { plank: Math.floor(r() * 4), chip: 1, seed: b * 7 + boards }), x0 + .09 + b * .16, h / 2 + .02, 12.44, (r() - .5) * .02, 0, (r() - .5) * .025)); boards++; }
    }
    const fence = new THREE.Mesh(mergeGeometries(parts), woodVM); fence.castShadow = fence.receiveShadow = true; scene.add(fence); inked(fence, .006);
    env.prop('fence board', boards, 'fore'); env.prop('fence post', posts, 'fore');
    const gp = []; for (let b = 0; b < 5; b++) gp.push(place(board(2.2, .12, .025, { plank: b % 4, chip: .8, seed: 300 + b }), 1.1, .2 + b * .24, 0));
    gp.push(place(board(2.5, .12, .025, { plank: 2, chip: .8, seed: 310 }), 1.1, .68, .03, 0, 0, .43)); gp.push(place(board(.1, 1.2, .1, { plank: 1, seed: 311 }), 0, .62, 0));
    const gate = new THREE.Mesh(mergeGeometries(gp), woodVM); gate.position.set(-1.35, 0, 12.5); gate.rotation.y = 2.0; gate.castShadow = gate.receiveShadow = true; scene.add(gate); inked(gate, .006); env.prop('gate', 1, 'fore');
  }

  // field boxes (REF: inside 80 × 33 × 30 cm, two compartments): solid ends and partition, slatted sides and bottom, a stencilled end
  const stencil = texOf(canvas(256, 128, (c, w, h) => { c.fillStyle = '#b88a5c'; c.fillRect(0, 0, w, h); brushwork(c, w, h, rng(31), { blobs: 10, strokes: 30, a: .1 });
    c.fillStyle = 'rgba(70,32,48,.85)'; c.font = '800 44px "Baloo 2"'; c.textAlign = 'center'; c.fillText('GROVE 7', w / 2, 62); c.font = '800 26px "Baloo 2"'; c.fillText('FIELD BOX', w / 2, 100);
    c.strokeStyle = 'rgba(74,38,54,.9)'; c.lineWidth = 6; c.strokeRect(4, 4, w - 8, h - 8); }));
  function fieldBox(seed) {
    const parts = [], r = rng(seed);
    for (const x of [-.415, .415]) parts.push(place(board(.025, .32, .35, { plank: Math.floor(r() * 4), chip: 1, seed: seed + x }), x, .16, 0));
    parts.push(place(board(.018, .3, .33, { plank: 2, seed: seed + 3 }), 0, .155, 0));
    for (const z of [-.172, .172]) for (const y of [.06, .2]) parts.push(place(board(.86, .1, .012, { plank: Math.floor(r() * 4), chip: 1, seed: seed + y * 10 + z }), 0, y, z));
    for (const z of [-.12, 0, .12]) parts.push(place(board(.86, .012, .09, { plank: Math.floor(r() * 4), chip: .6, seed: seed + z * 9 }), 0, .006, z));
    const g = new THREE.Group(), mm = new THREE.Mesh(mergeGeometries(parts), crateVM); mm.castShadow = mm.receiveShadow = true; g.add(mm); inked(mm, .004);
    for (const x of [-.4285, .4285]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(.3, .15), toon('#ffffff', { map: stencil }, null, 'stencil')); s.position.set(x, .2, 0); s.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(s); }
    return g;
  }
  const PROPS = new THREE.Group(); scene.add(PROPS);
  {
    const full = fieldBox(41); full.position.set(-1.75, 0, 8.3); full.rotation.y = .35; PROPS.add(full); env.prop('field box', 3, 'fore');
    const om = new THREE.InstancedMesh(orangeGeo, orangeMat, 64), d = new THREE.Object3D(), r = rng(43); let i = 0;
    for (let cx = 0; cx < 2; cx++) for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let l = 0; l < 2; l++) {
      d.position.set(-.37 + cx * .42 + a * .08 + (l ? .04 : 0) + (r() - .5) * .01, .25 + l * .055 + (r() - .5) * .01, -.12 + b * .08 + (l ? .04 : 0)); d.rotation.set(r() * 3, r() * 3, 0); d.updateMatrix(); om.setMatrixAt(i++, d.matrix); }
    om.castShadow = om.receiveShadow = true; full.add(env.subject(om)); inked(om, .003);
    const e1 = fieldBox(47); e1.position.set(-2.35, 0, 9.35); e1.rotation.y = -.15; PROPS.add(e1);
    const e2 = fieldBox(53); e2.position.set(-2.33, .325, 9.32); e2.rotation.y = -.05; PROPS.add(e2);
  }

  // the coiled garden hose (REF: 2.2 cm, a 50 ft coil ≈ Ø 55 cm) run from the standpipe; a brass nozzle; frost on its top
  {
    const pts = [], cx = -.9, cz = 6.9, HR = m(S.hose.cm) / 2;
    for (let k = 0; k <= 4.2 * 64; k++) { const a = k / 64 * TAU, rr = .25 + .018 * (k / 64) + .01 * Math.sin(a * 3), y = .012 + .02 * Math.max(0, Math.sin(a * .5 + k / 64)); pts.push(V(cx + Math.cos(a) * rr, y, cz + Math.sin(a) * rr)); }
    const tail = [V(cx + .33, .012, cz), V(cx + .6, .012, cz + .5), V(-1.1, .012, 8.0), V(-1.5, .02, 7.9), V(-2.35, .25, 7.75), V(-2.4, .48, 7.72)];
    const crv = new THREE.CatmullRomCurve3([...pts, ...tail]);
    const hoseTex = texOf(canvas(256, 32, (c, w, h) => { c.fillStyle = '#2f6e4c'; c.fillRect(0, 0, w, h); c.fillStyle = '#e6c14a'; c.fillRect(0, 13, w, 3); c.fillStyle = 'rgba(235,245,255,.7)'; c.fillRect(0, 0, w, 6); }), { repeat: [40, 1] });
    const hose = put(new THREE.Mesh(new THREE.TubeGeometry(crv, 900, HR, 10), toon('#ffffff', { map: hoseTex }, null, 'hose'))); inked(hose, .0025); env.prop('hose', 1, 'fore');
    const nz = put(new THREE.Mesh(lathe([[.012, 0], [.014, .02], [.011, .05], [.008, .09], [.0065, .1]], 16), toon('#c9a046')), 0, 0, 0);
    const end = pts[0]; nz.position.set(end.x, .016, end.z); nz.rotation.set(0, 0, Math.PI / 2 - .1); inked(nz, .002);
    const pipe = put(new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .55, 12), toon('#e8ece4')), -2.4, .275, 7.72); inked(pipe, .004);
    const valve = put(new THREE.Mesh(new THREE.TorusGeometry(.045, .008, 8, 18), toon('#b8342a')), -2.4, .5, 7.77); valve.rotation.x = Math.PI / 2 - .3; inked(valve, .002); env.prop('standpipe', 1, 'fore');
    const iceFoot = iceMesh(surfaceNets(p => smin(ell(p, [0, 0, 0], [.16, .05, .14]) + .01 * (noise(p.x * 40, p.y * 40, p.z * 40) - .5), rcone(p, [0, 0, 0], [0, .16, 0], .05, .034), .04), [-.2, -.06, -.18], [.2, .22, .18], .01));
    iceFoot.position.set(-2.4, 0, 7.72); scene.add(iceFoot);
  }

  // the thermometer on a post, read at 1.35 m, facing the aisle: −2 °C / 28 °F at dawn (REF)
  const THERMO = new THREE.Group(); THERMO.position.set(1.15, 0, 7.6); THERMO.rotation.y = -.55; scene.add(THERMO);
  {
    const post = new THREE.Mesh(board(.08, 1.55, .08, { plank: 1, chip: 1, seed: 61 }), woodVM); post.position.y = .775; post.castShadow = post.receiveShadow = true; THERMO.add(post); inked(post, .004);
    const scaleC = canvas(128, 512, (c, w, h) => {
      c.fillStyle = '#efe9dc'; c.fillRect(0, 0, w, h); brushwork(c, w, h, rng(63), { blobs: 6, strokes: 20, a: .06 });
      c.strokeStyle = '#4a2636'; c.fillStyle = '#4a2636'; c.font = '700 19px "Baloo 2"'; c.textAlign = 'right';
      for (let T = -10; T <= 40; T += 2) { const y = 440 - (T + 10) * 7.6; c.lineWidth = T % 10 ? 1.5 : 3; c.beginPath(); c.moveTo(70, y); c.lineTo(T % 10 ? 82 : 92, y); c.stroke(); if (T % 10 === 0) c.fillText(String(T), 64, y + 7); }
      c.fillStyle = '#2b5a9a'; c.fillRect(70, 440 - 10 * 7.6, 30, 2);
      c.fillStyle = '#4a2636'; c.font = '800 26px "Baloo 2"'; c.textAlign = 'center'; c.fillText('°C', 64, 494);
      c.lineWidth = 5; c.strokeRect(3, 3, w - 6, h - 6);
    });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(.1, .4, .012), [0, 1, 2, 3].map(() => woodM).concat([toon('#ffffff', { map: texOf(scaleC) }, null, 'scale'), woodM]));
    plate.position.set(0, 1.35, .046); plate.castShadow = plate.receiveShadow = true; THERMO.add(plate); inked(plate, .003);
    const y0 = 1.35 - .2 + (512 - 440) / 512 * .4, perC = 7.6 / 512 * .4;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(.0022, .0022, 1, 8), new THREE.MeshBasicMaterial({ color: '#d4202a' }));
    const len = 8 * perC + .012; col.scale.y = len; col.position.set(.012, y0 - .012 + len / 2, .057); THERMO.add(col);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.0065, 12, 8), new THREE.MeshBasicMaterial({ color: '#d4202a' })); bulb.position.set(.012, y0 - .016, .057); THERMO.add(bulb);
    const tube = iceMesh(new THREE.CylinderGeometry(.0045, .0045, .33, 10)); tube.position.set(.012, 1.34, .057); THERMO.add(tube);
    for (const [y, w] of [[1.555, .11], [1.552, .085]]) { const f = new THREE.Mesh(new THREE.BoxGeometry(w, .012, .025), toon('#eaf4ff')); f.position.set(0, y, w > .1 ? .046 : 0); THERMO.add(f); }
    env.prop('thermometer on a post', 1, 'fore');
  }

  // microsprinklers at the tree bases on the flight rows: a 30 cm stake, an emitter, the ice that grew on it overnight.
  // Harvest fix: none on the hero tree (v2's sat in the lower left of the last shot as a stray glass blob).
  {
    const RISER = m(S.riser.cm), stakeG = new THREE.CylinderGeometry(.006, .006, RISER, 6); stakeG.translate(0, RISER / 2, 0);
    const mound = surfaceNets(p => { let d = smin(ell(p, [0, .02, 0], [.12, .06, .1]), rcone(p, [0, 0, 0], [0, .33, 0], .03, .022), .05); d = smin(d, sph(p, [0, .32, 0], .035), .02);
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; d = smin(d, rcone(p, [Math.cos(a) * .03, .3, Math.sin(a) * .03], [Math.cos(a) * .05, .18 + hash(k) * .06, Math.sin(a) * .05], .01, .002), .01); }
      return d + .006 * (noise(p.x * 50, p.y * 50, p.z * 50) - .5); }, [-.16, -.05, -.14], [.16, .4, .14], .008);
    const near = treeList.filter(t => Math.abs(t.x) < 10 && t.z > -45 && !t.hero);
    const sm = new THREE.InstancedMesh(stakeG, toon('#2a2630'), near.length), ic = iceMesh(mound, near.length), d = new THREE.Object3D();
    near.forEach((t, i) => { d.position.set(t.x - .45, 0, t.z - .55); d.rotation.set(0, 0, 0); d.scale.setScalar(1); d.updateMatrix(); sm.setMatrixAt(i, d.matrix); ic.setMatrixAt(i, d.matrix); });
    sm.castShadow = true; scene.add(sm); ic.frustumCulled = false; scene.add(ic); env.prop('microsprinkler with ice', near.length, 'fore');
  }

  // the pole lamp by the gate (its light is the engine's practical, spec.practicals) and the wind machines far down the grove
  {
    const poleM = new THREE.Mesh(new THREE.CylinderGeometry(.07, .1, 4.3, 10), toon('#5b4a48')); put(poleM, 2.75, 2.15, 10.6); inked(poleM, .01);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(.65, .06, .06), toon('#4a3c40')); put(arm, 2.45, 4.08, 10.6); inked(arm, .006);
    const shade = new THREE.Mesh(lathe([[.03, .2], [.08, .17], [.2, .06], [.22, 0], [.215, -.005]], 20), toon('#3f4a6a', { side: THREE.DoubleSide })); put(shade, LAMP.x, LAMP.y - .1, LAMP.z); inked(shade, .006);
    env.prop('pole lamp', 1, 'mid');
  }
  const FANS = [], TOWER = m(S.windMachine.cm);
  for (const [x, z] of [[-13.5, -40], [19.5, -78]]) {
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g); const mm = toon('#4a4a62');
    for (const [lx, lz] of [[-.6, -.6], [.6, -.6], [.6, .6], [-.6, .6]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(.05, .07, TOWER + .2, 6), mm); leg.position.set(lx * .55, (TOWER + .1) / 2, lz * .55); leg.rotation.set(-lz * .065, 0, lx * .065); g.add(leg); inked(leg, .02); }
    for (let y = 1; y < TOWER; y += 1.3) { const s = .6 - y * .03; for (const r of [0, Math.PI / 2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(s * 2.3, .04, .04), mm); b.position.y = y; b.rotation.set(0, r, .5); g.add(b); } }
    const hub = new THREE.Group(); hub.position.set(0, TOWER + .2, .5); g.add(hub);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(5, .32, .06), toon('#5a5f7a')); hub.add(blade); inked(blade, .02);
    const motor = new THREE.Mesh(new THREE.BoxGeometry(.6, .5, 1.1), mm); motor.position.set(0, TOWER + .2, 0); g.add(motor); inked(motor, .02);
    FANS.push(hub); env.prop('wind machine', 1, 'back');
  }
  // low mist banks between the rows (the engine draws them in the fog's colour)
  { const r = rng(71); for (let k = 0; k < 34; k++) { const x = (Math.floor(r() * 8) - 4) * ROW + (r() - .5) * 2, z = -6 - r() * 70, y = .5 + r() * .5, sx = 7 + r() * 6, sy = 1.6 + r() * .8, a = .2 + r() * .25; env.mist({ x, y, z, sx, sy, a }); } }
  // a branch of the second tree reaching into the aisle: leaves passing close to the lens during the flight (parallax, fore band)
  {
    const t = treeList.find(t => t.x > 2 && t.x < 4 && Math.abs(t.z - 1.8) < .4), r = rng(73), mats = [], d = new THREE.Object3D();
    const base = V(t.x - 1.4, 1.95, t.z + .2);
    for (let k = 0; k < 46; k++) { const u = r(); d.position.copy(base).add(V(-u * 1.0, -u * .2 + (r() - .5) * .25, (r() - .5) * .45)); d.rotation.set((r() - .5) * 1.5, r() * TAU, (r() - .5) * 1.5); d.scale.setScalar(.9 + r() * .5); d.updateMatrix(); mats.push(d.matrix.clone()); }
    const im = new THREE.InstancedMesh(sprigGeo, sprigMat, mats.length); mats.forEach((mm, i) => im.setMatrixAt(i, mm)); im.castShadow = true; scene.add(im);
    const twig = put(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(t.x - .9, 1.9, t.z), base, V(base.x - 1.0, base.y - .18, base.z)]), 20, .012, 6), toon('#5b4436'))); inked(twig, .003);
    env.prop('branch over the aisle', 1, 'fore');
  }

  return {
    update(t, L) {
      groundU.frost.value = L.frost;
      iceMat.uniforms.sunAmt.value = L.sun; iceMat.uniforms.lampAmt.value = L.practical;
      const gl = ss(seg(t, 8.3, 8.9)) * (1 - .25 * ss(seg(t, 9.3, 10)));
      GLINT.material.opacity = gl; GLINT.scale.setScalar(.05 * (.4 + .6 * gl) * (1 + .12 * Math.sin(t * 9))); GLINT.material.rotation = t * .25;
      for (const D of DRIPS) { const u = t - D.t0; D.m.visible = u > 0 && u < .45; if (D.m.visible) { const swell = Math.min(1, u / .25), fall = Math.max(0, u - .25); D.m.position.set(D.x, D.y - .003 - 4.9 * fall * fall, D.z); D.m.scale.setScalar(.6 + .4 * swell); } }
      for (const f of FANS) f.rotation.z = -t * lerp(6, 1.2, L.sun) - 1.2 * t * t * .1;
    },
  };
}
