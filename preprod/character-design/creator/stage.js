import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeToon } from '../engine/toon.js';
import { makeDresser } from '../engine/dress.js';
import { resolveRules } from '../engine/resolve.js';
import * as KIT from '../../world/kit/craft/index.js';
import { makeFaceTween } from '../engine/face-tween/face-tween.js';
import { makeTakePlayer } from '../../production/animation/tools/take-player.js';

let FILM, FQ;
const setFilm = f => { FILM = f; FQ = `?film=${encodeURIComponent(f)}`; };
setFilm(new URLSearchParams(location.search).get('film'));
const filmUrl = p => `/creator-film/${encodeURIComponent(FILM)}/${p}`;
const json = u => fetch(new URL(u, import.meta.url)).then(r => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); });
const fj = p => fetch(filmUrl(p)).then(r => { if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); });
const ST = window.STAGE = { ready: false, error: null, frame: 0, range: [0, 1], fps: 30, speed: 1, playing: false, loop: true, kind: null, gaps: [], listeners: {}, stat: { fps: 0, ms: 0 }, turntable: false, ghost: false, view: '3/4' };
const emit = (e, d) => { for (const f of ST.listeners[e] || []) f(d); };
ST.on = (e, f) => { (ST.listeners[e] ||= []).push(f); };

const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight); document.body.append(renderer.domElement);
renderer.shadowMap.enabled = false;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x3a3e44);
const cam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 2000), controls = new OrbitControls(cam, renderer.domElement); controls.enableDamping = true;
let dirty = true, orbiting = false, touched = false;
controls.addEventListener('change', () => { dirty = true; });
controls.addEventListener('start', () => { orbiting = true; touched = true; });
controls.addEventListener('end', () => { orbiting = false; });
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); if (subject && !touched) fit(ST.view, true); dirty = true; });
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(4, 8, 5); scene.add(sun, new THREE.HemisphereLight(0xdfe8ff, 0x555a60, 1.1));
const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshBasicMaterial({ color: 0x3a3e44 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.01; scene.add(ground);
const KEEP = new Set(scene.children), loadGlb = u => new Promise((res, rej) => new GLTFLoader().load(u, g => res(g.scene), undefined, rej));

let tick = () => false, subject = null, facing = () => new THREE.Vector3(0, 0, 1), last = performance.now(), frames = 0, fpsT = last, msAcc = 0;
const VIEWS = { front: [0, 0.12], side: [Math.PI / 2, 0.12], '3/4': [Math.PI / 5, 0.22], top: [0, 1.35] };
function fit(view = ST.view, keepDir = false) {
  const b = subject(); if (b.isEmpty()) return;
  const c = b.getCenter(new THREE.Vector3()), r = Math.max(0.35, b.getBoundingSphere(new THREE.Sphere()).radius);
  const vf = THREE.MathUtils.degToRad(cam.fov) / 2, hf = Math.atan(Math.tan(vf) * cam.aspect), d = r / Math.sin(Math.min(vf, hf)) * 1.08;
  let dir;
  if (keepDir) dir = cam.position.clone().sub(controls.target).normalize();
  else { const [yaw, pitch] = VIEWS[view] || VIEWS['3/4'], f = facing().setY(0).normalize(); dir = f.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw); dir.y = Math.tan(Math.min(pitch, 1.45)); dir.normalize(); ST.view = view; }
  controls.target.copy(c); cam.position.copy(c).addScaledVector(dir, d); cam.near = Math.max(0.01, d / 200); cam.far = d * 200 + 50; cam.updateProjectionMatrix(); controls.update(); dirty = true;
}
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (ST.playing && ST.kind === 'acting') { ST.x += dt * ST.fps * ST.speed; if (ST.x > ST.range[1]) { if (ST.loop) ST.x = ST.range[0] + (ST.x - ST.range[1]); else { ST.x = ST.range[1]; ST.playing = false; } } setFrame(Math.round(ST.x), true); }
  if (tick(dt)) dirty = true;
  if (controls.update()) dirty = true;
  if (!dirty) return;
  dirty = false;
  const t0 = performance.now(); renderer.render(scene, cam); msAcc += performance.now() - t0; frames++;
  if (now - fpsT >= 500) { ST.stat = { fps: Math.round(frames * 1000 / (now - fpsT)), ms: +(msAcc / frames).toFixed(2) }; frames = 0; msAcc = 0; fpsT = now; }
}
requestAnimationFrame(loop);

let poseFn = null;
function setFrame(f, fromLoop) { f = Math.max(ST.range[0], Math.min(ST.range[1], f)); if (!fromLoop) ST.x = f; if (f === ST.frame && fromLoop) return; ST.frame = f; poseFn?.(f); dirty = true; emit('frame', f); }
const ghostMats = new WeakMap();
function setGhost(on) {
  ST.ghost = !!on;
  for (const v of Object.values(ST.vehicles || {})) v.g.traverse(o => {
    if (!o.isMesh) return;
    if (!ghostMats.has(o)) { const src = o.material, g = (Array.isArray(src) ? src : [src]).map(m => { const c = m.clone(); c.transparent = true; c.opacity = 0.22; c.depthWrite = false; return c; }); ghostMats.set(o, { src, g: Array.isArray(src) ? g : g[0] }); }
    const m = ghostMats.get(o); o.material = on ? m.g : m.src;
  });
  dirty = true;
}
Object.assign(ST, { x: 0, scene, cam, controls,
  play() { if (ST.x >= ST.range[1]) ST.x = ST.range[0]; ST.playing = ST.kind === 'acting'; }, pause() { ST.playing = false; },
  seek(f) { ST.playing = false; setFrame(Math.round(f)); }, step(d) { ST.playing = false; setFrame(Math.round(ST.x) + d); },
  setLoop(on) { ST.loop = !!on; },
  setSpeed(s) { ST.speed = Math.max(0.05, Math.min(4, +s || 1)); },
  setView(v) { if (v === 'frame') fit(ST.view, true); else fit(v); },
  setGhost, setTurntable(on) { ST.turntable = !!on; dirty = true; },
  snapshot(w = 192) { renderer.render(scene, cam); const src = renderer.domElement, h = Math.round(w * src.height / src.width), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(src, 0, 0, w, h); return c.toDataURL('image/jpeg', 0.72); } });

const normSockets = (raw, gaps) => {
  const o = {}; for (const [k, v] of Object.entries(raw)) o[k] = Array.isArray(v) ? { p: v } : v?.p ? v : null;
  for (const k of Object.keys(o)) if (!o[k]) delete o[k];
  for (let i = 3; i <= 4; i++) { const n = `socket-seat-right-${i}`; if (!o[n] && o['socket-seat-right-2']) { const b = o['socket-seat-right-2'].p; o[n] = { p: [b[0] - 0.52 * (i - 2), b[1], b[2]] }; gaps.push(`${n} missing on model: placed 0.52 m beside right-2`); } }
  const seen = new Set();
  return new Proxy(o, { get: (t, k) => { if (t[k] || typeof k !== 'string' || !k.startsWith('socket-')) return t[k]; const p = /bed/.test(k) ? [0, 1.1, -1.8] : t['socket-seat-right-1'].p; if (!seen.has(k)) { seen.add(k); gaps.push(`${k} missing on model: stand-in position`); } return { p }; } });
};
let styleData;
const loadStyle = async () => ({
  STYLE: await Promise.all(['body', 'face', 'look', 'camera', 'audio', 'acting', 'palette', 'clearance', 'wear', 'gait', 'skin', 'layering'].map(async n => [n, await json(`../style/${n}.json`)])).then(Object.fromEntries),
  EXPRESSIONS: await json('../style/expressions.json'),
});
async function openActing(ids) {
  ST.kind = 'acting';
  const [{ STYLE, EXPRESSIONS }, IDX, cat] = await Promise.all([styleData ??= loadStyle(), fetch(`/creator-api/index${FQ}`).then(r => r.json()), fetch(`/creator-api/catalog${FQ}`).then(r => r.json())]);
  const RL = resolveRules(STYLE, 'look').params, { toon, inked, KEY } = makeToon(RL); KEY.value.copy(sun.position).normalize();
  const items = cat.acting.filter(a => ids.includes(a.id)); if (!items.length) throw new Error(`no acting ${ids}`);
  const cache = new Map(), read = f => { if (!cache.has(f)) cache.set(f, json(IDX.url[f] || `../${f}`)); return cache.get(f); };
  const dress = makeDresser({ STYLE, EXPRESSIONS, rules: RL, toon, inked, scene, read });
  const takes = (await Promise.all(items.map(async a => ({ a, take: await fj(`${a.dir}/curves.json`).catch(() => null) })))).filter(t => t.take?.format === 'take-v1');
  if (!takes.length) throw new Error('legacy');
  const vehicles = {}, vk = new Set(); for (const { a, take } of takes) { for (const n of [take.anchor?.object, ...Object.values(take.props || {}).map(p => p.anchor)]) if (n && n !== 'world') vk.add(n); }
  const VEH = { taxidriver: 'taxi', 'worker-a': 'truck', 'worker-b': 'truck', 'worker-c': 'truck', 'worker-d': 'truck', 'worker-e': 'truck' };
  for (const { a, take } of takes) { if (VEH[a.character]) vk.add(VEH[a.character]); if (Object.values(take.props || {}).some(p => /door/.test(p.node || ''))) vk.add('truck'); }
  for (const k of vk) { const m = cat.models.find(x => x.name === k); if (!m) continue; const g = new THREE.Group(); g.name = k; const mdl = await loadGlb(filmUrl(`${m.dir}/${m.lod1 || m.glb}`)); g.add(mdl); scene.add(g);
    vehicles[k] = { g, mdl, sockets: m.sockets ? normSockets(await fj(`${m.dir}/${m.sockets}`), ST.gaps) : null }; }
  const propObjs = new Map(), propIds = [...new Set(takes.flatMap(({ take }) => Object.entries(take.props || {}).filter(([, p]) => !p.node).map(([id]) => id)))];
  const pickProp = id => { const n = id.replace(/_/g, '-'); const ks = Object.keys(IDX.props); return ks.find(k => k === n) || ks.find(k => k === n.split('-')[0]) || ks.find(k => k.startsWith(n.split('-')[0])) || null; };
  for (const id of propIds) {
    const pid = pickProp(id); let obj;
    if (pid) { const p = IDX.props[pid], spec = await read(p.file), mod = await import(new URL(`../${p.file.replace(/\.json$/, '.js')}`, import.meta.url)); obj = mod.build(KIT, { toon, inked, spec }); }
    else { obj = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshStandardMaterial({ color: 0xe08a2b })); }
    obj.name = id; scene.add(obj); propObjs.set(id, obj);
  }
  const TP = makeTakePlayer({ THREE, anchor: n => vehicles[n]?.g || null, sockets: n => vehicles[n]?.sockets || null, prop: id => propObjs.get(id) || null,
    node: (an, nn) => vehicles[an]?.mdl.getObjectByName(nn) || null });
  const cast = {};
  for (const { a, take } of takes) {
    const castFile = `production/assets/characters/casts/${a.character}.json`, c = await fj(castFile);
    const f = await dress(c); cast[a.character] = f; f.rig.root.name = a.character; TP.add(take);
    if (take.face_tween && take.faces?.length) { const sched = []; for (const q of take.faces) if (!sched.length || sched[sched.length - 1][1] !== q[1]) sched.push([q[0], q[1]]);
      f.ft = makeFaceTween(f.body, THREE, { base: new URL('../engine/face-tween/tex/adult/', import.meta.url).href, schedule: sched }); await f.ft.ready; }
  }
  const f0 = Math.min(...takes.map(t => t.take.frame_range[0])), f1 = Math.max(...takes.map(t => t.take.frame_range[1]));
  ST.range = [f0, f1]; ST.fps = takes[0].take.frame_rate || 30; ST.x = f0;
  poseFn = f => { for (const id of Object.keys(cast)) { const on = TP.inShot(f, null).includes(id); cast[id].rig.root.visible = on; if (on) TP.pose(id, cast[id], f, null); } TP.poseProps(f); };
  setFrame(f0); ST.vehicles = vehicles;
  const roots = Object.values(cast).map(c => c.rig.root), free = [...propObjs.values()];
  const joint = new THREE.Vector3(), reach = r => { const b = new THREE.Box3(); r.traverse(o => b.expandByPoint(o.getWorldPosition(joint))); return b.expandByScalar(0.12); };
  subject = () => { scene.updateMatrixWorld(true); const b = new THREE.Box3(); for (const r of roots) if (r.visible) b.union(reach(r)); for (const p of free) if (p.visible) b.expandByObject(p); if (b.isEmpty()) for (const r of roots) b.union(reach(r)); return b; };
  facing = () => new THREE.Vector3(0, 0, 1).applyQuaternion((roots.find(r => r.visible) || roots[0]).getWorldQuaternion(new THREE.Quaternion()));
  const one = subject, whole = new THREE.Box3(), n = 12;
  for (let k = 0; k <= n; k++) { poseFn(Math.round(f0 + (f1 - f0) * k / n)); whole.union(one()); }
  await renderer.compileAsync(scene, cam);
  poseFn(f0); const r1 = one().getBoundingSphere(new THREE.Sphere()).radius, rAll = whole.getBoundingSphere(new THREE.Sphere()).radius;
  if (rAll <= r1 * 2.2) subject = () => whole.clone();
  fit('3/4'); subject = one;
  ST.info = { chars: Object.keys(cast), props: [...propObjs.keys()].map(id => ({ id, model: pickProp(id) })), vehicles: Object.keys(vehicles), gaps: ST.gaps };
}

async function openModel(id, version) {
  ST.kind = 'model';
  const cat = await fetch(`/creator-api/catalog${FQ}`).then(r => r.json()), m = cat.models.find(x => x.id === id); if (!m) throw new Error(`no model ${id}`);
  const dir = version ? m.dir.replace(/v\d+$/, version) : m.dir;
  const mdl = await loadGlb(filmUrl(`${dir}/${m.lod1 || m.glb}`)), clay = new THREE.MeshStandardMaterial({ color: 0xbdbab4, roughness: 0.9, metalness: 0 });
  mdl.traverse(o => { if (o.isMesh) o.material = clay; });
  const pivot = new THREE.Group(); pivot.add(mdl); scene.add(pivot);
  subject = () => new THREE.Box3().setFromObject(mdl); facing = () => new THREE.Vector3(0, 0, 1); fit('3/4');
  ST.range = [0, 0]; ST.info = { id, version: version || m.version };
  tick = dt => { if (!ST.turntable || orbiting) return false; pivot.rotation.y += dt * 0.5; return true; };
}

let loadSeq = 0, chain = Promise.resolve();
function clearTake() {
  for (const o of [...scene.children]) if (!KEEP.has(o)) { o.traverse(n => n.geometry?.dispose()); scene.remove(o); }
  Object.assign(ST, { ready: false, error: null, playing: false, loop: true, speed: 1, ghost: false, turntable: false, gaps: [], vehicles: null, info: null, frame: 0, x: 0, range: [0, 1], view: '3/4', listeners: {} });
  touched = false; tick = () => false; poseFn = null; subject = null; facing = () => new THREE.Vector3(0, 0, 1); dirty = true;
}
async function run(query, my) {
  clearTake();
  const Q = new URLSearchParams(query);
  if (Q.get('film')) setFilm(Q.get('film'));
  try {
    if (Q.get('model')) await openModel(Q.get('model'), Q.get('version'));
    else if (Q.get('acting')) await openActing(Q.get('acting').split(','));
    else return;
    if (my !== loadSeq) return;
    ST.ready = true; emit('loaded', ST.info);
  } catch (e) { if (my !== loadSeq) return; ST.error = String(e && e.stack || e); console.error(e); emit('error', ST.error); }
}
const load = query => { const my = ++loadSeq; ST.ready = false; ST.error = null; chain = chain.then(() => my === loadSeq && run(query, my)); return chain; };
ST.load = load; ST.unload = () => { loadSeq++; ST.ready = false; chain = chain.then(clearTake); };
load(location.search);
