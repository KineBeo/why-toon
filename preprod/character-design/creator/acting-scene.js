import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeToon } from '../engine/toon.js';
import { makeDresser } from '../engine/dress.js';
import { resolveRules } from '../engine/resolve.js';
import * as KIT from '../../world/kit/craft/index.js';
import { makeFaceTween } from '../engine/face-tween/face-tween.js';
import { makeTakePlayer } from '../../production/animation/tools/take-player.js';
import { makeBgWalk } from './bg-walk.js';

const W = 720, H = 1281;
const json = u => fetch(u).then(r => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); });
const loadGlb = u => new Promise((res, rej) => new GLTFLoader().load(u, g => res(g.scene), undefined, rej));
const lerpA = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
const toks = s => s.toLowerCase().split(/[-_]/);

const normSockets = (raw, gaps) => {
  const o = {}; for (const [k, v] of Object.entries(raw)) o[k] = Array.isArray(v) ? { p: v } : v?.p ? v : null;
  for (const k of Object.keys(o)) if (!o[k]) delete o[k];
  const seen = new Set();
  return new Proxy(o, { get: (t, k) => { if (t[k] || typeof k !== 'string' || !k.startsWith('socket-')) return t[k]; const row = /^socket-seat-right-([34])$/.exec(k), r2 = t['socket-seat-right-2']; const p = row && r2 ? [r2.p[0] - 0.52 * (+row[1] - 2), r2.p[1], r2.p[2]] : /bed/.test(k) ? [0, 1.1, -1.8] : t['socket-seat-right-1'].p; if (!seen.has(k)) { seen.add(k); gaps.push(`${k} missing on model: stand-in position`); } return { p }; } });
};

export async function build(film, shotId) {
  const fq = `?film=${encodeURIComponent(film)}`, filmUrl = p => `/creator-film/${encodeURIComponent(film)}/${p}`, fj = p => json(filmUrl(p));
  const [shots, cat, IDX] = await Promise.all([json(`/creator-api/shots${fq}`), json(`/creator-api/catalog${fq}`), json(`/creator-api/index${fq}`)]);
  const sh = shots.shots.find(x => x.id === shotId); if (!sh) throw new Error(`no shot ${shotId}`);
  const D = await fj(shots.data), MC = await fj(`${sh.scene}/motion-cars.json`).catch(() => ({ replace: {}, add: [] })), VD = D.A;
  for (const c of D.cars) if (MC.replace?.[c.id]) c.frames = MC.replace[c.id];
  D.cars.push(...(MC.add || []));
  const cameraSource = `${shots.data} A.cam + ${sh.scene}/cam-polish.js`;
  (await import(filmUrl(`${sh.scene}/cam-polish.js`))).polishCam(VD, D, 'C');
  const FPS = D.FPS, N = D.N;

  const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(1); renderer.setSize(W, H); (document.getElementById('stage') || document.body).append(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x2b2e33);
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.05, 2000);
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(4, 8, 5); scene.add(sun, new THREE.HemisphereLight(0xdfe8ff, 0x555a60, 1.1));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), new THREE.MeshBasicMaterial({ color: 0x3a3e44 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.01; ground.name = 'acting-ground'; scene.add(ground);

  const STYLE = Object.fromEntries(await Promise.all(['body', 'face', 'look', 'camera', 'audio', 'acting', 'palette', 'clearance', 'wear', 'gait', 'skin', 'layering'].map(async n => [n, await json(new URL(`../style/${n}.json`, import.meta.url))])));
  const EXPRESSIONS = await json(new URL('../style/expressions.json', import.meta.url));
  const RL = resolveRules(STYLE, 'look').params, { toon, inked, KEY } = makeToon(RL); KEY.value.copy(sun.position).normalize();
  const cache = new Map(), read = f => { if (!cache.has(f)) cache.set(f, json(IDX.url[f] || new URL(`../${f}`, import.meta.url))); return cache.get(f); };
  const dress = makeDresser({ STYLE, EXPRESSIONS, rules: RL, toon, inked, scene, read });

  const takes = (await Promise.all(cat.acting.filter(a => a.shot === shotId.toLowerCase()).map(async a => ({ a, take: await fj(`${a.dir}/curves.json`).catch(() => null) })))).filter(t => t.take?.format === 'take-v1' && (t.take.tracks?.root || t.take.procedural === 'bg-people-c'));
  if (!takes.length) throw new Error(`shot ${shotId} has no take-v1 acting in the lane`);
  const gaps = [], f0 = sh.f0, f1 = sh.f1;

  const anchorKinds = new Set(); for (const { take } of takes) for (const n of [take.anchor?.object, ...Object.values(take.props || {}).map(p => p.anchor)]) if (n && n !== 'world') anchorKinds.add(n);
  const vehicles = {}, cars = [];
  const carFor = k => { const fm = Math.floor((f0 + f1) / 2), tg = VD.cam[fm].target; let best = null, bestD = Infinity; for (const c of D.cars) { if ((c.taxi ? 'taxi' : c.kind || 'car') !== k) continue; let d = Infinity; for (let f = fm; f < f1 && d === Infinity; f++) { const r = c.frames[f]; if (r) d = Math.hypot(r[0] - tg[0], r[1] - tg[2]) + (f - fm) * 0.01; } if (d < bestD) { best = c; bestD = d; } } return best; };
  for (const k of anchorKinds) {
    const m = cat.models.find(x => x.name === k); if (!m) { gaps.push(`no model named ${k} in the catalog`); continue; }
    const g = new THREE.Group(); g.name = k; const mdl = await loadGlb(filmUrl(`${m.dir}/${m.lod1 || m.glb}`)); g.add(mdl); scene.add(g);
    vehicles[k] = { g, mdl, ver: m.version, car: carFor(k), sockets: m.sockets ? normSockets(await fj(`${m.dir}/${m.sockets}`), gaps) : null }; cars.push({ g, kind: k });
  }
  const carAt = (c, x) => {
    if (!c) return null;
    const at = f => { if (c.frames[f]) return f; for (let d = 1; d < N; d++) { if (c.frames[f - d]) return f - d; if (c.frames[f + d]) return f + d; } return f; };
    const fl = at(Math.max(0, Math.min(N - 1, Math.floor(x)))), fh = at(Math.min(N - 1, fl + 1)), a = c.frames[fl], b = c.frames[fh]; if (!a) return null;
    const u = fl === fh || !b ? 0 : Math.max(0, Math.min(1, x - fl));
    return b ? lerpA(a, b, u) : a;
  };
  const placeCar = (v, x) => { const r = carAt(v.car, x); if (r) { v.g.position.set(r[0], 0, r[1]); v.g.rotation.y = r[2]; } };

  const propObjs = new Map(), propInfo = [];
  const propIds = [...new Set(takes.flatMap(({ take }) => Object.entries(take.props || {}).filter(([, p]) => !p.node).map(([id]) => id)))];
  const modelOf = id => { const t = toks(id), hit = shots.models.filter(m => { const a = toks(m.name); return t.length <= a.length && t.every(w => a.some(x => x.startsWith(w))); }); return hit.find(m => m.name === id.replace(/_/g, '-')) || hit.sort((x, y) => x.name.length - y.name.length)[0] || null; };
  const kitOf = id => { const n = id.replace(/_/g, '-'), ks = Object.keys(IDX.props); return ks.find(k => k === n) || ks.find(k => k === n.split('-')[0]) || ks.find(k => k.startsWith(n.split('-')[0])) || null; };
  for (const id of propIds) {
    const m = modelOf(id); let obj, model;
    if (m) { obj = new THREE.Group(); const mdl = await loadGlb(filmUrl(m.lod1)); mdl.position.y = -m.height / 2; obj.add(mdl); model = `${m.group}/${m.name}/${m.ver}`; }
    else if (kitOf(id)) { const pid = kitOf(id), p = IDX.props[pid], spec = await read(p.file), mod = await import(new URL(`../${p.file.replace(/\.json$/, '.js')}`, import.meta.url)); obj = mod.build(KIT, { toon, inked, spec }); model = `kit/${pid}`; gaps.push(`${id}: no asset model, kit prop ${pid}`); }
    else { obj = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshStandardMaterial({ color: 0xe08a2b })); model = 'box'; gaps.push(`${id}: no model, stand-in box`); }
    obj.name = id; scene.add(obj); propObjs.set(id, obj); propInfo.push({ id, model });
  }

  const TP = makeTakePlayer({ THREE, anchor: n => vehicles[n]?.g || null, sockets: n => vehicles[n]?.sockets || null, prop: id => propObjs.get(id) || null, node: (an, nn) => vehicles[an]?.mdl.getObjectByName(nn) || null });
  const cast = {}, walkTakes = takes.filter(t => t.take.procedural === 'bg-people-c'), actTakes = takes.filter(t => !walkTakes.includes(t)), walkers = []; let BGW = null;
  for (const { a, take } of actTakes) {
    const c = await fj(`production/assets/characters/casts/${a.character}.json`), f = await dress(c); cast[a.character] = f; f.rig.root.name = a.character; TP.add(take);
    if (take.face_tween && take.faces?.length) { const sched = []; for (const q of take.faces) if (!sched.length || sched[sched.length - 1][1] !== q[1]) sched.push([q[0], q[1]]);
      f.ft = makeFaceTween(f.body, THREE, { base: new URL('../engine/face-tween/tex/adult/', import.meta.url).href, schedule: sched }); await f.ft.ready; }
  }
  const taxiObj = { visible: false, position: { x: 0, z: 0 } }, taxiCar = carFor('taxi'), walkCast = {};
  if (walkTakes.length) {
    const BG = makeBgWalk(THREE, await json(new URL('../acting/moves/walk.json', import.meta.url))), PEDS = (await fj('preprod/previs/v003/locked-1212-t23/dress-peds.json')).peds;
    walkTakes.sort((x, y) => x.a.character.localeCompare(y.a.character, undefined, { numeric: true }));
    for (const { take } of walkTakes) TP.add(take);
    for (const [i, ped] of PEDS.entries()) {
      const { a } = walkTakes[i % walkTakes.length], f = await dress(await fj(`production/assets/characters/casts/${a.character}.json`)), w = BG.walker(ped, i, f);
      f.rig.root.name = `${a.character}-${i}`; walkers.push({ id: a.character, w, f }); (walkCast[a.character] ||= []).push(f);
    }
    for (const [id, fs] of Object.entries(walkCast)) {
      const grp = new THREE.Group(); grp.name = id; for (const f of fs) grp.add(f.rig.root); scene.add(grp);
      cast[id] = { rig: { root: grp }, body: { parts: { loose: fs.flatMap(f => f.body?.parts?.loose || []) } }, walkers: fs.length };
    }
    BGW = BG;
  }

  function setState(x) {
    x = Math.max(f0, Math.min(f1 - 1, x));
    const fl = Math.max(0, Math.min(N - 1, Math.floor(x))), fh = Math.min(N - 1, fl + 1); let u = x - fl; if (N - 1 === fl || VD.segs[fl] !== VD.segs[fh]) u = 0;
    const cl = VD.cam[fl], ch = VD.cam[fh], pos = lerpA(cl.pos, ch.pos, u), tg = lerpA(cl.target, ch.target, u), mm = Math.exp(Math.log(cl.focalMm) + (Math.log(ch.focalMm) - Math.log(cl.focalMm)) * u);
    camera.position.set(...pos); camera.lookAt(...tg); camera.fov = 2 * Math.atan(18 / mm) * 180 / Math.PI; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    for (const v of Object.values(vehicles)) { placeCar(v, x); v.g.updateMatrixWorld(true); }
    const on = TP.inShot(x, null);
    for (const id of Object.keys(cast)) { if (walkCast[id]) continue; cast[id].rig.root.visible = on.includes(id); if (on.includes(id)) TP.pose(id, cast[id], x, null); }
    if (walkers.length) {
      const tr = carAt(taxiCar, x); taxiObj.visible = !!tr; if (tr) { taxiObj.position.x = tr[0]; taxiObj.position.z = tr[1]; }
      for (const { id, w } of walkers) BGW.pose(w, x / FPS, TP.overlay(id, x), taxiObj);
    }
    TP.poseProps(x);
    return { pos, tg, mm };
  }
  setState(f0);
  const C = Object.fromEntries(Object.entries(cast).map(([id, c]) => [id, { rig: c.rig, body: c.body }]));
  const info = a => ({ id: a.character, take: a.dir, step: a.step, version: a.version, status: a.status, walkers: cast[a.character]?.walkers || 0 });
  window.ACT_INFO = { shot: shotId, characters: takes.filter((t, i, all) => all.findIndex(o => o.a.character === t.a.character) === i).map(t => info(t.a)), props: propInfo, vehicles: Object.entries(vehicles).map(([k, v]) => ({ kind: k, version: v.ver, car: v.car?.id })), cameraSource, gaps };
  return { renderer, G: { scene, camera, setState, CASTR: { C, EX: [] }, P: Object.fromEntries(propObjs), cars }, render: () => renderer.render(scene, camera) };
}
