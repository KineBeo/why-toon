// filler-swap.js (AC-11 G10 SWAP-GROUND, 13/12): the 94 grey 'filler-block' meshes the shot cameras see (filler-list.json, from
// e2e-out/b9/list-filler.mjs) become real assets. Each block is hidden (its material swapped for an invisible one, renamed
// 'filler-swapped') and an asset named 'swap-<group>' stands at the block's centre and footprint, its base on the ground below
// (a ray straight down against the world places and the new ground, so the contact gap is 0).
//   ground          2  -> 400 m toon lawn plates (park-lawn green, a little paler), same box as the previs plate
//   street-house   18  -> plastered town house: body, cornice, punched windows, red hip roof (town-houses palette and sizes)
//   far-block-*    55  -> 4 instanced-by-shared-geometry building variants (flat+ribbon, hip red, flat+plant room, hip slate)
//   new-road-dash  17  -> white road paint (road-network marking white) on the road surface, follows the block's grow/visibility
//   fork-stop-line  2  -> same paint
// ?noswap=1 keeps the grey blocks (checker reference); ?fsmut=1 plants the two checker mutants (far block filler-167 renamed 'taxi_real'
// and left grey; far building filler-169 lifted 5 cm; both in the S2-S5 keyframes). window.FILLER_SWAP: { set(on), sync(), items, info } for swap-check.mjs.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export async function swapFillers({ THREE, scene, look, places, QS }) {
  const LIST = (await (await fetch('./filler-list.json')).json()).blocks;
  const MUT = QS.get('fsmut') === '1', MUT_GREY = 'filler-167', MUT_LIFT = 'filler-169';
  scene.updateMatrixWorld(true);
  const blocks = []; scene.traverse(o => { if (o.isMesh && o.name === 'filler-block') blocks.push(o); });
  const boxOf = o => new THREE.Box3().setFromObject(o);
  // match list entries to meshes: nearest centre with a similar size (blocks that grow are matched on x/z only)
  const used = new Set(), items = [];
  for (const e of LIST) {
    let best = null, bd = 1e9;
    for (const o of blocks) { if (used.has(o)) continue; const bb = boxOf(o), empty = bb.isEmpty(), c = empty ? o.getWorldPosition(new THREE.Vector3()) : bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3());
      // a block grown to scale 0 at load has an empty box: match it on its world position alone
      const d = empty ? Math.hypot(c.x - e.center_m[0], c.z - e.center_m[2]) : Math.hypot(c.x - e.center_m[0], c.z - e.center_m[2]) + Math.abs(c.y - e.center_m[1]) * 0.5 + Math.abs(s.x - e.size_m[0]) * 0.2 + Math.abs(s.z - e.size_m[2]) * 0.2;
      if (d < bd) { bd = d; best = o; } }
    if (best && bd < 1.5) { used.add(best); items.push({ e, o: best }); }
  }
  // materials (world look)
  const mats = new Map(), M = (kind, hex) => { const k = kind + hex; if (!mats.has(k)) mats.set(k, look.material(kind, new THREE.Color(hex))); return mats.get(k); };
  const HID = new THREE.MeshBasicMaterial({ visible: false });
  const ink = (m, size) => { look.inked(m, Math.min(0.06, Math.max(0.01, look.inkFor ? look.inkFor('stone', size) : 0.012 * size))); return m; };
  const mesh = (geo, mat, name, inkSize) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = m.receiveShadow = true; if (inkSize) ink(m, inkSize); return m; };
  const GROUND_HEX = '#' + new THREE.Color().setHSL(100 / 360, 0.38, 0.58).getHexString();
  const WALLS = ['#e8dcc0', '#d9cfb8', '#c9c3b4', '#e3d2b0'], RED = '#b5412f', SLATE = '#4a5a6c', TRIM = '#f1ead6', GLASS = '#3b5568', PAINT = '#f2f0e8';
  // window geometry: boxes on the four facades, merged into one geometry per building
  const windows = (w, hBody, d, ribbon) => {
    const g = [], storeys = Math.max(1, Math.floor((hBody - 1) / 3.5)), sh = (hBody - 1) / storeys;
    for (let s = 0; s < storeys; s++) { const y = 1 + sh * (s + 0.55);
      for (const [len, nx, nz] of [[w, 0, 1], [w, 0, -1], [d, 1, 0], [d, -1, 0]]) {
        const off = (nz ? d : w) / 2 + 0.03;
        if (ribbon) { const b = new THREE.BoxGeometry(nz ? len * 0.84 : 0.08, 1.1, nz ? 0.08 : len * 0.84); b.translate(nx * off, y, nz * off); g.push(b); }
        else { const n = Math.max(1, Math.floor(len / 2.4)), step = len / n;
          for (let k = 0; k < n; k++) { const u = -len / 2 + step * (k + 0.5), b = new THREE.BoxGeometry(nz ? 1.0 : 0.08, 1.45, nz ? 0.08 : 1.0); b.translate(nz ? u : nx * off, y, nz ? nz * off : u); g.push(b); } } } }
    return mergeGeometries(g);
  };
  const hip = (w, rise, d) => { const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(w * 1.04, rise, d * 1.04); g.translate(0, rise / 2, 0); g.computeVertexNormals(); return g; };
  // a building group with its base at y 0, footprint w x d, total height h
  const building = (variant, w, h, d, wallHex, name) => {
    const G = new THREE.Group(); G.name = name;
    const roofHip = variant === 'house' || variant === 'B' || variant === 'D', rise = roofHip ? Math.min(3, Math.max(1.5, Math.min(w, d) * 0.28)) : 0, hBody = h - rise - (roofHip ? 0 : 0.9);
    const body = mesh(new THREE.BoxGeometry(w, hBody, d).translate(0, hBody / 2, 0), M('stone', wallHex), name, Math.max(w, d)); G.add(body);
    G.add(mesh(new THREE.BoxGeometry(w + 0.3, 0.35, d + 0.3).translate(0, hBody - 0.1, 0), M('stone', TRIM), name, 2));
    G.add(mesh(windows(w, hBody - 0.4, d, variant === 'A' || variant === 'C'), M('glass', GLASS), name));
    if (roofHip) G.add(mesh(hip(w, rise, d).translate(0, hBody + 0.08, 0), M('cloth', variant === 'D' ? SLATE : RED), name, Math.max(w, d)));
    else { G.add(mesh(new THREE.BoxGeometry(w, 0.9, d).translate(0, hBody + 0.45, 0), M('stone', wallHex), name, Math.max(w, d)));
      G.add(mesh(new THREE.BoxGeometry(w * 0.86, 0.06, d * 0.86).translate(0, hBody + 0.75, 0), M('stone', '#8f8a7e'), name));
      if (variant === 'C') G.add(mesh(new THREE.BoxGeometry(w * 0.3, 2.2, d * 0.3).translate(w * 0.15, hBody + 1.9, -d * 0.1), M('stone', '#b8b2a4'), name, 3)); }
    return G;
  };
  const vis = q => { for (let p = q; p; p = p.parent) if (p.visible === false) return false; return true; };
  // ground surface under a point: first hit straight down on the world places and the swapped ground
  const roots = Object.entries(places).filter(([k]) => k !== 'crater').map(([, g]) => g), grounds = [], ray = new THREE.Raycaster();
  const groundY = (x, z, from) => { ray.set(new THREE.Vector3(x, from, z), new THREE.Vector3(0, -1, 0)); ray.far = 400; const h = ray.intersectObjects([...roots, ...grounds], true).find(i => vis(i.object) && i.object.material?.visible !== false && !i.object.material?.userData?.ink); return h ? h.point.y : null; };
  const counts = {}, root = new THREE.Group(); root.name = 'filler-swap'; scene.add(root);
  const order = [...items].sort((a, b) => (a.e.group === 'ground' ? 0 : 1) - (b.e.group === 'ground' ? 0 : 1));
  let hseed = 0;
  for (const it of order) {
    const { e, o } = it, bb = boxOf(o), c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3()), name = 'swap-' + e.group;
    it.mats = []; o.traverse(q => { if (q.isMesh) it.mats.push([q, q.material]); });
    if (MUT && e.id === MUT_GREY) { o.name = 'taxi_real'; it.mutant = 'grey'; continue; }   // mutant 1: renamed, left grey, no asset
    let a;
    if (e.group === 'ground') { a = mesh(new THREE.BoxGeometry(s.x, s.y, s.z), M('cloth', GROUND_HEX), name); a.position.copy(c); a.castShadow = false; grounds.push(a); it.base = bb.max.y; it.kind = 'ground'; }
    else if (e.group === 'new-road-dash' || e.group === 'fork-stop-line') { a = mesh(new THREE.BoxGeometry(1, 0.012, 1).translate(0, 0.006, 0), M('cloth', PAINT), name); a.castShadow = false; a.receiveShadow = true;
      it.ground = groundY(c.x, c.z, bb.max.y + 5) ?? bb.min.y; it.top = bb.max.y; it.kind = 'mark'; it.sz = [s.x, s.z]; }
    else { const g0 = groundY(c.x, c.z, bb.max.y + 2), gy = g0 ?? bb.min.y, h = bb.max.y - gy, hs = ++hseed;
      const variant = e.group === 'street-house' ? 'house' : 'ABCD'[hs % 4], wall = WALLS[(hs * 7) % WALLS.length];
      a = building(variant, s.x, h, s.z, wall, name); a.position.set(c.x, gy, c.z); it.ground = gy; it.top = bb.max.y; it.kind = 'building'; it.variant = variant; }
    a.userData.swapOf = e.id; root.add(a); it.a = a; counts[e.group] = (counts[e.group] || 0) + 1;
    if (MUT && e.id === MUT_LIFT) { it.lift = 0.05; it.mutant = 'lift'; }
  }
  let on = QS.get('noswap') !== '1';
  const tmp = new THREE.Box3(), tc = new THREE.Vector3(), ts = new THREE.Vector3();
  // paint lies where the previs dash lay (on the road deck, which is not a place root); buildings find the visible ground under them each frame
  const sync = () => {
    for (const it of items) { if (!it.a) continue;
      if (it.kind === 'mark') { o2: { tmp.setFromObject(it.o); if (tmp.isEmpty()) { it.a.visible = false; break o2; } tmp.getCenter(tc); tmp.getSize(ts);
          it.a.visible = on && vis(it.o); it.ground = tmp.min.y; it.a.position.set(tc.x, it.ground + (it.lift || 0), tc.z); it.a.scale.set(Math.max(ts.x, 1e-4), 1, Math.max(ts.z, 1e-4)); it.a.visible = on && vis(it.o) && ts.x > 1e-3 && ts.z > 1e-3; } }
      else { it.a.visible = on && (it.kind === 'ground' || vis(it.o)); if (it.kind === 'building') { const g = it.a.visible ? groundY(it.a.position.x, it.a.position.z, it.top + 5) : null; if (g != null) it.ground = g; it.a.position.y = it.ground + (it.lift || 0); } } }
  };
  const set = v => { on = v; for (const it of items) { if (it.mutant === 'grey') continue; for (const [q, m] of it.mats) q.material = on ? HID : m; if (it.a) it.o.name = on ? 'filler-swapped' : 'filler-block'; } sync(); };
  set(on);
  const prev = scene.onBeforeRender; scene.onBeforeRender = function (...a) { sync(); return prev.apply(this, a); };
  const info = { listed: LIST.length, matched: items.length, swapped: items.filter(i => i.a).length, counts, mutant: MUT ? { grey: MUT_GREY, lift: MUT_LIFT } : null };
  // probe(camera, w, h): what the shot camera sees, measured on the scene graph, never trusting names.
  //   blocks: every visible mesh outside the swap root whose world box still matches a listed block (renamed or not) and is in the frustum
  //   assets: each listed block's asset, its screen box (px) and its contact gap (base vs the ground under it, m and shot-camera px)
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), isIn = (q, g) => { for (let p = q; p; p = p.parent) if (p === g) return true; return false; }, inSwap = q => isIn(q, root);
  const scr = (bb, cam, w, h) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, front = 0; for (let k = 0; k < 8; k++) { const v = new THREE.Vector3(k & 1 ? bb.max.x : bb.min.x, k & 2 ? bb.max.y : bb.min.y, k & 4 ? bb.max.z : bb.min.z).project(cam);
      if (v.z < 1) front++; const X = (v.x + 1) / 2 * w, Y = (1 - v.y) / 2 * h; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
    if (!front) return null; const c = [Math.max(0, x0), Math.max(0, y0), Math.min(w, x1), Math.min(h, y1)]; return c[2] > c[0] && c[3] > c[1] ? c.map(v => +v.toFixed(1)) : null; };
  const hashGeo = g => { let hh = 0x811c9dc5; g.traverse(q => { if (!q.isMesh) return; const a = q.geometry.attributes.position.array; for (let i = 0; i < a.length; i++) { const v = Math.round(a[i] * 1000); hh = Math.imul(hh ^ (v & 0xffff), 16777619) >>> 0; hh = Math.imul(hh ^ (v >>> 16), 16777619) >>> 0; } }); return hh.toString(16).padStart(8, '0'); };
  const probe = (cam, w, h) => {
    scene.updateMatrixWorld(true); cam.updateMatrixWorld(true); pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    const blocks = [], assets = [], seen = new Set();
    scene.traverse(q => { if (!q.isMesh || inSwap(q) || !vis(q) || q.material?.visible === false) return; const bb = boxOf(q); if (bb.isEmpty() || !fr.intersectsBox(bb)) return;
      const c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3());
      const e = LIST.find(e => Math.hypot(c.x - e.center_m[0], c.z - e.center_m[2]) < 0.6 && Math.abs(s.x - e.size_m[0]) < 0.3 && Math.abs(s.z - e.size_m[2]) < 0.3);
      if (e && !seen.has(e.id)) { seen.add(e.id); blocks.push({ id: e.id, group: e.group, name: q.name, box: scr(bb, cam, w, h) }); } });
    for (const it of items) { const a = it.a; if (!a || !vis(a)) continue; const bb = boxOf(a); if (bb.isEmpty() || !fr.intersectsBox(bb)) continue;
      const box = scr(bb, cam, w, h); if (!box) continue; const c = bb.getCenter(new THREE.Vector3());
      let gap_m = null, gap_px = null;
      // the ground under the asset, found on its own: highest visible surface of the whole scene (swap root, hidden blocks, ink left out) at or just above the asset's base
      if (it.kind !== 'ground') { ray.set(new THREE.Vector3(c.x, bb.max.y + 5, c.z), new THREE.Vector3(0, -1, 0)); ray.far = 400; ray.camera = cam;
        const hit = ray.intersectObjects(scene.children, true).find(i => !isIn(i.object, a) && vis(i.object) && i.object.material?.visible !== false && !i.object.material?.userData?.ink && !i.object.isSprite && i.point.y <= bb.min.y + 0.3);
        const g = hit ? hit.point.y : null; if (g != null) { gap_m = bb.min.y - g;
        const p0 = new THREE.Vector3(c.x, g, c.z).project(cam), p1 = new THREE.Vector3(c.x, bb.min.y, c.z).project(cam); gap_px = Math.hypot((p1.x - p0.x) * w / 2, (p1.y - p0.y) * h / 2); } }
      assets.push({ id: it.e.id, group: it.e.group, kind: it.kind, variant: it.variant || it.kind, box, gap_m: gap_m == null ? null : +gap_m.toFixed(4), gap_px: gap_px == null ? null : +gap_px.toFixed(2) }); }
    return { on, blocks, assets, listed: LIST.length, swapped: items.filter(i => i.a).length, ids: LIST.map(e => e.id), withAsset: items.filter(i => i.a).map(i => i.e.id), absent: LIST.filter(e => !items.some(i => i.e === e)).map(e => e.id) };
  };
  // one geometry hash per asset kind (building variants, house, paint, lawn): the shape the oracle signs
  const hashes = {}; for (const it of items) { if (!it.a) continue; const k = it.kind === 'building' ? (it.variant === 'house' ? 'town-house' : 'far-building-' + it.variant) : it.kind === 'mark' ? 'road-paint' : 'lawn'; (hashes[k] ||= new Set()).add(hashGeo(it.a)); }
  info.hashes = Object.fromEntries(Object.entries(hashes).map(([k, v]) => [k, [...v].sort()]));
  window.FILLER_SWAP = { set, sync, items, info, groundY, roots, grounds, probe };
  console.log('FILLER_SWAP', JSON.stringify(info));
  return info;
}
