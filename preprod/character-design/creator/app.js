import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makePost } from '/core/three/post.js';
import { makeToon } from '../engine/toon.js';
import { dressStudio } from '../engine/studio.js';
import { makeLook } from '../../world/engine/look.js';
import { makeLight } from '../../world/engine/light.js';
import { makeCamera } from '../../world/engine/camera.js';
import { makeDresser } from '../engine/dress.js';
import { resolveRules } from '../engine/resolve.js';
import { makePlayer } from '../engine/player.js';
import { actorsOf, actorActing } from '../engine/actors.js';
import { hold } from '../engine/hold.js';
import * as KIT from '../../world/kit/craft/index.js';
import * as M from './model.js';
import { pickFilm } from './picker.js';

THREE.Cache.enabled = true;   // dress() loads the face textures on every rebuild: keep the decoded images instead of fetching them again
// ---- data: every option of every layer comes from these files (creator/layers.json names the source of each layer) ----
const $ = id => document.getElementById(id), json = u => fetch(new URL(u, import.meta.url)).then(r => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); });
const FILM = await pickFilm(), FQ = FILM.id ? `?film=${encodeURIComponent(FILM.id)}` : '';   // the film whose casts load first (?film=<id>); id null = core only
const STYLE = Object.fromEntries(await Promise.all(['body', 'face', 'look', 'camera', 'audio', 'acting', 'palette', 'clearance', 'wear', 'gait', 'skin', 'layering'].map(async n => [n, await json(`../style/${n}.json`)])));
const EXPRESSIONS = await json('../style/expressions.json'), LAYERS = await json('./layers.json');
M.useHatRules(LAYERS, STYLE.layering);   // hats carry their hat-chop params when the user picks them (model.js setPart)
const RL = resolveRules(STYLE, 'look').params, RA = resolveRules(STYLE, 'acting').params;
const IDX = await (await fetch(`/creator-api/index${FQ}`)).json(), PARTS = IDX.parts, BYKIND = M.partsByKind(PARTS), COLORS = Object.keys(STYLE.palette.colors).sort();
const D = { STYLE, EXPRESSIONS, IDX }, opts = (L, cast) => M.layerOptions(L, D, cast);
const Q = new URLSearchParams(location.search), POSE = await json(`../shots/${Q.get('pose') || 'idle-archetype-adult'}.json`);
const actor = actorsOf(POSE)[0], POSE_MARKS = (await json(`../${POSE.voice}`)).marks, AT = +(Q.get('at') || RL.studio.defaultAtS);
const cache = new Map(), read = f => { if (!cache.has(f)) cache.set(f, json(IDX.url[f] || `../${f}`)); return cache.get(f); };

// ---- stage: the film's own studio (makeLook post chain, makeLight, dressStudio), an orbit camera ----
const FLAG = 'bare'; if (Q.has(FLAG)) document.body.classList.add(FLAG);   // ?bare: stage only, for side-by-side checks with the film page
const stage = $('stage'), SC = { distanceBody: 4.6, heightShare: 0.5, liftBody: 0.08, fovDeg: 30, aperture: 0.2, maxCoc: 2 };   // main.js SHEET_CAMERA
const look = makeLook(stage.clientWidth, stage.clientHeight), { scene, cam, post, renderer } = look; stage.prepend(renderer.domElement);
const STAGE = POSE.stage, spec0 = await json(`../../world/places/${STAGE.place || 'orchard'}/spec.json`), spec = structuredClone(spec0);
spec.timeOfDay = { ...spec0.timeOfDay, dawn: STAGE.lightOffWindow, sun: STAGE.lightOffWindow, disc: STAGE.lightOffWindow, sunDir: STAGE.sunDirection, exposure: STAGE.exposure };
spec.practicals = spec0.practicals.map(p => ({ ...p, fade: STAGE.lightOffWindow })); spec.camera.shadowClose = STAGE.shadowClose;
const light = makeLight(look, spec, { hero: new THREE.Vector3(...STAGE.heroHead), camAt: makeCamera(spec0).camAt, dur: STAGE.lightDurationS });
const { toon, inked, KEY } = makeToon(RL); KEY.value.copy(light.SUN_DIR);
dressStudio(THREE, { scene, light, SD: { ...RL.studio, floorM: 400 } });
const podium = new THREE.Group(), ring = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.012, 8, 96), new THREE.MeshBasicMaterial({ color: 0xffcf3f })); ring.rotation.x = Math.PI / 2; podium.add(ring); scene.add(podium);
// jolly: the pivot of the fun reactions (hop, squash, tilt, spin) at the figure's feet; world: the dressed figure (mirror flips it)
const jolly = new THREE.Group(), inner = new THREE.Group(), world = new THREE.Group(); jolly.add(inner); inner.add(world); scene.add(jolly);
light.addPracticals(); light.addKey(); light.addLights(); light.addBounce(); look.finalizeAO(); post.dof.aoAmt = RL.ao.studio;
// fps (Kai 12/12 "tụt fps kinh lắm" when switching moves): a second copy of the film's post chain at 1x instead of the film's 2x supersampling.
// The Creator draws with it while anything moves (a clip, an orbit); a still frame is drawn with the full 2x chain. Same passes, same values, a quarter of the pixels.
const MOTION = { ssaa: 1, ao: true, aoRadius: .35, aoAmt: .8 };   // look.js makePost options, at ssaa 1
const postM = makePost(renderer, scene, cam, stage.clientWidth, stage.clientHeight, MOTION), atmos = post.composer.passes[1];
postM.composer.insertPass(new ShaderPass(atmos.material), 1);   // the atmosphere pass shares its uniforms with the film chain; only its depth texture is swapped per frame
{ const ao = postM.dof.ao, orig = ao.render.bind(ao), hid = []; scene.traverse(o => { const m = o.material; if (m && !Array.isArray(m) && (o.isSprite || m.transparent || m.alphaTest > 0 || m.transmission > 0)) hid.push(o); });
  ao.render = (...a) => { const v = hid.map(o => o.visible); hid.forEach(o => { o.visible = false; }); orig(...a); hid.forEach((o, i) => { o.visible = v[i]; }); }; }   // look.js finalizeAO: what the AO pass must not see
const syncMotion = () => { const a = post.dof, b = postM.dof; b.focus = a.focus; b.aper = a.aper; b.maxCoc = a.maxCoc; b.aoAmt = a.aoAmt;
  for (const k of ['strength', 'radius', 'threshold']) postM.bloom[k] = post.bloom[k]; for (const [k, u] of Object.entries(post.vig.uniforms)) if (k !== 'tDiffuse') postM.vig.uniforms[k].value = u.value; };
const controls = new OrbitControls(cam, renderer.domElement); controls.enableDamping = true; controls.minDistance = 1.2; controls.maxDistance = 12; controls.maxPolarAngle = Math.PI * 0.55;
const focus = new THREE.Vector3();
// light drag render (Kai 12/12 "2. A", AC v4 G25): while a slider is held the preview draws the scene straight to the screen, without the
// film's post chain (AO, depth of field, atmosphere, grade); the full film look returns on release and on every other change
let dragging = false;
// G25 fps (Kai 12/12): the page holds the display's refresh rate while orbiting or playing a clip. Measured first, then adaptive: only when the
// last second of moving frames ran under 92% of the refresh does it switch to lite frames (no DoF gather); full quality returns 150 ms after the motion stops.
let refresh = 60, moveUntil = 0, slow = false, wasLite = false, wasMoving = false; const nowMs = () => performance.now();
const EXT = { tick: null, active: false, locked: false, focus: null, redraw: () => {} };   // motion.js (Chuyển động previs): its per-frame tick, 'a motion plays', the point the depth of field focuses on
const moving = () => !!play || !!react || EXT.active || nowMs() < moveUntil,   // react = the 0.7 s bounce after a click: drawn with the light motion chain like any other motion, full quality again on the frame it stops
      liteNow = () => slow && moving();
async function detectRefresh() {   // median rAF interval over ~1 s, snapped to the usual rates
  while (building || dirty > 0 || play) await new Promise(r => setTimeout(r, 200));
  const d = []; let last = 0; await new Promise(res => { const f = t => { if (last) d.push(t - last); last = t; d.length < 60 ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f); });
  d.sort((a, b) => a - b); const hz = 1000 / d[d.length >> 1], R = [60, 75, 90, 100, 120, 144, 165, 240]; refresh = R.reduce((a, b) => Math.abs(b - hz) < Math.abs(a - hz) ? b : a); window.REFRESH = refresh;
}
function setDragging(on) { if (dragging === on) return; dragging = on; renderer.shadowMap.autoUpdate = !on; renderer.shadowMap.needsUpdate = !on;   // light: the shadow map keeps its last frame while held
  $('stage').classList.toggle('drag', on); dirty = 2; }
// perf: a shader program is freed when the last figure using it is disposed, so every change compiled the same 5 programs again (60-100 ms of
// getProgramInfoLog a click). The Creator keeps every program it has compiled: the next figure finds it in three.js's cache.
const PIN = 1e6; let pinned = 0;
const pinPrograms = () => { const ps = renderer.info.programs; if (!ps || ps.length === pinned) return; for (const pr of ps) if (!pr.pinnedByCreator) { pr.usedTimes += PIN; pr.pinnedByCreator = true; } pinned = ps.length; };
function draw() {
  if (dragging) { cam.fov = SC.fovDeg; cam.updateProjectionMatrix(); renderer.setRenderTarget(null); renderer.render(scene, cam); return; }
  cam.fov = SC.fovDeg; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  light.update(STAGE.lightAtS ?? AT, { pos: cam.position, tg: controls.target, fov: cam.fov });
  const dist = EXT.focus ? cam.position.distanceTo(EXT.focus) : fig ? cam.position.distanceTo(fig.rig.J.headCenter.getWorldPosition(focus)) : 4;
  const lite = liteNow(); post.dof.focus = dist; post.dof.aper = SC.aperture; post.dof.maxCoc = lite ? 0 : SC.maxCoc;   // G25: lite = no depth-of-field gather (the 96-tap pass, 9 of 13 ms) while moving on a screen that cannot hold its refresh rate (maxCoc < .5 skips the 96-tap gather) light.afterCamera({ focus: dist, aper: SC.aperture });
  scene.updateMatrixWorld(); pinPrograms();
  if (moving()) { syncMotion(); atmos.uniforms.tDepth.value = postM.dof.rt.depthTexture; postM.composer.render(); atmos.uniforms.tDepth.value = post.dof.rt.depthTexture; }
  else post.composer.render();
}
// G10: while a travelling clip plays the camera eases to a 3/4 view of the walk so the leg swing reads, then returns; a drag by the user takes the camera over
const camAim = { goal: null, back: null, free: false, begin(dir) {
  const o = [cam.position.x - controls.target.x, cam.position.z - controls.target.z], az = Math.atan2(o[0], o[1]), ax = Math.atan2(dir[0], dir[1]);
  let best = null; for (const k of [1, -1, 3, -3]) { let g = ax + k * Math.PI / 4, d = Math.atan2(Math.sin(g - az), Math.cos(g - az)); if (best === null || Math.abs(d) < Math.abs(best.d)) best = { g, d }; }
  if (!this.free && this.back === null) this.back = az; this.goal = this.free ? null : best.g; },
  end() { this.goal = this.free ? null : this.back; if (this.free) this.back = null; },
  step(dt) { if (this.goal === null) return; const o = [cam.position.x - controls.target.x, cam.position.z - controls.target.z], r = Math.hypot(o[0], o[1]), az = Math.atan2(o[0], o[1]);
    const d = Math.atan2(Math.sin(this.goal - az), Math.cos(this.goal - az)), k = 1 - Math.exp(-dt * 4), na = az + d * k;
    cam.position.x = controls.target.x + Math.sin(na) * r; cam.position.z = controls.target.z + Math.cos(na) * r; dirty = Math.max(dirty, 1);
    if (Math.abs(d) < 0.005) { if (!play?.inPlace) this.back = null; this.goal = null; } } };
controls.addEventListener('start', () => { camAim.free = true; camAim.goal = null; camAim.back = null; });   // the user's hand wins
const marks = new THREE.Group(); marks.visible = false; scene.add(marks);   // treadmill: faint stripes on the floor scroll against the walk at the clip's speed
const MARK_N = 7, MARK_GAP = 0.4, markMats = [];
for (let i = 0; i < MARK_N; i++) { const m = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); markMats.push(m); const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.003, 0.035), m); b.position.y = 0.006; marks.add(b); }
function stepMarks() { if (!marks.visible || !play?.inPlace) return; const [dx, dz] = play.dir, L = MARK_N * MARK_GAP, ang = Math.atan2(dx, dz), P = lastP || { x: 0, z: 0 }, off = -(P.x * dx + P.z * dz);   // stripes fixed on the ground: they slide past as the figure travels
  marks.position.set(P.x, 0, P.z); marks.rotation.y = ang;
  marks.children.forEach((b, i) => { let s = ((i * MARK_GAP + off) % L + L) % L - L / 2; b.position.z = s; markMats[i].opacity = 0.14 * Math.max(0, 1 - Math.abs(s) / (L / 2)); }); }
// the render loop draws only when something moved: a turn, a reaction, a playing clip, a new figure
let dirty = 2, react = null, play = null; const frameMs = [], loopMs = []; let lastFrame = 0, msText = '', fpsN = 0, fpsT = 0;   // fps: frames drawn in the last second, shown next to the build time so a lag shows as a number (Kai 12/12)   // loopMs: CPU time of each drawn frame, for the lag check
controls.addEventListener('change', () => { dirty = Math.max(dirty, 1); moveUntil = nowMs() + 150; });
renderer.setAnimationLoop(now => {
  if (lastFrame) frameMs.push(now - lastFrame); if (frameMs.length > 600) frameMs.shift(); lastFrame = now;
  controls.update(); camAim.step(Math.min(0.1, (now - (camAim.t || now)) / 1000)); camAim.t = now;
  if (react) stepReact(now);
  if (EXT.tick) EXT.tick(now);
  if (play && fig) stepPlay(now);
  if ((wasLite && !liteNow()) || (wasMoving && !moving())) dirty = Math.max(dirty, 2); wasLite = liteNow(); wasMoving = moving();   // the first frame after motion stops is a full-quality one
  if (dirty > 0 || react || play || EXT.active) { const t = performance.now(); dirty = Math.max(0, dirty - 1); draw(); bubbleFollow(); loopMs.push(performance.now() - t); if (loopMs.length > 300) loopMs.shift(); fpsN++; }
  if (now - fpsT > 1000) { const hz = fpsN * 1000 / (now - fpsT); if (fpsN > 5 && moving()) slow = hz < refresh * 0.92; if (fpsN > 5) $('ms').textContent = `${msText} · ${Math.round(hz)}/${refresh} fps`; else if (fpsT) $('ms').textContent = msText; fpsN = 0; fpsT = now; }
});
const frontView = () => {   // main.js studio camera, view=front, with its sheet fit
  const H = fig.rig.D.H, yaw = lastP?.yaw || 0, tg = new THREE.Vector3(lastP.x, H * SC.heightShare, lastP.z); let d = SC.distanceBody * H / fig.rig.D.refH;
  scene.updateMatrixWorld(true); const box = new THREE.Box3(); for (const m of [...fig.body.parts.meshes, ...fig.body.parts.loose]) box.expandByObject(m);
  const half = Math.tan(SC.fovDeg * Math.PI / 360), up = Math.max(box.max.y - tg.y, tg.y - box.min.y), side = Math.max(box.max.x - tg.x, tg.x - box.min.x, box.max.z - tg.z, tg.z - box.min.z);
  d = Math.max(d, 1.06 * (Math.max(up / half, side / (half * cam.aspect)) + side));
  controls.target.copy(tg); cam.position.copy(tg).add(new THREE.Vector3(Math.sin(yaw), SC.liftBody, Math.cos(yaw)).multiplyScalar(d)); controls.update(); draw();
};

// ---- state: one history of { cast, view }. cast = what export writes; view = preview layers the cast schema has no field for ----
const LS = FILM.id ? `why-toon-creator-v2:${FILM.id}` : 'why-toon-creator-v2', CASTS = Object.fromEntries(Object.entries(IDX.casts).map(([k, v]) => [k, { ...v, cast: JSON.parse(v.text) }]));
const GOLD = new Set(LAYERS.goldCasts), VIEW0 = { expression: null, hide: [], acting: null, prop: null, move: null, mirror: false };
const saved = Q.has('fresh') ? null : JSON.parse(localStorage.getItem(LS) || 'null');
let preset = saved?.preset || Q.get('cast') || LAYERS.defaultCast;
if (saved?.state?.view) saved.state.view = { ...saved.state.view, move: null, acting: null };   // opening never shows a clip pose: a clip plays only after a click
if (!saved?.state && !CASTS[preset]) preset = Object.keys(CASTS).find(k => !k.startsWith('creator/')) || Object.keys(CASTS)[0] || 'role:casual';   // a film without the default cast opens its own first character
const SH = M.makeHistory(saved?.state || { cast: CASTS[preset] ? M.clone(CASTS[preset].cast) : M.roleCast(IDX.roles.casual), view: { ...VIEW0 } });
const H = {   // the cast side of the history (test.mjs latency, ac7 rows read C.H.now as a cast)
  get now() { return SH.now.cast; }, get past() { return SH.past; }, get future() { return SH.future; },
  push: (c, label) => SH.push({ cast: c, view: SH.now.view }, label), undo: () => SH.undo(), redo: () => SH.redo(), reset: c => SH.reset({ cast: c, view: SH.now.view }),
};
const V = () => SH.now.view;
let tab = saved?.tab || 'body', sym = saved?.sym ?? true, morphState = { A: M.archetypes(STYLE)[0], B: M.archetypes(STYLE).at(-1), w: 0 }, pickSlot = null;
const persist = () => localStorage.setItem(LS, JSON.stringify({ state: SH.now, preset, tab, sym }));
const toast = (t, bad = false) => { const e = $('toast'); e.textContent = t; e.className = 'show' + (bad ? ' bad' : ''); clearTimeout(toast.t); toast.t = setTimeout(() => { e.className = ''; }, 1600); };
function commit(next, label, how = null) {
  if (EXT.locked) { toast('Đóng "Chuyển động previs" để sửa nhân vật', true); return false; }   // motion panel open: the stage shows the previs actor, an edit would be invisible
  if (next.blocked) toast(`Bị chặn: ${next.blocked}`, true);
  const st = { cast: next.cast ?? SH.now.cast, view: next.view ?? SH.now.view };
  if (M.exportText(st) === M.exportText(SH.now)) { ui(); return false; }
  SH.push(st, label); persist(); ui(); rebuild(SH.now); if (how) fun(how); return true;
}
const setView = (patch, label, how) => commit({ view: { ...V(), ...patch } }, label, how);

// ---- one figure, rebuilt by the film's own dress() on each change; latest change wins ----
const dressers = new Map();
const backstage = new THREE.Group(); backstage.visible = false; world.add(backstage);   // the dresser builds the next figure here, out of sight: built on the stage it showed half-built beside the old one, the ghost in Kai's 12/12 video
const dresserFor = hide => { const k = hide.slice().sort().join(','); if (!dressers.has(k)) dressers.set(k, makeDresser({ STYLE, EXPRESSIONS, rules: RL, toon, inked, scene: backstage,
  read: f => f === 'style/layering.json' ? Promise.resolve(M.layeringWithout(STYLE.layering, hide)) : read(f) })); return dressers.get(k); };
// perf: the shelf. Every dressed figure is kept, hidden backstage, keyed by its cast and hidden layers: undo, redo and a cast seen before come back
// with no dress. A figure is also dressed ahead while the pointer rests on a control (prewarm), so the click finds it ready. One dress runs at a time.
const FIGS = new Map(), FIG_KEEP = 12; let installing = null, dressQ = Promise.resolve();
const evict = () => { for (const [k, e] of FIGS) { if (FIGS.size <= FIG_KEEP) break; if (e === figEnt || e === installing) continue; FIGS.delete(k); e.dispose(); } };   // the oldest goes first
const dressShelf = (key, st) => { const run = dressQ.then(async () => { const hit = FIGS.get(key); if (hit) return hit;
  const before = new Set(backstage.children), f = await dresserFor(st.view.hide || [])(st.cast), ent = { fig: f, objs: backstage.children.filter(o => !before.has(o)), dispose: f.dispose };
  FIGS.set(key, ent); evict(); return ent; }); dressQ = run.catch(() => {}); return run; };
let figEnt = null, builtKey = null, figGait = null, home = null, lastP = null, framed = false, fx = 0, fz = 0, idleP = null, fig = null, building = null, queued = null, propAk = null, player = null; const timings = [], split = [];
// what each clip needs in its hands: socket names of a prop or vehicle (engine/player.js socketWorld); which creator prop has them, or none
const PSOCK = Object.fromEntries(await Promise.all(Object.entries(IDX.props).map(async ([id, p]) => [id, Object.keys((await read(p.file)).sockets || {})])));
const NEED = {};
await Promise.all([...IDX.acting, ...IDX.moves.filter(m => m.has).map(m => m.clip)].map(async f => {
  const names = new Set(), A = await read(f); (function w(o) { if (Array.isArray(o)) o.forEach(w); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (['handL', 'handR', 'footL', 'footR'].includes(k) && Array.isArray(v)) v.forEach(x => typeof x[1] === 'string' && names.add(x[1])); else w(v); } })(A);
  const n = [...names], prop = n.length ? Object.keys(PSOCK).find(id => n.every(x => PSOCK[id].includes(x))) || null : null;
  NEED[f] = { names: n, prop, hand: A.propHand ?? 'R', grip: A.propGrip, unfit: n.length > 0 && !prop };
}));
const WHY = 'cần xe, chưa có trong Creator';
const players = new Map();   // one player per clip and gait, kept across rebuilds (makePlayer parses every track)
async function playerFor(st, gait) {   // acting: a move's clip, the chosen acting file, or the pose's own idle
  const file = st.view.move?.clip || st.view.acting || POSE.acting, key = `${file}|${st.cast.gait || ''}`;
  if (players.has(key)) return players.get(key);
  const A = await read(file), marks = IDX.voiceOf[file] ? (await read(IDX.voiceOf[file])).marks : POSE_MARKS;
  const p = makePlayer(actorActing(A, actor), marks, RA, gait); if (!gait) players.set(key, p); return p;   // a gait player keeps a speed window across calls: a fresh one per figure, so a rebuild is the same frame
}
const idleOf0 = (st, gait) => playerFor({ cast: st.cast, view: { ...st.view, move: null, acting: null } }, gait);
const PROPS = new Map();   // prop id -> { spec, ak }, built once per page
async function propFor(st) {
  const nd = NEED[st.view.move?.clip || st.view.acting], id = nd?.prop || st.view.prop, p = id && IDX.props[id]; if (!p) return null;
  if (!PROPS.has(id)) { const spec = await read(p.file), mod = await import(new URL(`../${p.file.replace(/\.json$/, '.js')}`, import.meta.url)); PROPS.set(id, { spec, ak: mod.build(KIT, { toon, inked, spec }) }); }
  const { spec, ak } = PROPS.get(id);   // a prop is built once and kept: the AK's mesh takes ~4.5 s to build (Kai 12/12 "4583 ms ... ấn AK")
  return { spec, ak, grip: nd?.prop ? (nd.grip ?? p.grip) : p.grip, hand: nd?.prop ? nd.hand : 'R' };
}
async function rebuild(st, t0 = performance.now()) {
  if (st && !st.view) st = { cast: st, view: SH.now.view };   // C.rebuild(cast) from the tests
  if (building) { queued = { st, t0 }; return building; }
  building = (async () => {
    let next = null;
    const key = JSON.stringify([st.cast, st.view.hide || []]);
    if (fig && key === builtKey) { try {   // only the clip changed (a move, an acting file): keep the dressed figure, swap the player and the prop (no dress, no new shaders)
      const pl = await playerFor(st, figGait), pr = await propFor(st); for (const k of PROPS.values()) k.ak.parent?.remove(k.ak); propAk = null; player = pl;
      if (pr) { hold(fig.rig, pr.ak, pr.hand, pr.grip, pr.spec); propAk = pr.ak; }
      const P = pose(play ? play.t : AT); lastP = P; place(P, st.view); dirty = Math.max(dirty, 1);
      const ms = performance.now() - t0; timings.push(ms); split.push({ wait: 0, dress: 0, rest: ms, draw: 0 }); msText = `${ms.toFixed(0)} ms · ${fig.rig.D.H.toFixed(2)} m`; $('ms').textContent = msText;
    } catch (e) { badge([String(e.message || e)]); }
    building = null; if (queued) { const q = queued; queued = null; await rebuild(q.st, q.t0); } return; }
    try {
      const tD = performance.now(), had = FIGS.has(key); const ent = await dressShelf(key, st); installing = ent; FIGS.delete(key); FIGS.set(key, ent); next = ent.fig; const tD1 = performance.now(), pl = await playerFor(st, next.gait), pr = await propFor(st);
      const gait = next.gait; figGait = gait; builtKey = key; idleP = await idleOf0(st, gait); for (const k of PROPS.values()) k.ak.parent?.remove(k.ak); if (figEnt) for (const o of figEnt.objs) backstage.add(o); fig = next; next = null; figEnt = ent; for (const o of ent.objs) world.add(o); installing = null; evict(); player = pl; propAk = null; idleOf = () => playerFor({ cast: st.cast, view: { ...st.view, move: null, acting: null } }, gait);   // the kept prop leaves the old figure before it is disposed
      if (pr) { hold(fig.rig, pr.ak, pr.hand, pr.grip, pr.spec); propAk = pr.ak; }
      world.position.set(0, 0, 0); world.scale.x = 1; world.updateMatrixWorld(true);
      const P = pose(play ? play.t : AT); lastP = P; place(P, st.view);
      if (!framed) { fx = P.x; fz = P.z; home = { x: P.x, z: P.z }; const hh = fig.rig.D.H, c = new THREE.Vector3(0, hh * (stage.clientWidth < 600 ? 0.4 : 0.47), 0); controls.target.set(P.x, c.y, P.z); cam.position.set(P.x + hh * 0.35, c.y + hh * 0.1, P.z + hh * 3.1 / Math.min(1, cam.aspect * 1.2)); podium.scale.setScalar(hh / 3.2); framed = true; }
      const tW = performance.now(); draw(); split.push({ had, wait: tD - t0, dress: tD1 - tD, rest: tW - tD1, draw: performance.now() - tW });   // this draw is the frame that shows the new figure; the loop does not draw it again
      await new Promise(r => requestAnimationFrame(r));
      const ms = performance.now() - t0; timings.push(ms); msText = `${ms.toFixed(0)} ms · ${fig.rig.D.H.toFixed(2)} m`; $('ms').textContent = msText;
      idle(() => badge([]));
    } catch (e) { installing = null; badge([String(e.message || e)]); }
    building = null;
    if (queued) { const q = queued; queued = null; await rebuild(q.st, q.t0); } else setTimeout(warmRand, 300);
  })();
  return building;
}
const idle = fn => (window.requestIdleCallback || setTimeout)(fn);
let idleOf = null;
function pose(t) {
  let P; try { P = player.apply(t, fig.rig, propAk); }
  catch (e) {   // a clip that fails: say so, and pose the idle player at once so the figure is never half-posed
    toast(`Clip lỗi: ${String(e.message || e).slice(0, 60)}`, true); play = null; dirty = 2;
    if (!idleP || player === idleP) return lastP || { x: 0, z: 0, yaw: 0 }; player = idleP; propAk = null; return pose(AT);
  } fig.body.update(P); fig.body.setFace(V().expression || P.face, false); return P; }
function place(P, view) { const E = P;   // r3: no in-place strip, it stretched the stick legs back to the planted feet; the camera follows instead   // G10: a travelling clip plays in place, the figure stays on the podium (the root's travel is stripped, body bob and turn stay)
  podium.position.set(E.x, 0, E.z); jolly.position.set(E.x, 0, E.z); inner.position.set(-P.x, 0, -P.z); applyMirror(view);
  if (framed) { const dx = E.x - fx, dz = E.z - fz; if (dx || dz) { controls.target.x += dx; controls.target.z += dz; cam.position.x += dx; cam.position.z += dz; fx = E.x; fz = E.z; } } }   // the camera follows the figure, keeping its orbit offset
const applyMirror = view => { world.scale.x = view.mirror ? -1 : 1; world.position.x = view.mirror ? 2 * (lastP?.x || 0) : 0; };
const badge = extra => { const f = [...M.findings(STYLE, PARTS, H.now), ...extra]; const b = $('badge'); b.className = f.length ? 'bad' : 'ok'; b.textContent = f.length ? `✕ ${f[0]}` : '✓ SẴN SÀNG CHO PHIM'; b.title = f.join('\n'); };

// ---- playback (C21 acting, C25 moves): the clip loops; seek(t) runs every frame from 0 so secondary motion builds as in the film ----
function startPlay() { play = { t0: performance.now(), t: 0, dur: player?.dur || 3, pl: null }; camAim.free = false; analyse(); }
function analyse() {   // the clip may arrive after startPlay (a rebuild builds its player): look again whenever the player changes
  if (!fig || !play || play.pl === player) return; play.pl = player; play.inPlace = false; play.dur = player?.dur || play.dur;
  const dur = play.dur, n = Math.max(2, Math.round(dur * 15)), pts = []; try { for (let i = 0; i <= n; i++) { const P = player.apply(dur * i / n, fig.rig, propAk); pts.push([P.x, P.z]); } lastP = pose(0); } catch (e) { return; }
  play.t0 = performance.now();
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const dx = pts[pts.length - 1][0] - pts[0][0], dz = pts[pts.length - 1][1] - pts[0][1], span = Math.hypot(dx, dz);
  if (len > 1.0 && span > 0.5) { play.inPlace = true; play.speed = len / dur; play.dir = [dx / span, dz / span]; camAim.begin(play.dir); marks.visible = true; } else { camAim.end(); marks.visible = false; }   // G10: a gait that travels > 1 m is locomotion
  place(lastP, V());
}
function stepPlay(now) { analyse(); if (!play) return; play.dur = player.dur || play.dur; play.t = ((now - play.t0) / 1000) % play.dur; lastP = pose(play.t); if (play) { place(lastP, V()); stepMarks(); } }
function seekRun(t, fps = 30) { if (!fig) return; play = null; for (let i = 0; i <= Math.round(t * fps); i++) lastP = pose(i / fps); draw(); }
const stopPlay = () => { play = null; camAim.end(); marks.visible = false; if (fig) { lastP = pose(AT); place(lastP, V()); } dirty = 2; };

// ---- fun: the figure reacts to each change with a short move and a speech bubble (cheap: transforms only, no rebuild) ----
const MOVES = {   // name -> (u in 0..1) -> { y hop in body heights, sx/sy squash, rx tilt forward, ry turn, rz rock }
  hop: u => ({ y: 0.12 * Math.sin(Math.PI * u), sy: 1 + 0.08 * Math.sin(2 * Math.PI * u), sx: 1 - 0.05 * Math.sin(2 * Math.PI * u) }),
  tip: u => ({ rx: 0.12 * Math.sin(2 * Math.PI * u) * (1 - u) }),
  look: u => ({ rx: 0.2 * Math.sin(Math.PI * u) }),
  spin: u => ({ ry: 2 * Math.PI * (1 - (1 - u) ** 3), y: 0.05 * Math.sin(Math.PI * u) }),
  wiggle: u => ({ rz: 0.12 * Math.sin(6 * Math.PI * u) * (1 - u) }),
  stretch: u => ({ sy: 1 + 0.14 * Math.sin(Math.PI * u) * (1 - u), sx: 1 - 0.06 * Math.sin(Math.PI * u) }),
};
const FUN = {   // control -> reaction and bubble
  body: ['stretch', '💪', 'Dáng mới!'], part: ['hop', '✨', 'Đẹp chưa?'], headwear: ['tip', '🎩', 'Vừa đầu!'], shirt: ['look', '👀', 'Áo mới nè'], outerwear: ['look', '😎', 'Ngầu chưa'],
  pants: ['look', '👖', 'Vừa in'], feet: ['hop', '👟', 'Êm chân!'], hands: ['wiggle', '🖐️', 'Tay đây'], eyewear: ['tip', '🤓', 'Nhìn rõ hơn'], hair: ['wiggle', '💇', 'Tóc mới'],
  facialhair: ['wiggle', '🥸', 'Hmm...'], expression: ['hop', '😜', ''], skin: ['wiggle', '🩹', 'Ối!'], prop: ['hop', '🤲', 'Cầm chắc!'], colours: ['spin', '🎨', 'Màu đẹp!'],
  material: ['tip', '🔩', 'Sờ thử xem'], wear: ['wiggle', '🧹', 'Bụi quá...'], hide: ['tip', '🙈', 'Ẩn hiện!'], secondary: ['wiggle', '🌬️', 'Bay bay'], gait: ['stretch', '🚶', 'Đi thử nhé'],
  acting: ['hop', '🎬', 'Diễn!'], moves: ['hop', '🕺', ''], roles: ['spin', '🎭', 'Nhập vai!'], overlays: ['spin', '⭐', 'Ngôi sao phim!'], random: ['spin', '🎲', 'Bất ngờ chưa!'], undo: ['wiggle', '↩️', 'Quay lại'],
};
let funKey = null;
function fun(key) { const f = FUN[key] || FUN.part; bubble(f[1], f[2]); const go = () => { const g = FUN[funKey] || FUN.part; funKey = null; react = { m: MOVES[g[0]], t0: performance.now(), dur: g[0] === 'spin' ? 650 : 420 }; };
  if (!building) return go(); const wait = !funKey; funKey = key; if (wait) (async () => { while (building) await building; go(); })(); }   // the bounce waits for the rebuild: mid-swap it jerked (Kai 12/12)
function stepReact(now) {
  const u = Math.min(1, (now - react.t0) / react.dur), k = react.m(u), H = fig?.rig.D.H || 1.7;
  jolly.position.y = (k.y || 0) * H; jolly.scale.set(k.sx || 1, k.sy || 1, k.sx || 1); jolly.rotation.set(k.rx || 0, k.ry || 0, k.rz || 0);
  if (u >= 1) { react = null; jolly.position.y = 0; jolly.scale.set(1, 1, 1); jolly.rotation.set(0, 0, 0); dirty = 1; }
}
let bubbleT = 0;
function bubble(icon, text) { const b = $('bubble'); b.innerHTML = `<b>${icon}</b>${text}`; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); clearTimeout(bubbleT); bubbleT = setTimeout(() => b.classList.remove('pop'), 1300); bubbleFollow(); }
const headAt = () => { const p = fig.rig.J.headCenter.getWorldPosition(new THREE.Vector3()), up = p.clone().add(new THREE.Vector3(0, fig.rig.D.R, 0)), a = p.clone().project(cam), b = up.project(cam), W = stage.clientWidth, Hh = stage.clientHeight; return { x: (a.x + 1) / 2 * W, y: (1 - a.y) / 2 * Hh, r: Math.abs(b.y - a.y) / 2 * Hh }; };
function bubbleFollow() { const b = $('bubble'); if (!fig || !b.classList.contains('pop')) return; const h = headAt(); b.style.transform = `translate(${h.x + h.r * 1.4}px, ${h.y - h.r * 3.2}px)`; }

// ---- panel: rail tabs and layer sections, all from creator/layers.json; options from each layer's data ----
const nice = s => { const t = M.caps(String(s)).toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };
const ic = n => `<svg class="ic"><use href="#i-${n}"/></svg>`, TAB_IC = { body: 'user', face: 'smile', hair: 'scissors', headwear: 'hat', top: 'shirt', bottom: 'pants', hands: 'hand', finish: 'palette', motion: 'activity', roles: 'users' };
const openAdv = new Set(), adv = (key, title, html) => `<details class="adv" data-adv="${key}" ${openAdv.has(key) ? 'open' : ''}><summary>${ic('sliders')}${title}<span class="chev">${ic('chev')}</span></summary><div class="in">${html}</div></details>`;
const TABS = LAYERS.tabs, inTab = id => LAYERS.layers.filter(L => L.tab === id), lab = L => `<h3 data-for="${L.id}" title="${L.id} · ${L.source}"><em>${L.id}</em>${L.vi}<i>${L.source}</i></h3>`;
function rail() { $('rail').innerHTML = TABS.map((t, i) => `<button class="tab ${t.id === tab ? 'on' : ''}" data-tab="${t.id}" title="${t.vi} (phím ${i < 9 ? i + 1 : 0})"><b>${ic(TAB_IC[t.id] || 'user')}</b><span>${t.vi}</span><i>${inTab(t.id).map(L => L.id).join(' ')}</i></button>`).join(''); }
$('rail').onclick = e => { const t = e.target.closest('.tab'); if (t) { tab = t.dataset.tab; persist(); ui(); $('body').scrollTop = 0; } };
const slider = (id, c, label, glossTxt, L) => `<div class="sl ${c.set ? 'set' : ''}" data-id="${id}" data-layer="${L}"><div class="top"><label>${label}<i>${glossTxt}</i></label><input type="number" step="any" value="${+c.value.toFixed(4)}" title="${c.range[0]} đến ${c.range[1]} · ${c.unit.split(';')[0].slice(0, 60)}"></div>
 <input type="range" title="${c.range[0]} đến ${c.range[1]}" min="${c.range[0]}" max="${c.range[1]}" step="${(c.range[1] - c.range[0]) / 400}" value="${c.value}"><div class="rg"><span>${c.range[0]}</span><span>${c.unit.split(';')[0].slice(0, 34)}</span><span>${c.range[1]}</span></div><div class="why"></div></div>`;
const chip = (L, act, val, label, on, extra = '') => `<button ${/disabled/.test(extra) ? extra.replace(/^nofile\s*/, '') : ''} class="chip ${on ? 'on' : ''} ${/disabled/.test(extra) ? 'nofile' : extra}" data-layer="${L.id}" data-act="${act}" data-v="${val}">${label}</button>`;
const C = {
  body(L, cast) {
    const arch = M.archetypes(STYLE), o = sel => arch.map(a => `<option ${a === sel ? 'selected' : ''}>${a}</option>`).join('');
    return `<div class="morph"><div class="slot">Pha trộn dáng<span>kéo để trộn hai dáng gốc</span></div>
      <div style="display:flex;gap:6px;align-items:center;margin:6px 0"><select id="mA">${o(morphState.A)}</select><input id="mW" type="range" min="0" max="1" step="0.01" value="${morphState.w}" style="flex:1;accent-color:#ff5b7f"><select id="mB">${o(morphState.B)}</select></div>
      <div class="slot">${nice(morphState.A)} ${(100 - morphState.w * 100).toFixed(0)}% · ${nice(morphState.B)} ${(morphState.w * 100).toFixed(0)}%<span id="mnote"></span></div></div>
      <div class="cards">${opts(L).map(a => `<div class="card ${cast.archetype === a.value ? 'on' : ''}" tabindex="0" role="button" data-layer="${L.id}" data-act="arch" data-v="${a.value}">${nice(a.value)}<small>${a.label}</small></div>`).join('')}</div>
      ${adv('body', 'Nâng cao: chỉnh từng số đo', M.BODY_GROUPS.map(g => `<div class="sub">${M.GLOSS[g] || g}</div>${M.bodyControls(STYLE, cast).filter(c => c.group === g).map(c => slider(`body:${g}:${c.name}`, c, M.GLOSS[c.name] || nice(c.name), nice(c.name), L.id)).join('')}`).join(''))}`;
  },
  part(L, cast) {
    const kind = L.kind, ref = cast[kind], part = ref && PARTS[`${kind}/${ref.part}`], sizes = M.sizeControls(PARTS, cast, kind);
    return `<div class="cards">${M.REQUIRED_KINDS.includes(kind) ? '' : `<div class="card none ${ref ? '' : 'on'}" data-layer="${L.id}" data-act="part" data-k="${kind}" data-v="" tabindex="0" role="button" title="Bỏ ra, không mặc">Không</div>`}
      ${opts(L).map(o => `<div class="card ${ref?.part === o.value ? 'on' : ''}" tabindex="0" role="button" title="${Object.keys(PARTS[`${kind}/${o.value}`].slots || {}).length} ô màu · ${Object.keys(PARTS[`${kind}/${o.value}`].sizes || {}).length} cỡ chỉnh được" data-layer="${L.id}" data-act="part" data-k="${kind}" data-v="${o.value}">${nice(o.value)}</div>`).join('')}</div>
      ${part ? `${M.wornKinds(cast).includes(kind) && Object.keys(part.slots || {}).length ? `<div class="sub">Màu: bấm một ô để đổi, hoặc dùng tab Màu, chất liệu</div>${slotRows(cast, kind)}` : ''}${sizes.length ? adv(`size:${kind}`, 'Nâng cao: kích thước', sizes.map(c => slider(`size:${kind}:${c.name}`, c, nice(c.name), M.mirrorOf(c.name, sizes.map(s => s.name)) ? '⇄ đôi' : '', L.id)).join('')) : ''}` : ''}`;
  },
  expression(L) { return `<div class="chips">${chip(L, 'view', 'expression:', 'Theo diễn xuất', !V().expression)}${opts(L).map(o => chip(L, 'view', `expression:${o.value}`, `${o.value} ${o.label}`, V().expression === o.value)).join('')}</div>`; },
  skin(L, cast) { const on = new Set((cast.skin || []).map(m => m.kind)); return `<div class="chips">${opts(L).map(o => chip(L, 'skin', o.value, o.label, on.has(o.value))).join('')}</div>`; },
  prop(L) { return `<div class="cards">${`<div class="card none ${V().prop ? '' : 'on'}" data-layer="${L.id}" data-act="view" data-v="prop:" tabindex="0" role="button">Không<small>tay không</small></div>`}${opts(L).map(o => `<div class="card ${V().prop === o.value ? 'on' : ''}" tabindex="0" role="button" data-layer="${L.id}" data-act="view" data-v="prop:${o.value}">${nice(o.value)}<small>${o.label}</small></div>`).join('')}</div>`; },
  colours(L, cast) { return M.wornKinds(cast).map(k => slotRows(cast, k, L)).join('') || '<div class="slot">Không có ô màu</div>'; },
  material(L, cast) { const ramps = opts(L); return M.wornKinds(cast).map(k => `<div class="row"><span>${M.GLOSS[k] || k}</span>${chip(L, 'mat', `${k}:`, 'mặc định', !cast[k].params?.material)}${ramps.map(r => chip(L, 'mat', `${k}:${r.value}`, r.label, cast[k].params?.material === r.value)).join('')}</div>`).join(''); },
  wear(L, cast) { const w = cast.wear; return `<div class="chips">${chip(L, 'wear', '', 'không', !w)}${opts(L).map(o => chip(L, 'wear', o.value, o.label, w?.state === o.value)).join('')}</div>
      ${w ? slider('wear:amount', { value: w.amount ?? 1, range: [0, 2], unit: 'mức', set: 'amount' in w }, 'Mức độ', 'amount', L.id) : ''}`; },
  hide(L) { return `<div class="chips">${opts(L).map(o => chip(L, 'hide', o.value, `${V().hide.includes(o.value) ? '○' : '●'} ${o.label}`, !V().hide.includes(o.value))).join('')}</div><div class="slot">● đang che · ○ tắt để xem bên dưới (chỉ xem trước)</div>`; },
  secondary(L, cast) { const k = opts(L, cast), all = opts(L);
    return k.length ? `<div class="chips">${k.map(o => chip(L, 'sec', o.value, `${cast[o.value].params?.secondary === null ? '○ tắt' : '● bật'} ${M.GLOSS[o.value] || o.value}`, cast[o.value].params?.secondary !== null)).join('')}</div><div class="slot">Thấy rõ khi nhân vật chạy: bấm một động tác</div>`
      : `<div class="slot">Chưa mặc đồ có chuyển động phụ. Mặc thử:</div><div class="chips">${all.map(o => chip(L, 'wearpart', o.value, o.value, false)).join('')}</div>`; },
  moves(L) { const o = opts(L), by = {}; for (const m of o) (by[m.role || 'chung'] ||= []).push(m);
    return Object.entries(by).map(([r, ms]) => `<div class="sub">${r === 'chung' ? 'Chung' : r}</div><div class="chips">${ms.map(m => chip(L, 'move', m.value, `${m.has ? '▶' : '◌'} ${m.label}`, V().move?.id === m.value, m.has ? (NEED[m.clip]?.unfit ? `disabled title="${WHY}"` : '') : 'nofile')).join('')}</div>`).join('') + `<div class="slot">◌ = clip chưa có</div>`; },
  gait(L, cast) { return `<div class="chips">${chip(L, 'gait', '', 'như clip', !cast.gait)}${opts(L).map(o => chip(L, 'gait', o.value, o.label, cast.gait === o.value)).join('')}</div>`; },
  acting(L) { return `<div class="chips">${chip(L, 'acting', '', 'đứng yên', !V().acting)}${opts(L).map(o => chip(L, 'acting', o.value, o.label, V().acting === o.value, NEED[o.value]?.unfit ? `disabled title="${WHY}"` : '')).join('')}</div>`; },
  roles(L) { return `<div class="chips">${opts(L).map(o => chip(L, 'role', o.value, o.label, preset === 'role:' + o.value)).join('')}</div>`; },
  overlays(L) { return `<div class="chips">${opts(L).map(o => chip(L, 'overlay', o.value, o.label, preset === 'overlay:' + o.value)).join('')}</div>`; },
  files(L) { return `<div class="chips">${['undo', 'redo', 'rand', 'mirror', 'export'].map(a => `<button class="chip" data-layer="${L.id}" data-act="action" data-v="${a}">${$(a).firstChild.textContent}</button>`).join('')}</div>
      <div class="sub">Mở lại cast đã xuất</div><div class="chips">${opts(L).map(o => chip(L, 'load', o.value, o.label.replace('creator/', ''), preset === o.value)).join('') || '<span class="slot">chưa có</span>'}</div>`; },
};
function slotRows(cast, kind, L = { id: 'C16' }) {
  const ref = cast[kind], part = PARTS[`${kind}/${ref.part}`];
  return Object.entries(part.slots || {}).filter(([, v]) => typeof v === 'string' && !v.startsWith('=')).map(([s, def]) => { const cur = ref.slots?.[s] ?? def, k = `${kind}.${s}`, open = pickSlot === k;
    return `<div class="srow ${open ? 'open' : ''}" tabindex="0" role="button" data-layer="${L.id}" data-act="pick" data-v="${k}"><span class="dot" style="background:${STYLE.palette.colors[cur]?.value || '#888'}"></span>${M.GLOSS[kind] || kind} · ${s}<span>${cur}</span></div>
      ${open ? `<div class="sw" data-k="${kind}" data-slot="${s}">${COLORS.map(c => `<button class="${c === cur ? 'on' : ''}" data-layer="${L.id}" data-c="${c}" title="${c}" aria-label="${c}" style="background:${STYLE.palette.colors[c].value}"></button>`).join('')}</div>` : ''}`; }).join('');
}
function panel() {
  const t = TABS.find(x => x.id === tab) || TABS[0], cast = H.now;
  $('tabname').innerHTML = `${ic(TAB_IC[t.id] || 'user')}${t.vi}<i>${inTab(t.id).map(L => L.id).join(' · ')}</i>`;
  $('body').innerHTML = inTab(t.id).map(L => `<section class="sec" data-layer="${L.id}">${lab(L)}${C[L.control](L, cast)}</section>`).join('');
}
function presets() {
  const role = LAYERS.layers.find(L => L.control === 'roles'), ov = LAYERS.layers.find(L => L.control === 'overlays');
  $('presets').innerHTML = `<span class="lbl" data-for="${role.id}" title="${role.id}">${role.vi}</span>` + opts(role).map(o => chip(role, 'role', o.value, o.label, preset === 'role:' + o.value, 'role')).join('')
    + `<span class="lbl" data-for="${ov.id}" title="${ov.id}">${ov.vi}</span>` + opts(ov).map(o => chip(ov, 'overlay', o.value, o.label, preset === 'overlay:' + o.value, 'role')).join('')
    + `<span class="lbl">Cast mẫu</span>` + Object.keys(CASTS).filter(k => !k.startsWith('archetype') && !k.startsWith('test') && !k.startsWith('creator/')).sort((a, b) => GOLD.has(b) - GOLD.has(a)).map(k => `<button class="chip ${k === preset ? 'on' : ''} ${GOLD.has(k) ? 'gold' : ''}" data-act="cast" data-v="${k}">${k}</button>`).join('');
}
function hist() { $('hist').innerHTML = `Lịch sử <b>${SH.past.length}</b> bước` + (SH.past.length ? ` · gần nhất: ${SH.past.at(-1).label}` : ''); $('undo').disabled = !SH.past.length; $('redo').disabled = !SH.future.length; }
function ui() { const F = LAYERS.layers.find(L => L.bar); $('barlbl').dataset.for = F.id; $('barlbl').textContent = `${F.id} ${F.vi}`; rail(); panel(); presets(); hist(); $('name').textContent = (H.now.name || H.now.id).split('(')[0].trim(); $('sub').textContent = `${nice(H.now.archetype)} · ${H.now.id}`; $('sym').classList.toggle('on', sym); $('mirror').classList.toggle('on', !!V().mirror); }

// ---- layout: both sidebars drag to resize (double-click resets), collapse, and a light/dark theme. UI only: the width lives in CSS variables;
// the 3D stage is resized ONCE (ResizeObserver, 120 ms after the width settles), never per frame. This file had no stage resize path, so resizeStage is it:
// renderer, camera, and the sizes of both post chains (the film chain at 2x, the moving chain at 1x).
let sizeW = stage.clientWidth, sizeH = stage.clientHeight;
function resizeStage() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h || (w === sizeW && h === sizeH)) return; sizeW = w; sizeH = h;
  renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix();
  for (const [P, s] of [[post, 2], [postM, 1]]) { const W = w * s, Hh = h * s, d = P.dof; P.composer.setSize(W, Hh); d.rt.setSize(W, Hh); d.rtC.setSize(W, Hh); d.gat.material.uniforms.res.value.set(W, Hh); d.ao?.setSize(W, Hh); }
  dirty = 2;
}
{
  let rt = 0; new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(resizeStage, 120); }).observe(stage);
  const app = $('app'), KEY = 'creator.layout.v1', DEF = { l: 176, r: 392 }, LIM = { l: [56, 280], r: [300, 640] };
  let S = { ...DEF, lc: false, rc: false, theme: 'dark' }; try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* keep defaults */ }
  const clamp = (k, v) => Math.round(Math.max(LIM[k][0], Math.min(LIM[k][1], v)));
  const apply = () => {
    app.style.setProperty('--lw', S.l + 'px'); app.style.setProperty('--rw', S.r + 'px');
    app.classList.toggle('lc', S.lc); app.classList.toggle('rc', S.rc); app.classList.toggle('nl', S.l < 120);
    document.documentElement.dataset.theme = S.theme; $('theme').firstChild.firstElementChild.setAttribute('href', S.theme === 'dark' ? '#i-sun' : '#i-moon');
    $('colL').setAttribute('aria-pressed', !S.lc); $('colR').setAttribute('aria-pressed', !S.rc);
  };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } };
  S.l = clamp('l', S.l); S.r = clamp('r', S.r); apply();
  for (const [id, k] of [['hl', 'l'], ['hr', 'r']]) {
    const h = $(id);
    h.addEventListener('pointerdown', e => { if (e.button) return; h.setPointerCapture(e.pointerId); h.classList.add('drag'); document.body.classList.add('sizing'); S[k === 'l' ? 'lc' : 'rc'] = false; e.preventDefault(); });
    h.addEventListener('pointermove', e => { if (!h.classList.contains('drag')) return; const R = app.getBoundingClientRect(), other = k === 'l' ? (S.rc ? 0 : S.r) : (S.lc ? 0 : S.l);
      S[k] = clamp(k, Math.min(k === 'l' ? e.clientX - R.left : R.right - e.clientX, R.width - other - 320)); apply(); });
    const end = () => { if (!h.classList.contains('drag')) return; h.classList.remove('drag'); document.body.classList.remove('sizing'); save(); };
    h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
    h.addEventListener('dblclick', () => { S[k] = DEF[k]; S[k === 'l' ? 'lc' : 'rc'] = false; apply(); save(); });
    h.addEventListener('keydown', e => { const d = { ArrowLeft: -16, ArrowRight: 16 }[e.key]; if (!d) return; S[k] = clamp(k, S[k] + (k === 'l' ? d : -d)); apply(); save(); e.preventDefault(); });
  }
  $('colL').onclick = () => { S.lc = !S.lc; apply(); save(); }; $('colR').onclick = () => { S.rc = !S.rc; apply(); save(); };
  $('theme').onclick = () => { S.theme = S.theme === 'dark' ? 'light' : 'dark'; apply(); save(); };
  $('body').addEventListener('toggle', e => { const k = e.target.dataset?.adv; if (k) e.target.open ? openAdv.add(k) : openAdv.delete(k); }, true);
  $('body').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.card,.srow')) { e.preventDefault(); e.target.click(); } });
}

// ---- clicks: one handler for every chip, card and swatch (panel and head) ----
// a gait or secondary change is only seen in motion: keep the playing clip, else start the walk in the SAME history step (G26: one undo undoes the click)
function motionView() { if (play) return null; const w = IDX.moves.find(m => m.id === LAYERS.motionPreview?.move && !m.role && m.has); return w ? { ...V(), move: { id: `*:${w.id}`, clip: w.clip }, acting: null } : null; }
function commitInMotion(next, label, how) { const view = motionView(), ok = commit(view ? { ...next, view } : next, label, how); if (ok && view) startPlay(); return ok; }
async function act(el) {
  const a = el.dataset.act, v = el.dataset.v ?? '', cast = H.now;
  el.classList.remove('boop'); void el.offsetWidth; el.classList.add('boop');
  if (a === 'arch') return commit(M.setArchetype(STYLE, cast, v), `dáng ${v}`, 'body');
  if (a === 'part') return commit(M.setPart(PARTS, cast, el.dataset.k, v || null), `${el.dataset.k} ${v || 'không'}`, el.dataset.k);
  if (a === 'pick') { pickSlot = pickSlot === v ? null : v; return ui(); }
  if (a === 'view') { const [k, x] = v.split(':'); return setView({ [k]: x || null }, `${k} ${x || 'không'}`, k); }
  if (a === 'skin') return commit(M.toggleSkin(STYLE.skin, cast, v), `da ${v}`, 'skin');
  if (a === 'mat') { const [k, r] = v.split(':'); return commit(M.setMaterial(STYLE.look, cast, k, r || null), `${k} ${r || 'mặc định'}`, 'material'); }
  if (a === 'wear') return commit(M.setWear(STYLE.wear, cast, v || null), `độ cũ ${v || 'không'}`, 'wear');
  if (a === 'hide') { const h = V().hide.includes(v) ? V().hide.filter(x => x !== v) : [...V().hide, v]; return setView({ hide: h }, `che ${v}`, 'hide'); }
  if (a === 'sec') return commitInMotion(M.setSecondary(PARTS, cast, v, cast[v].params?.secondary === null), `phụ ${v}`, 'secondary');
  if (a === 'wearpart') { const [k, id] = v.split('/'); return commit(M.setPart(PARTS, cast, k, id), `${k} ${id}`, k); }
  if (a === 'gait') return commitInMotion(M.setGait(STYLE.gait, cast, v || null), `dáng đi ${v || 'clip'}`, 'gait');
  if (a === 'acting') { if (v && NEED[v]?.unfit) return toast(WHY, true); const ok = setView({ acting: v || null, move: null }, `diễn ${v || 'yên'}`, 'acting'); v ? startPlay() : stopPlay(); return ok; }
  if (a === 'move') {
    const m = opts(LAYERS.layers.find(L => L.control === 'moves')).find(x => x.value === v);
    if (NEED[m.clip]?.unfit) return toast(WHY, true);
    if (!m.has) { toast(`clip chưa có · ${m.clip}`, true); bubble('🙈', 'clip chưa có'); return false; }
    const ok = setView({ move: { id: m.value, clip: m.clip }, acting: null }, `động tác ${m.label}`, 'moves'); startPlay(); return ok;
  }
  if (a === 'role') { const r = IDX.roles[v]; preset = `role:${r.id}`; return commit({ cast: M.roleCast(r) }, `vai ${r.id}`, 'roles'); }
  if (a === 'overlay') { const o = IDX.overlays[v]; preset = `overlay:${o.id}`; return commit({ cast: M.overlayCast(IDX.roles, o) }, `phim ${o.id}`, 'overlays'); }
  if (a === 'cast') { preset = v; return commit({ cast: M.clone(CASTS[v].cast) }, `cast ${v}`, 'roles'); }
  if (a === 'load') { preset = v; return commit({ cast: M.clone(CASTS[v].cast), view: { ...VIEW0, ...(IDX.views[v] || {}) } }, `mở ${v}`, 'roles'); }
  if (a === 'action') return actions[v]();
}
const onClick = e => {
  const sw = e.target.closest('.sw button');
  if (sw) { const p = sw.parentElement; return commit(M.setSlot(STYLE.palette, H.now, p.dataset.k, p.dataset.slot, sw.dataset.c), `${p.dataset.k}.${p.dataset.slot}`, 'colours'); }
  const el = e.target.closest('[data-act]'); if (el) act(el);
};
$('body').addEventListener('click', onClick); $('presets').addEventListener('click', onClick);
function predict(el) {   // the state a click on el would commit, with no side effect (the same model calls as act and onClick); null when unsure
  const a = el.dataset.act, v = el.dataset.v ?? '', cast = H.now; let n = null, hide = V().hide || [];
  try {
    if (el.matches('.sw button')) { const p = el.parentElement; n = M.setSlot(STYLE.palette, cast, p.dataset.k, p.dataset.slot, el.dataset.c); }
    else if (a === 'arch') n = M.setArchetype(STYLE, cast, v);
    else if (a === 'part') n = M.setPart(PARTS, cast, el.dataset.k, v || null);
    else if (a === 'skin') n = M.toggleSkin(STYLE.skin, cast, v);
    else if (a === 'mat') { const [k, r] = v.split(':'); n = M.setMaterial(STYLE.look, cast, k, r || null); }
    else if (a === 'wear') n = M.setWear(STYLE.wear, cast, v || null);
    else if (a === 'sec') n = M.setSecondary(PARTS, cast, v, cast[v].params?.secondary === null);
    else if (a === 'wearpart') { const [k, id] = v.split('/'); n = M.setPart(PARTS, cast, k, id); }
    else if (a === 'gait') n = M.setGait(STYLE.gait, cast, v || null);
    else if (a === 'role') n = { cast: M.roleCast(IDX.roles[v]) };
    else if (a === 'overlay') n = { cast: M.overlayCast(IDX.roles, IDX.overlays[v]) };
    else if (a === 'cast' || a === 'load') n = { cast: M.clone(CASTS[v].cast) };
    else if (a === 'hide') { hide = hide.includes(v) ? hide.filter(x => x !== v) : [...hide, v]; n = { cast }; }
  } catch { return null; }
  return !n || n.blocked ? null : { cast: n.cast ?? cast, view: { ...V(), hide } };
}
// a prewarmed figure is drawn once into a 1x1 target, so its meshes and textures are already on the GPU when the click shows it
const UPLOAD_RT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
function upload(ent) { const au = renderer.shadowMap.autoUpdate, keep = backstage.children.map(o => [o, o.visible]); renderer.shadowMap.autoUpdate = false; backstage.visible = true;
  for (const o of backstage.children) o.visible = ent.objs.includes(o); renderer.setRenderTarget(UPLOAD_RT); renderer.render(scene, cam); renderer.setRenderTarget(null);
  for (const [o, v] of keep) o.visible = v; backstage.visible = false; renderer.shadowMap.autoUpdate = au; }
const warmShelf = st => { const key = JSON.stringify([st.cast, st.view.hide || []]); if (FIGS.has(key)) return;
  idle(() => { if (!moving() && !dragging && !building) dressShelf(key, st).then(ent => idle(() => { if (!moving() && !dragging && !building && FIGS.get(key) === ent && ent !== figEnt) upload(ent); })).catch(() => {}); }); };
const warmRand = () => { if (moving() || dragging || building) return; try { warmShelf({ cast: M.randomRoleCast(STYLE, PARTS, seed + 1, IDX.roles, H.now), view: V() }); } catch {} };   // the next Ngẫu nhiên is known (seed + 1): dress it ahead
let warmT = 0;
const prewarm = e => { const el = e.target.closest?.('.sw button, [data-act]'); if (!el) return; clearTimeout(warmT);
  warmT = setTimeout(() => { if (moving() || dragging || building) return; const st = predict(el); if (st) warmShelf(st); }, 40); };
$('body').addEventListener('pointerover', prewarm); $('presets').addEventListener('pointerover', prewarm);

// ---- sliders: while dragging, a cheap proxy moves at 60 fps (no rebuild); the real dress() runs when the hand pauses or lets go ----
const edit = (id, v) => { const [k, a, b] = id.split(':');
  if (k === 'wear') return M.setWear(STYLE.wear, H.now, H.now.wear.state, v);
  return k === 'body' ? M.setBody(STYLE, H.now, a, b, v) : M.setSize(PARTS, H.now, a, b, v, { symmetry: sym }); };
let pending = null, pauseT = 0, drag0 = null;
const PAUSE_MS = 90;
function proxy(id, value) {   // body height and girth stretch the figure group at once; the dress() that follows replaces it
  const [k, g, name] = id.split(':'); if (k !== 'body' || g !== 'scales' || !drag0) return;
  const r = value / drag0.v; if (name === 'height') world.scale.y = r; else if (name === 'girth') world.scale.z = world.scale.x = (V().mirror ? -1 : 1) * r; dirty = 1;
}
$('body').addEventListener('input', e => {
  if (['mW', 'mA', 'mB'].includes(e.target.id)) {
    morphState = { A: $('mA').value, B: $('mB').value, w: +$('mW').value };
    const r = M.morph(STYLE, H.now, morphState.A, morphState.B, morphState.w); $('mnote').textContent = r.notes.length ? `⛔ ${r.notes.length} giữ ở biên` : '';
    pending = { r: { cast: r.cast }, label: `trộn ${morphState.w}` }; if (e.target.id === 'mW') { setDragging(true); rebuild({ cast: r.cast, view: V() }); } else { clearTimeout(pauseT); pauseT = setTimeout(() => rebuild({ cast: r.cast, view: V() }), PAUSE_MS); } return;
  }
  const sl = e.target.closest('.sl'); if (!sl) return;
  const t0 = performance.now(), id = sl.dataset.id, value = e.target.value;   // the input itself only moves the number and the proxy: no model work per frame
  if (e.target.type === 'range') sl.querySelector('input[type=number]').value = (+value).toFixed(4);
  if (!drag0 || drag0.id !== id) { const [k, g, n] = id.split(':'); drag0 = { id, v: k === 'body' ? (M.bodyControls(STYLE, H.now).find(c => c.group === g && c.name === n)?.value || 1) : 1 }; }
  pending = { sl, id, value, type: e.target.type, label: id.split(':').pop() };
  if (e.target.type === 'range') { setDragging(true); const r = resolvePending(); if (r) rebuild({ cast: r.cast, view: V() }, t0); return; }   // light render: the real figure follows the hand, latest value wins
  clearTimeout(pauseT); pauseT = setTimeout(() => { const r = resolvePending(); if (r) rebuild({ cast: r.cast, view: V() }, t0); }, PAUSE_MS);
});
function resolvePending() {
  const p = pending; if (!p || !p.sl) return p?.r;
  const r = edit(p.id, p.value); p.r = r;
  p.sl.querySelector('.why').textContent = r.blocked ? `⛔ ${r.blocked}` : r.twin ? `⇄ bên kia theo: ${nice(r.twin)}` : '';
  if (p.type === 'number' && r.blocked) p.sl.querySelector('input[type=number]').value = p.sl.querySelector('input[type=range]').value;
  return r;
}
$('body').addEventListener('change', e => {
  setDragging(false); if (!pending) return; resolvePending(); const p = pending; pending = null; drag0 = null; clearTimeout(pauseT);
  if (['mW', 'mA', 'mB'].includes(e.target.id)) { commit({ cast: p.r.cast }, p.label, 'body'); return; }
  if (!p.r.blocked || p.type === 'number') { SH.push({ cast: p.r.cast, view: V() }, p.label); persist(); hist(); rebuild(SH.now); fun('body'); } else commit(p.r, p.label);
});

let seed = +(localStorage.getItem(LS + ':seed') || 1);
const actions = {
  undo: () => { SH.undo(); persist(); ui(); rebuild(SH.now); fun('undo'); },
  redo: () => { SH.redo(); persist(); ui(); rebuild(SH.now); fun('undo'); },
  reset: () => { const r = IDX.roles.casual; preset = 'role:casual'; stopPlay(); commit({ cast: M.roleCast(r), view: { ...VIEW0 } }, 'đặt lại thường phục', 'roles'); },   // Kai 12/12 "thêm 1 nút reset để reset toàn bộ về thường phục"
  rand: () => { seed++; localStorage.setItem(LS + ':seed', seed); commit({ cast: M.randomRoleCast(STYLE, PARTS, seed, IDX.roles, H.now) }, `ngẫu nhiên #${seed}`, 'random'); },
  mirror: () => setView({ mirror: !V().mirror }, V().mirror ? 'tắt gương' : 'soi gương', 'hide'),
  sym: () => { sym = !sym; persist(); ui(); toast(sym ? 'ĐỐI XỨNG BẬT · sửa một bên, bên kia theo' : 'ĐỐI XỨNG TẮT'); },
  export: async () => {
    const f = M.findings(STYLE, PARTS, H.now); if (f.length) return toast(`CHƯA XUẤT · ${f[0]}`, true);
    const view = Object.fromEntries(Object.entries(V()).filter(([k, x]) => k !== 'mirror' && x != null && !(Array.isArray(x) && !x.length)));
    const r = await (await fetch(`/creator-api/export${FQ}`, { method: 'POST', body: JSON.stringify({ cast: H.now, base: preset, view: Object.keys(view).length ? view : null }) })).json();
    const key = `creator/${r.id}`; CASTS[key] = { file: r.file, cast: { ...H.now, id: r.id } }; IDX.casts[key] = { file: r.file, text: JSON.stringify(CASTS[key].cast) }; if (Object.keys(view).length) IDX.views[key] = view;
    toast(`ĐÃ LƯU · ${FILM.id ? FILM.id + '/' : ''}${r.file}`); bubble('💾', 'Lưu rồi!'); window.CREATOR.lastExport = { ...r, key }; ui(); return r;
  },
  open: () => { tab = LAYERS.layers.find(L => L.control === 'files').tab; persist(); ui(); },
};
for (const k of ['undo', 'redo', 'reset', 'rand', 'mirror', 'sym', 'export', 'open']) { const f = actions[k]; actions[k] = (...a) => EXT.locked ? toast('Đóng "Chuyển động previs" để sửa nhân vật', true) : f(...a); }
for (const k of Object.keys(actions)) if ($(k)) $(k).onclick = () => actions[k]();
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); return e.shiftKey ? actions.redo() : actions.undo(); }
  if (k === 'z' && e.shiftKey) actions.redo(); else if (k === 'z') actions.undo(); else if (k === 'r') actions.rand(); else if (k === 'm') actions.mirror(); else if (k === 's') actions.sym(); else if (k === 'e') actions.export(); else if (k === 'l') actions.open();
  else if (k === ' ') { e.preventDefault(); play ? stopPlay() : (startPlay(), fun('acting')); }
  else if (/^[0-9]$/.test(k) && TABS[(+k + 9) % 10]) { tab = TABS[(+k + 9) % 10].id; persist(); ui(); }
  else if (k === 'arrowright' || k === 'arrowleft') { const L = inTab(tab).find(x => x.control === 'part'); if (!L) return; const ids = BYKIND[L.kind], i = ids.indexOf(H.now[L.kind]?.part); commit(M.setPart(PARTS, H.now, L.kind, ids[(i + (k === 'arrowright' ? 1 : ids.length - 1)) % ids.length]), `${L.kind} đổi`, L.kind); }
});

// ---- test hooks: pixels of the drawn frame, frame times, seek ----
const gl = renderer.getContext(), snaps = {};
function snap(name, n = 1) { for (let i = 0; i < n; i++) draw(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); snaps[name] = px; return px.length; }
function diff(a, b) { const A = snaps[a], B = snaps[b]; if (!A || !B || A.length !== B.length) return -1; let n = 0; for (let i = 0; i < A.length; i += 4) if (A[i] !== B[i] || A[i + 1] !== B[i + 1] || A[i + 2] !== B[i + 2]) n++; return n; }
const settle = async () => { while (building) await building; await renderer.compileAsync?.(scene, cam); /* test hook: new materials compile off the main thread; a frame drawn before that skips them */ react = null; jolly.position.set(lastP?.x || 0, 0, lastP?.z || 0); jolly.scale.set(1, 1, 1); jolly.rotation.set(0, 0, 0); };
EXT.redraw = () => { dirty = Math.max(dirty, 2); };
$('mv').onclick = () => import('./motion.js').then(m => m.toggle(window.CREATOR));
$('shot').onclick = () => import('./shot-player.js').then(m => m.toggle());
window.CREATOR = { ext: EXT, look, KIT, stage, scene, world, podium, SC, light, shelf: () => [...FIGS.keys()], predict, post, get slow() { return slow; }, set slow(v) { slow = v; }, set moveUntil(v) { moveUntil = v; }, get refresh() { return refresh; }, progs: () => ({ programs: renderer.info.programs?.length, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries }), split, setDragging, get dragging() { return dragging; }, frontView, heads: headAt, M, H, SH, STYLE, PARTS, IDX, LAYERS, timings, frameMs, act, actions, snap, diff, settle, seekRun, stopPlay, startPlay, get play() { return play; },
import("./creator-api.js").then(m => m.install(window.CREATOR));
  rebuild: c => rebuild(c), stats: () => { let n = 0, meshes = 0; scene.traverse(o => { n++; if (o.isMesh) meshes++; }); const t = performance.now(); draw(); renderer.getContext().finish(); const lm = loopMs.slice().sort((x, y) => x - y); return { loopMed: +(lm[lm.length >> 1] || 0).toFixed(1), loopP95: +(lm[Math.floor(lm.length * 0.95)] || 0).toFixed(1), drawMs: +(performance.now() - t).toFixed(1), objects: n, meshes, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, sceneKids: scene.children.length, worldKids: world.children.length, backstage: backstage.children.length, dressers: dressers.size, past: SH.past.length, ls: (localStorage.getItem(LS) || '').length }; }, get figs() { return world.children.filter(c => c.type === 'Object3D').length; }, get shownFigs() { return world.children.filter(c => c.type === 'Object3D' && c.visible).length; },
  screenBox: () => { const b = new THREE.Box3().setFromObject(fig.rig.root), W = renderer.domElement.clientWidth, Hh = renderer.domElement.clientHeight; scene.updateMatrixWorld(true); cam.updateMatrixWorld(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) { const p = new THREE.Vector3(x, y, z).project(cam); x0 = Math.min(x0, (p.x + 1) / 2 * W); x1 = Math.max(x1, (p.x + 1) / 2 * W); y0 = Math.min(y0, (1 - p.y) / 2 * Hh); y1 = Math.max(y1, (1 - p.y) / 2 * Hh); }
    return { x0, y0, x1, y1, W, H: Hh }; },
  get fig() { return fig; }, get view() { return V(); }, get tab() { return tab; }, controls, cam,
  edit: (id, v) => { const r = edit(id, v); commit(r, id); return r; } };
detectRefresh(); ui(); await rebuild(SH.now); $('load').classList.add('gone'); window.READY = true;
