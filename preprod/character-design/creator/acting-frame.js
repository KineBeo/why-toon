import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeToon } from '../engine/toon.js';
import { makeDresser } from '../engine/dress.js';
import { resolveRules } from '../engine/resolve.js';
import { makeTakePlayer } from '../../../production/animation/tools/take-player.js';

const SP = window.SP = { ready: false, error: null, stat: { fps: 0, ms: 0, x: 0, playing: false }, onFrame: null, mode: 'acting' };
const H = new URLSearchParams(location.hash.slice(1)), FILMID = H.get('film'), SHOT = H.get('shot').toLowerCase(), F0 = +H.get('f0'), F1 = +H.get('f1'), FPS = +(H.get('fps') || 30);
const FILM = `/creator-film/${encodeURIComponent(FILMID)}/`, J = u => fetch(u).then(r => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); }), JF = p => J(FILM + p);
const STYLE = Object.fromEntries(await Promise.all(['body', 'face', 'look', 'camera', 'audio', 'acting', 'palette', 'clearance', 'wear', 'gait', 'skin', 'layering'].map(async n => [n, await J(`../style/${n}.json`)])));
const EXPRESSIONS = await J('../style/expressions.json'), RL = resolveRules(STYLE, 'look').params;

const IDX = await J(`/creator-api/index?film=${encodeURIComponent(FILMID)}`);
const stage = document.getElementById('stage'), renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(stage.clientWidth, stage.clientHeight); renderer.setClearColor(0x2b2e33); stage.append(renderer.domElement);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, stage.clientWidth / stage.clientHeight, 0.05, 400);
scene.add(new THREE.HemisphereLight(0xffffff, 0x70737a, 1.1)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-4, 8, 6); scene.add(sun);
const { toon, inked, KEY } = makeToon(RL); KEY.value.set(-0.4, 0.8, 0.6).normalize();
addEventListener('resize', () => { renderer.setSize(stage.clientWidth, stage.clientHeight); cam.aspect = stage.clientWidth / stage.clientHeight; cam.updateProjectionMatrix(); S.dirty = true; });

const cur = await JF(`production/animation/assembly/${SHOT}/current.json`).catch(() => ({ version: 'v001' }));
const man = await JF(`production/animation/assembly/${SHOT}/${cur.version}/manifest.json`);
const gltf = new GLTFLoader(), loadGlb = u => new Promise((res, rej) => gltf.load(u, g => res(g.scene), undefined, rej));
const heroOf = async kind => { const base = `production/assets/hero/${kind}/`, vers = await fetch('/creator-api/shots?film=' + encodeURIComponent(FILMID)).then(r => r.json()).then(j => j.vehicles?.[kind]?.versions || []);
  for (const v of vers.slice().reverse()) { try { const m = await loadGlb(FILM + v.lod1), sk = v.sockets ? await J(FILM + v.sockets) : {}; return { model: m, sockets: sk, ver: v.ver }; } catch {} } return null; };
const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 });
const previsBlock = (kind, sockets) => { const [w, h, l] = kind === 'truck' ? [2.2, 2.2, 6] : [1.77, 1.4, 4.68], g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat(kind === 'truck' ? 0x6f8fb5 : 0xe0b43a)); b.position.y = h / 2; b.material.transparent = true; b.material.opacity = 0.55; g.add(b); return g; };

const data = await JF('previs/v3/locked-1212-t23/data.json'), carRows = {}, vehicles = {};
const need = new Set(); const layers = man.layers, take1 = layers.filter(L => L.format === 'take-v1'), takes = [];
for (const L of take1) { const t = await JF(L.path); takes.push([L, t]); if (t.anchor?.object && t.anchor.object !== 'world') need.add(t.anchor.object); }
const carFor = kind => data.cars.find(c => kind === 'taxi' ? c.taxi : c.id === 'Twk');
for (const kind of need) { const car = carFor(kind); const hero = await heroOf(kind);
  const g = new THREE.Group(); g.name = kind; const model = hero ? hero.model : previsBlock(kind); g.add(model); scene.add(g); model.traverse(o => { if (o.isMesh) o.frustumCulled = true; });
  vehicles[kind] = { g, car, ver: hero ? hero.ver : 'previs', sockets: hero ? hero.sockets : {}, model }; }
const placeVeh = f => { for (const v of Object.values(vehicles)) { const r = v.car?.frames[Math.round(f)]; if (r) { v.g.visible = !S.hidden.has('car:' + v.g.name); v.g.position.set(r[0], 0, r[1]); v.g.rotation.set(0, r[2], 0); v.g.updateMatrixWorld(true); } else v.g.visible = false; } };

const PROPS = {}, propMesh = id => { const m = (c, g) => new THREE.Mesh(g, mat(c)), k = id.replace(/_/g, '-'); let o;
  if (k.startsWith('pen')) o = m(0x222222, new THREE.BoxGeometry(0.014, 0.014, 0.15)); else if (k.startsWith('clip')) o = m(0xcaa56a, new THREE.BoxGeometry(0.22, 0.3, 0.015));
  else if (k.startsWith('cup') || k === 'mug') o = m(0xf2f2ee, new THREE.CylinderGeometry(0.04, 0.035, 0.1, 14)); else if (k.startsWith('barrier')) o = m(0xd9d9d0, new THREE.BoxGeometry(1.2, 1, 0.1));
  else if (k.startsWith('map') || k.startsWith('paper')) o = m(0xeee8d2, new THREE.BoxGeometry(0.3, 0.02, 0.4)); else o = m(0xff00ff, new THREE.BoxGeometry(0.05, 0.05, 0.05));
  const g = new THREE.Group(); g.add(o); g.visible = false; scene.add(g); return g; };
for (const [, t] of takes) for (const id of Object.keys(t.props || {})) { const t0 = t.props[id]; if (t0.node) continue; const k = id.replace(/_/g, '-'); PROPS[k] ||= propMesh(id); }

const dress = makeDresser({ STYLE, EXPRESSIONS, rules: RL, toon, inked, scene, read: f => J(IDX.url[f] || `../${f}`) });
const CAST = {}, LEGACY = [];
for (const L of layers) {
  if (!L.cast) { LEGACY.push(L.character); continue; }
  const cast = await JF(L.cast), d = await dress(cast); d.rig.root.visible = false; CAST[L.character] = { rig: d.rig, body: d.body, loose: d.body?.parts?.loose || [], legacy: L.format !== 'take-v1' };
}
const TP = makeTakePlayer({ THREE, anchor: n => vehicles[n]?.g || null, sockets: n => vehicles[n]?.sockets || null, prop: id => PROPS[id] || PROPS[id.replace(/_/g, '-')] || null,
  node: (a, n) => vehicles[a]?.model.getObjectByName(n) || null });
for (const [, t] of takes) TP.add(t);

const S = { x: F0, f0: F0, f1: F1, playing: false, speed: 1, loop: true, cam: 'shot', hidden: new Set(), dirty: true };
const setVis = (c, v) => { c.rig.root.visible = v; for (const o of c.loose) o.visible = v; };
let rest = null;
function pose(f) { const shown = new Set(TP.inShot(f, SHOT)); placeVeh(f); for (const p of Object.values(PROPS)) p.visible = false;
  for (const [id, c] of Object.entries(CAST)) { const on = shown.has(id) && !S.hidden.has('char:' + id); if (on) TP.pose(id, c, f, SHOT); setVis(c, on); }
  TP.poseProps(f); }
const fitCam = () => { const box = new THREE.Box3(); for (const f of [F0, (F0 + F1) >> 1, F1 - 1]) { pose(f); scene.updateMatrixWorld(true); for (const [id, c] of Object.entries(CAST)) if (c.rig.root.visible) box.expandByObject(c.rig.root); for (const v of Object.values(vehicles)) if (v.g.visible) box.expandByObject(v.g); }
  const c = box.getCenter(new THREE.Vector3()), r = Math.max(2.5, box.getSize(new THREE.Vector3()).length() * 0.6); cam.position.set(c.x + r * 0.6, c.y + r * 0.35, c.z + r * 0.9); controls.target.copy(c); controls.update(); };
const controls = new OrbitControls(cam, renderer.domElement); controls.enableDamping = true; controls.addEventListener('change', () => { S.dirty = true; });
fitCam();

let frames = 0, fpsT = 0, msAcc = 0;
function tick(now) {
  requestAnimationFrame(tick); const dt = Math.min(0.1, (now - (tick.t || now)) / 1000); tick.t = now;
  if (S.playing) { let x = S.x + dt * FPS * S.speed; if (x > S.f1 - 1) { if (S.loop) x = S.f0 + (x - (S.f1 - 1)) % Math.max(1, S.f1 - 1 - S.f0); else { x = S.f1 - 1; S.playing = false; } } S.x = x; S.dirty = true; }
  if (controls.update()) S.dirty = true;
  if (S.dirty) { S.dirty = false; const t0 = performance.now(); pose(Math.round(S.x)); renderer.render(scene, cam); msAcc += performance.now() - t0; frames++; }
  if (now - fpsT >= 500) { const sec = (now - fpsT) / 1000; SP.stat = { fps: fpsT ? Math.round(frames / sec) : 0, ms: frames ? +(msAcc / frames).toFixed(1) : 0, x: S.x, playing: S.playing }; frames = 0; msAcc = 0; fpsT = now; }
  SP.onFrame?.({ x: S.x, playing: S.playing, stat: SP.stat });
}
SP.joints = f => { pose(f); const out = {}; for (const [id, c] of Object.entries(CAST)) { if (!c.rig.root.visible) continue; const o = {}; for (const k of ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle']) for (const s of 'RL') o[k + '_' + s] = c.rig.P[k + '_' + s].toArray(); out[id] = o; } return out; };
SP.api = {
  info: () => ({ chars: Object.keys(CAST), legacy: LEGACY, take: Object.fromEntries(takes.map(([L]) => [L.character, `${L.step} ${L.version}`])), vehicles: Object.fromEntries(Object.entries(vehicles).map(([k, v]) => [k, v.ver])), extras: 0, cars: 0, w: renderer.domElement.width, h: renderer.domElement.height }),
  setShot() { S.x = S.f0; S.dirty = true; },
  seek(x) { S.x = Math.max(S.f0, Math.min(S.f1 - 1, x)); S.dirty = true; },
  step(d) { S.playing = false; this.seek(Math.round(S.x) + d); },
  play(on) { S.playing = on; if (on && S.x >= S.f1 - 1.01) S.x = S.f0; tick.t = performance.now(); },
  speed(s) { S.speed = s; }, loop(on) { S.loop = on; },
  hide(key, on) { if (on) S.hidden.add(key); else S.hidden.delete(key); S.dirty = true; },
  cam() {}, resetCam() { fitCam(); S.dirty = true; }, onion() {}, async light() {}, async hero() { return []; }, async heroPick() { return {}; },
  get state() { return { ...S, hidden: [...S.hidden] }; },
};
SP.ready = true; requestAnimationFrame(tick);
