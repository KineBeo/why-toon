// Shot player frame: plays one film scene folder live (shot-frame.html, in an iframe of shot-player.js).
// The scene is the film's own previs scene.js (cast.js, fresh-*.js, lane-paths.json and all), imported as is: nothing here re-implements motion.
// Each displayed frame is the scene's own frame step: DBG.setState(x) then WORLD_RENDER(x / FPS, st), the same two calls its renderFrame makes,
// minus the image capture (no toDataURL, no 2D overlay canvas, no file). Hooks are added only around three.js classes, before the scene loads:
//   - the scene's renderer is the renderer of the first EffectComposer that adds a pass (the look's post chain);
//   - light mode: EffectComposer.render of that renderer draws the scene straight to the canvas (no GTAO, DOF, bloom, grade);
//   - every GLB the scene loads is recorded, so light mode can swap in the lod-2.glb geometry next to a model.glb (by mesh name).
// Nothing is written to the scene folder; the scene's own index.html, render.mjs and headless path are untouched.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const SP = window.SP = { ready: false, error: null, stat: { fps: 0, ms: 0, x: 0, playing: false }, onFrame: null };
let R = null, G = null, WR = null;   // R: the scene's renderer; G: window.DBG of the scene; WR: window.WORLD_RENDER
const S = { light: true, x: 0, f0: 0, f1: 1, fps: 30, playing: false, speed: 1, loop: true, cam: 'shot', hidden: new Set(), onion: { on: false, n: 3, id: null }, dirty: true, resetOrbit: false };

// ---- hooks (installed before the scene module runs) ----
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

// ---- scene objects the player toggles ----
let CARS = [], CHARS = {}, EXTRAS = [];
const meshKey = o => o.name || `${o.parent?.name || ''}#${o.parent ? o.parent.children.indexOf(o) : 0}`;
function collect() {
  const props = new Set(Object.values(G.P || {}));
  // car roots: top-level groups with the previs car's four 0.33 m wheel cylinders (scene.js builds them in data.json car order, then motion-cars.json add)
  CARS = G.scene.children.filter(o => o.isGroup && !props.has(o) && o.children.filter(m => m.isMesh && m.geometry?.type === 'CylinderGeometry' && Math.abs((m.geometry.parameters?.radiusTop ?? 0) - 0.33) < 1e-6).length >= 4);
  CHARS = Object.fromEntries(Object.entries(G.CASTR?.C || {}).map(([id, c]) => [id, { root: c.rig.root, loose: c.body?.parts?.loose || [] }]));
  EXTRAS = (G.CASTR?.EX || []).map(E => E.d?.rig?.root).filter(Boolean);
}
function applyHide() {
  for (const [id, c] of Object.entries(CHARS)) if (S.hidden.has('char:' + id)) { c.root.visible = false; for (const o of c.loose) o.visible = false; }
  if (S.hidden.has('extras')) for (const r of EXTRAS) r.visible = false;
  for (const k of S.hidden) if (k.startsWith('car:')) { const g = CARS[+k.slice(4)]; if (g) g.visible = false; }
}

// ---- cameras: the shot camera (what setState sets) or a free orbit camera that overrides it after setState ----
let oc = null, controls = null, lastSt = null;
function orbitFromShot() {
  oc.position.copy(G.camera.position); oc.fov = G.camera.fov; oc.aspect = G.camera.aspect; oc.near = 0.05; oc.far = 2000; oc.updateProjectionMatrix();
  const tg = lastSt?.tg ? new THREE.Vector3(...lastSt.tg) : G.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(10).add(G.camera.position);
  controls.target.copy(tg); oc.lookAt(tg); controls.update();
}
function applyOrbit() { G.camera.position.copy(oc.position); G.camera.quaternion.copy(oc.quaternion); G.camera.fov = oc.fov; G.camera.updateProjectionMatrix(); G.camera.updateMatrixWorld(true); }

// ---- onion skin: N frames before and after, the selected character only (layer 3), faded flat silhouettes drawn over the frame ----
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

// ---- light mode: lod-2 geometry where a recorded model.glb has one ----
async function setLod(on) {
  for (const g of GLBS) {
    if (!/\/model\.glb(\?|$)/.test(g.url)) continue;
    if (g.lod === undefined) { try { g.lod = await loadRaw(g.url.replace(/model\.glb/, 'lod-2.glb')); } catch { g.lod = null; } }
    if (!g.lod) continue; const by = {}; g.lod.traverse(o => { if (o.isMesh) by[meshKey(o)] = o.geometry; });
    g.root.traverse(o => { if (!o.isMesh) return; if (!o.userData.spFull) o.userData.spFull = o.geometry; const lg = by[meshKey(o)]; o.geometry = on && lg ? lg : o.userData.spFull; });
  }
}
// ---- hero vehicles that passed their tester: geometry swap by mesh name when the car already carries a GLB of that asset, else the model replaces the previs body ----
function attachHero(g, model) {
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
  S.dirty = true; return { kind, glb, cars: n };
}
async function hero(list) {   // list: [{ kind, glb, cars: [car index] }]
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
  S.dirty = true; return out;
}


const FROZEN = [];
function unfreeze() { for (const o of FROZEN) delete o.updateMatrixWorld; FROZEN.length = 0; }
const noUpdate = function () {};
function freezeStatic(f0, f1) {
  unfreeze();
  const nodes = []; G.scene.traverse(o => nodes.push(o));
  const n = nodes.length, first = new Float64Array(n * 16), moved = new Uint8Array(n);
  const samples = []; for (let f = f0; f < f1; f += 4) samples.push(f); samples.push(f1 - 1);
  samples.forEach((f, si) => {
    const st = G.setState(f); window.WFRAME = f; WR(f / S.fps, st);
    let i = 0; G.scene.traverse(o => { if (i >= n) return; const e = o.matrixWorld.elements, k = i * 16; if (!si) { for (let j = 0; j < 16; j++) first[k + j] = e[j]; } else if (!moved[i]) { for (let j = 0; j < 16; j++) if (e[j] !== first[k + j]) { moved[i] = 1; break; } } i++; });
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
  const o = THREE.Raycaster.prototype.intersectObjects, cache = new Map();
  THREE.Raycaster.prototype.intersectObjects = function (objs, rec, out) {
    const d = this.ray.direction;
    if (rec !== true || out || d.x !== 0 || d.y !== -1 || d.z !== 0 || this.far !== 400 || this.near !== 0) return o.call(this, objs, rec, out);
    const p = this.ray.origin, key = p.x + ',' + p.y + ',' + p.z + ',' + objs.length;
    let h = cache.get(key); if (!h) { h = o.call(this, objs, rec); cache.set(key, h); }
    return h.slice();
  };
}
// ---- the frame step and the clock ----
let frames = 0, fpsT = 0, msAcc = 0;
function draw(x) {
  const t0 = performance.now();
  const st = G.setState(x); lastSt = st; applyHide();
  if (S.resetOrbit) { orbitFromShot(); S.resetOrbit = false; }
  if (S.cam === 'orbit') applyOrbit();
  window.WFRAME = Math.round(x); WR(x / S.fps, st);
  if (S.onion.on) ghosts(x);
  const A = window.WORLDINFO?.asserts; if (A && A.length > 500) A.length = 0;   // the scene's camera-inside log grows in orbit mode; the player never reads it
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

// ---- API for shot-player.js ----
SP.api = {
  info: () => ({ chars: Object.keys(CHARS), extras: EXTRAS.length, cars: CARS.length, glbs: GLBS.map(g => g.url.replace(/^.*\/production\//, 'production/')), w: R.domElement.width, h: R.domElement.height, pixelRatio: R.getPixelRatio() }),
  setShot(f0, f1, fps) { S.f0 = f0; S.f1 = f1; S.fps = fps || 30; if (S.frozen !== f0 + '-' + f1 && new URLSearchParams(location.search).get('nofreeze') !== '1') { S.frozen = f0 + '-' + f1; SP.frozen = freezeStatic(f0, f1); } S.x = f0; S.dirty = true; if (S.cam === 'orbit') S.resetOrbit = true; },
  seek(x) { S.x = Math.max(S.f0, Math.min(S.f1 - 1, x)); S.dirty = true; },
  step(d) { S.playing = false; this.seek(Math.round(S.x) + d); },
  play(on) { S.playing = on; if (on && S.x >= S.f1 - 1.01) S.x = S.f0; tick.t = performance.now(); },
  speed(s) { S.speed = s; },
  loop(on) { S.loop = on; },
  hide(key, on) { if (on) S.hidden.add(key); else S.hidden.delete(key); S.dirty = true; },
  cam(mode) { S.cam = mode; controls.enabled = mode === 'orbit'; if (mode === 'orbit') S.resetOrbit = true; S.dirty = true; },
  resetCam() { if (S.cam === 'orbit') S.resetOrbit = true; S.dirty = true; },
  onion(o) { Object.assign(S.onion, o); S.dirty = true; },
  async light(on) { S.light = on; await setLod(on); S.dirty = true; },
  hero, heroPick,
  get state() { return { ...S, hidden: [...S.hidden] }; },
};

// ---- load the scene ----
try {
  if (!window.SP_SCENE) throw new Error('no scene: shot-frame.html#scene=<scene folder url>');
  await import(new URL('scene.js', window.SP_SCENE).href);
  if (!window.READY || !window.DBG || !window.WORLD_RENDER || !R) throw new Error('the scene did not expose DBG / WORLD_RENDER / READY, or has no post chain');
  G = window.DBG; WR = window.WORLD_RENDER; R.setPixelRatio(1);   // pixel ratio capped at 1: the film's own 480x854 buffer
  document.documentElement.style.setProperty('--ar', `${R.domElement.width}/${R.domElement.height}`);
  oc = new THREE.PerspectiveCamera(); controls = new OrbitControls(oc, R.domElement); controls.enableDamping = true; controls.enabled = false;
  controls.addEventListener('change', () => { S.dirty = true; });
  SP.R = R; SP.G = G; collect(); await setLod(true); cacheDownRays();
  await R.compileAsync?.(G.scene, G.camera);
  SP.ready = true; requestAnimationFrame(tick);
} catch (e) { SP.error = String(e && e.stack || e); console.error(e); }
