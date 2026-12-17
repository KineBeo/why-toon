import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const SP = window.SP = { ready: false, error: null, shot: new URLSearchParams(location.hash.slice(1)).get('shot'), stat: { fps: 0, ms: 0, x: 0, playing: false }, onFrame: null,
  snapshot(w = 192) { if (!R) return null; draw(S.x); const src = R.domElement, h = Math.round(w * src.height / src.width), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(src, 0, 0, w, h); return c.toDataURL('image/jpeg', 0.72); } };
let R = null, G = null, WR = null;
const S = { light: true, x: 0, f0: 0, f1: 1, fps: 30, playing: false, speed: 1, loop: true, cam: 'shot', hidden: new Set(), onion: { on: false, n: 3, id: null }, dirty: true, resetOrbit: false };

const oAddPass = EffectComposer.prototype.addPass;   // WebGLRenderer methods are own properties (set in its constructor), so the renderer is taken from the scene's post chain
EffectComposer.prototype.addPass = function (p) { if (!R) R = this.renderer; return oAddPass.call(this, p); };
const oCompose = EffectComposer.prototype.render;
EffectComposer.prototype.render = function (dt) {
  if (S.light && G && this.renderer === R) { R.setRenderTarget(null); R.render(G.scene, G.camera); return; }
  return oCompose.call(this, dt);
};
const GLBS = [], oLoad = GLTFLoader.prototype.load;
GLTFLoader.prototype.load = function (url, onLoad, onProgress, onError) {
  const abs = new URL((this.path || '') + url, document.baseURI).href;
  return oLoad.call(this, url, g => { GLBS.push({ url: abs, root: g.scene }); onLoad(g); }, onProgress, onError);
};
const loadRaw = url => new Promise((res, rej) => oLoad.call(new GLTFLoader(), url, g => res(g.scene), undefined, rej));

const FROZEN = [], RAYS = new Map();
let CARS = [], CHARS = {}, EXTRAS = [];
const meshKey = o => o.name || `${o.parent?.name || ''}#${o.parent ? o.parent.children.indexOf(o) : 0}`;
function collect() {
  const props = new Set(Object.values(G.P || {}));
  const listed = Array.isArray(G.cars) ? G.cars.map(c => c?.g || c).filter(o => o?.isObject3D) : [];
  CARS = listed.length ? listed : G.scene.children.filter(o => o.isGroup && !props.has(o) && o.children.filter(m => m.isMesh && m.geometry?.type === 'CylinderGeometry' && Math.abs((m.geometry.parameters?.radiusTop ?? 0) - 0.33) < 1e-6).length >= 4);
  CHARS = Object.fromEntries(Object.entries(G.CASTR?.C || {}).map(([id, c]) => [id, { root: c.rig.root, loose: c.body?.parts?.loose || [] }]));
  EXTRAS = (G.CASTR?.EX || []).map(E => E.d?.rig?.root).filter(Boolean);
}
function showKey(k) {
  if (k.startsWith('char:')) { const c = CHARS[k.slice(5)]; if (c) { c.root.visible = true; for (const o of c.loose) o.visible = true; } }
  else if (k === 'extras') for (const r of EXTRAS) r.visible = true;
  else if (k.startsWith('car:')) { const g = CARS[+k.slice(4)]; if (g) g.visible = true; }
}
function applyHide() {
  for (const [id, c] of Object.entries(CHARS)) if (S.hidden.has('char:' + id)) { c.root.visible = false; for (const o of c.loose) o.visible = false; }
  if (S.hidden.has('extras')) for (const r of EXTRAS) r.visible = false;
  for (const k of S.hidden) if (k.startsWith('car:')) { const g = CARS[+k.slice(4)]; if (g) g.visible = false; }
}

const ACTING = new URLSearchParams(location.hash.slice(1)).get('acting') === '1';
function pruneToActing() {
  const keep = new Set(), add = o => { if (o) keep.add(o); };
  for (const c of Object.values(G.CASTR?.C || {})) { add(c.rig.root); for (const o of c.body?.parts?.loose || []) add(o); }
  for (const o of Object.values(G.P || {})) add(o);
  for (const c of Array.isArray(G.cars) ? G.cars : []) if (c?.g && (c.taxi || c.id === 'Twk')) add(c.g);
  add(window.TRUCK?.g); add(window.TWK?.g);
  const has = o => { for (let p = o; p; p = p.parent) if (keep.has(p)) return true; return false; };
  const holds = o => { let r = false; o.traverse(x => { if (keep.has(x)) r = true; }); return r; };
  const drop = [];
  for (const o of G.scene.children) { if (o.isLight || o.isCamera || has(o) || holds(o)) continue; drop.push(o); }
  for (const o of drop) G.scene.remove(o);
  G.scene.background = new THREE.Color(0x2b2e33); const fg = G.scene.fog; if (fg) { if ('density' in fg) fg.density = 0; else { fg.near = 1e5; fg.far = 2e5; } }
  const gp = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: 0x3a3e44 })); gp.rotation.x = -Math.PI / 2; gp.position.y = -0.01; gp.name = 'acting-ground'; G.scene.add(gp);
  SP.pruned = { removed: drop.length, kept: G.scene.children.length };
}
let oc = null, controls = null, lastSt = null;
function orbitFromShot() {
  oc.position.copy(G.camera.position); oc.fov = G.camera.fov; oc.aspect = G.camera.aspect; oc.near = 0.05; oc.far = 2000; oc.updateProjectionMatrix();
  const tg = lastSt?.tg ? new THREE.Vector3(...lastSt.tg) : G.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(10).add(G.camera.position);
  controls.target.copy(tg); oc.lookAt(tg); controls.update();
}
function applyOrbit() { G.camera.position.copy(oc.position); G.camera.quaternion.copy(oc.quaternion); G.camera.fov = oc.fov; G.camera.updateProjectionMatrix(); G.camera.updateMatrixWorld(true); }

const GHOST = [new THREE.Color(0x5b8cff), new THREE.Color(0xff9a3c)], ghostMats = new Map(), tagged = new Set();
const ghostMat = (k, n) => { const key = `${k}/${n}`; if (!ghostMats.has(key)) ghostMats.set(key, new THREE.MeshBasicMaterial({ color: GHOST[k > 0 ? 1 : 0], transparent: true, opacity: 0.08 + 0.22 * (1 - (Math.abs(k) - 1) / n), depthTest: true, depthWrite: true, toneMapped: false, fog: false })); return ghostMats.get(key); };
function ghosts(x) {
  const id = S.onion.id, c = CHARS[id]; if (!c) return;
  if (!tagged.has(id)) { c.root.traverse(o => o.layers.enable(3)); for (const l of c.loose) l.traverse(o => o.layers.enable(3)); tagged.add(id); }
  const cam = G.camera, keep = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov, mask: cam.layers.mask }, bg = G.scene.background, ac = R.autoClear, su = R.shadowMap.autoUpdate;
  R.autoClear = false; R.shadowMap.autoUpdate = false; G.scene.background = null; R.setRenderTarget(null);
  for (let k = -S.onion.n; k <= S.onion.n; k++) {
    if (!k) continue; const xx = Math.max(S.f0, Math.min(S.f1 - 1, Math.round(x) + k)); if (xx === Math.round(x)) continue;
    G.setState(xx); if (!c.root.visible) continue;
    cam.position.copy(keep.p); cam.quaternion.copy(keep.q); cam.fov = keep.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); cam.layers.set(3);
    G.scene.overrideMaterial = ghostMat(k, S.onion.n); R.clearDepth(); R.render(G.scene, cam);
  }
  G.scene.overrideMaterial = null; cam.layers.mask = keep.mask; G.scene.background = bg; R.autoClear = ac; R.shadowMap.autoUpdate = su;
}

async function setLod(on) {
  for (const g of GLBS) {
    if (!/\/model\.glb(\?|$)/.test(g.url)) continue;
    if (g.lod === undefined) { try { g.lod = await loadRaw(g.url.replace(/model\.glb/, 'lod-2.glb')); } catch { g.lod = null; } }
    if (!g.lod) continue; const by = {}; g.lod.traverse(o => { if (o.isMesh) by[meshKey(o)] = o.geometry; });
    g.root.traverse(o => { if (!o.isMesh) return; if (!o.userData.spFull) o.userData.spFull = o.geometry; const lg = by[meshKey(o)]; o.geometry = on && lg ? lg : o.userData.spFull; });
  }
}
function thaw(g) {
  for (let o = g; o; o = o.parent) if (Object.hasOwn(o, 'updateMatrixWorld')) { delete o.updateMatrixWorld; const i = FROZEN.indexOf(o); if (i >= 0) FROZEN.splice(i, 1); }
  RAYS.clear();
}
function attachHero(g, model) {
  thaw(g);
  const hid = g.children.filter(ch => ch.visible); for (const ch of hid) ch.visible = false;
  const m = model.clone(); m.userData.spHero = true; m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); g.add(m); g.userData.spHid = hid;
}
function detachHero(g) {
  for (const m of g.children.filter(c => c.userData.spHero)) g.remove(m);
  for (const ch of g.userData.spHid || []) ch.visible = true; g.userData.spHid = null;
  g.traverse(o => { if (o.isMesh && o.userData.spPrevis) { o.geometry = o.userData.spFull = o.userData.spPrevis; o.userData.spPrevis = null; } });
}
async function heroPick(kind, glb, cars) {
  let model = null; if (glb) { try { model = await loadRaw(new URL(glb, document.baseURI).href); } catch (e) { return { kind, error: String(e.message || e) }; } }
  let n = 0; for (const i of cars) { const g = CARS[i]; if (!g) continue; detachHero(g); if (model) attachHero(g, model); n++; }
  RAYS.clear(); S.dirty = true; return { kind, glb, cars: n };
}
async function hero(list) {
  const out = [];
  for (const h of list) {
    let model; try { model = await loadRaw(new URL(h.glb, document.baseURI).href); } catch (e) { out.push({ kind: h.kind, error: String(e.message || e) }); continue; }
    const by = {}; model.traverse(o => { if (o.isMesh) by[meshKey(o)] = o.geometry; });
    let n = 0;
    for (const i of h.cars) {
      const g = CARS[i]; if (!g) continue; const own = GLBS.find(r => { let p = r.root; while (p && p !== g) p = p.parent; return p === g; });
      if (own) { own.root.traverse(o => { if (o.isMesh && by[meshKey(o)]) { o.userData.spPrevis ??= o.geometry; o.userData.spFull = by[meshKey(o)]; o.geometry = by[meshKey(o)]; } }); }
      else attachHero(g, model);
      n++;
    }
    out.push({ kind: h.kind, cars: n });
  }
  RAYS.clear(); S.dirty = true; return out;
}


function unfreeze() { for (const o of FROZEN) delete o.updateMatrixWorld; FROZEN.length = 0; }
const noUpdate = function () {};
function freezeStatic(f0, f1) {
  unfreeze(); RAYS.clear();
  const nodes = []; G.scene.traverse(o => nodes.push(o));
  const n = nodes.length, W = 26, first = new Float64Array(n * W), moved = new Uint8Array(n);
  const samples = []; for (let f = f0; f < f1; f++) samples.push(f);
  const read = (o, out, k) => { const e = o.matrixWorld.elements; for (let j = 0; j < 16; j++) out[k + j] = e[j]; out[k + 16] = o.position.x; out[k + 17] = o.position.y; out[k + 18] = o.position.z; out[k + 19] = o.quaternion.x; out[k + 20] = o.quaternion.y; out[k + 21] = o.quaternion.z; out[k + 22] = o.quaternion.w; out[k + 23] = o.scale.x; out[k + 24] = o.scale.y; out[k + 25] = o.scale.z; };
  const cur = new Float64Array(W);
  samples.forEach((f, si) => {
    const st = G.setState(f); window.WFRAME = f; WR(f / S.fps, st);
    let i = 0; G.scene.traverse(o => { if (i >= n) return; const k = i * W; if (!si) read(o, first, k); else if (!moved[i]) { read(o, cur, 0); for (let j = 0; j < W; j++) if (cur[j] !== first[k + j]) { moved[i] = 1; break; } } i++; });
  });
  const idx = new Map(); nodes.forEach((o, i) => idx.set(o, i));
  const dyn = new Map();
  const walk = o => { let d = moved[idx.get(o)] === 1 || o.isLight || o.isCamera; for (const c of o.children) if (walk(c)) d = true; dyn.set(o, d); return d; };
  walk(G.scene);
  let cnt = 0;
  const mark = o => { for (const c of o.children) { if (!dyn.get(c)) { c.updateMatrixWorld = noUpdate; FROZEN.push(c); cnt += 1; } else mark(c); } };
  mark(G.scene);
  return { nodes: n, frozenRoots: cnt, dynamic: [...dyn.values()].filter(Boolean).length };
}
function cacheDownRays() {
  const o = THREE.Raycaster.prototype.intersectObjects, cache = RAYS, still = h => h.length > 0 && h.every(x => { for (let p = x.object; p; p = p.parent) if (p.updateMatrixWorld === noUpdate) return true; return false; });
  THREE.Raycaster.prototype.intersectObjects = function (objs, rec, out) {
    const d = this.ray.direction;
    if (rec !== true || out || d.x !== 0 || d.y !== -1 || d.z !== 0 || this.far !== 400 || this.near !== 0) return o.call(this, objs, rec, out);
    const p = this.ray.origin, key = p.x + ',' + p.y + ',' + p.z + ',' + objs.length;
    let h = cache.get(key); if (h) return h.slice();
    h = o.call(this, objs, rec); if (still(h)) { if (cache.size > 4000) cache.clear(); cache.set(key, h); }
    return h.slice();
  };
}
let frames = 0, fpsT = 0, msAcc = 0;
function draw(x) {
  const t0 = performance.now();
  const st = G.setState(x); lastSt = st; applyHide();
  if (S.resetOrbit) { orbitFromShot(); S.resetOrbit = false; }
  if (S.cam === 'orbit') applyOrbit();
  window.WFRAME = Math.round(x); WR(x / S.fps, st);
  if (S.onion.on) ghosts(x);
  const A = window.WORLDINFO?.asserts; if (A && A.length > 500) A.length = 0;
  msAcc += performance.now() - t0; frames++;
}
function tick(now) {
  requestAnimationFrame(tick);
  if (!SP.ready) return;
  const dt = Math.min(0.1, (now - (tick.t || now)) / 1000); tick.t = now;
  if (S.playing) {
    let x = S.x + dt * S.fps * S.speed;
    if (x > S.f1 - 1) { if (S.loop) x = S.f0 + (x - (S.f1 - 1)) % Math.max(1, S.f1 - 1 - S.f0); else { x = S.f1 - 1; S.playing = false; } }
    S.x = x; S.dirty = true;
  }
  if (S.cam === 'orbit' && controls.update()) S.dirty = true;
  if (S.dirty) { S.dirty = false; draw(S.x); }
  if (now - fpsT >= 500) { const sec = (now - fpsT) / 1000; SP.stat = { fps: fpsT ? Math.round(frames / sec) : 0, ms: frames ? +(msAcc / frames).toFixed(1) : 0, x: S.x, playing: S.playing }; frames = 0; msAcc = 0; fpsT = now; }
  SP.onFrame?.({ x: S.x, playing: S.playing, stat: SP.stat });
}

SP.api = {
  info: () => ({ chars: Object.keys(CHARS), extras: EXTRAS.length, cars: CARS.length, carKinds: CARS.map(g => g.name), glbs: GLBS.map(g => g.url.replace(/^.*\/production\//, 'production/')), w: R.domElement.width, h: R.domElement.height, pixelRatio: R.getPixelRatio() }),
  setShot(f0, f1, fps) { RAYS.clear(); S.f0 = f0; S.f1 = f1; S.fps = fps || 30; if (S.frozen !== f0 + '-' + f1 && new URLSearchParams(location.search).get('freeze') === '1') { S.frozen = f0 + '-' + f1; SP.frozen = freezeStatic(f0, f1); } S.x = f0; S.dirty = true; if (S.cam === 'orbit') S.resetOrbit = true; },
  seek(x) { S.x = Math.max(S.f0, Math.min(S.f1 - 1, x)); S.dirty = true; },
  step(d) { S.playing = false; this.seek(Math.round(S.x) + d); },
  play(on) { S.playing = on; if (on && S.x >= S.f1 - 1.01) S.x = S.f0; tick.t = performance.now(); },
  speed(s) { S.speed = s; },
  loop(on) { S.loop = on; },
  hide(key, on) { if (on) S.hidden.add(key); else { S.hidden.delete(key); showKey(key); } S.dirty = true; },
  cam(mode) { S.cam = mode; controls.enabled = mode === 'orbit'; if (mode === 'orbit') S.resetOrbit = true; S.dirty = true; },
  resetCam() { if (S.cam === 'orbit') S.resetOrbit = true; S.dirty = true; },
  onion(o) { Object.assign(S.onion, o); S.dirty = true; },
  async light(on) { S.light = on; await setLod(on); S.dirty = true; },
  frameActing(id, view = '3/4') {
    const c = CHARS[id] || Object.values(CHARS)[0]; if (!c || !controls) return false;
    G.setState(S.x); c.root.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(c.root); if (b.isEmpty()) return false;
    const ctr = b.getCenter(new THREE.Vector3()), r = Math.max(0.35, b.getBoundingSphere(new THREE.Sphere()).radius);
    const yaw = { front: 0, side: Math.PI / 2, '3/4': Math.PI / 5, top: 0 }[view] ?? Math.PI / 5, pitch = view === 'top' ? 1.35 : view === '3/4' ? 0.22 : 0.12;
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(c.root.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    f.y = Math.tan(pitch); f.normalize();
    oc.fov = G.camera.fov; oc.aspect = G.camera.aspect; oc.near = 0.05; oc.far = 2000; oc.updateProjectionMatrix();
    const vf = THREE.MathUtils.degToRad(oc.fov) / 2, hf = Math.atan(Math.tan(vf) * oc.aspect), d = r / Math.sin(Math.min(vf, hf)) * 1.08;
    controls.target.copy(ctr); oc.position.copy(ctr).addScaledVector(f, d); oc.lookAt(ctr); controls.update();
    S.cam = 'orbit'; controls.enabled = true; S.resetOrbit = false; S.dirty = true; return true;
  },
  hero, heroPick,
  get state() { return { ...S, hidden: [...S.hidden] }; },
};

try {
  const HP = new URLSearchParams(location.hash.slice(1)), STAGE = HP.get('shot') ? await (await import('./acting-scene.js')).build(HP.get('film'), HP.get('shot')) : null;
  if (STAGE) { R = STAGE.renderer; G = STAGE.G; WR = STAGE.render; }
  else {
    if (!window.SP_SCENE) throw new Error('no scene: shot-frame.html#scene=<scene folder url> or #film=<id>&shot=<S1>');
    await import(new URL('scene.js', window.SP_SCENE).href);
    if (!window.READY || !window.DBG || !window.WORLD_RENDER || !R) throw new Error('the scene did not expose DBG / WORLD_RENDER / READY, or has no post chain');
    G = window.DBG; WR = window.WORLD_RENDER;
  }
  R.setPixelRatio(1);
  document.documentElement.style.setProperty('--ar', `${R.domElement.width}/${R.domElement.height}`);
  oc = new THREE.PerspectiveCamera(); controls = new OrbitControls(oc, R.domElement); controls.enableDamping = true; controls.enabled = false;
  controls.addEventListener('change', () => { S.dirty = true; });
  SP.R = R; SP.G = G; collect(); if (ACTING && !STAGE) pruneToActing(); await setLod(true); cacheDownRays();
  await R.compileAsync?.(G.scene, G.camera);
  SP.ready = true; requestAnimationFrame(tick);
} catch (e) { SP.error = String(e && e.stack || e); console.error(e); }
