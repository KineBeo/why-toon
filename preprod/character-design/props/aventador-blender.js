import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import cfg from './aventador-blender.json' with { type: 'json' };
import { buildAventador, mergeDesign, values, baseDesign, rigSpecOf as rigSpecBase } from './aventador.js';
export { values, mergeDesign, resolveDesign, scaleDesign, baseDesign, wheelsOf, sdPoly, sectionMaker } from './aventador.js';

const V = o => (o && typeof o === 'object' && 'value' in o ? o.value : o);
export const readBytes = async u => (u.protocol === 'file:' ? (b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))((await import('node:fs')).readFileSync(u)) : (await fetch(u)).arrayBuffer());
export const loadGlb = async (u, read = readBytes) => new GLTFLoader().parseAsync(await read(u), new URL('.', u).href);
const gltf = await loadGlb(new URL(V(cfg.glb), import.meta.url));

export function fitRig(D) {
  const s = V(cfg.rigShift), R = D.rig, parts = D.rigNames.socketParts || {}, add = p => p.map((x, i) => +(x + s[i]).toFixed(4));
  const sockets = Object.fromEntries(Object.entries(V(R.sockets)).map(([k, p]) => [k, parts[k] ? p : add(p)]));
  return mergeDesign(D, { rig: { sockets: { value: sockets }, steeringWheel: { value: { ...V(R.steeringWheel), at: add(V(R.steeringWheel).at) } } } });
}

export const rigSpecOf = D => rigSpecBase(fitRig(D));

export const layerFlags = (order, layer) => { const i = order.indexOf(layer); if (i < 0) throw new Error(`unknown car layer ${layer} (${order.join(', ')})`); return Object.fromEntries(order.map((k, j) => [k, j <= i])); };

export function slotMaterials({ toon, D, layer }) {
  const on = layerFlags(V(cfg.layerOrder), layer), M0 = values(D.material), M = { ...M0, rim: { ...M0.rim, ...V(cfg.rimOverride) } }, E = V(cfg.env), cc = V(M.clearcoat.on), out = {};
  const finishOf = k => { const F = V(cfg.finishes[k]); return F.clearcoat && !cc ? { ...F, spec: 0, env: 0 } : F; };
  for (const [slot, S] of Object.entries(V(cfg.slots))) {
    const color = new THREE.Color(V(D.paint[on.colour ? S.paint : V(cfg.paint)]));
    out[slot] = toon.car.finish({ color, F: finishOf(S.finish), on, E, M, P: V(cfg.envProxy) });
  }
  return { on, mats: out, ao: V(cfg.ao)[layer] };
}

export function unionMesh(parts, root, material) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), pos = [], idx = [], v = new THREE.Vector3();
  for (const m of parts) {
    const M = inv.clone().multiply(m.matrixWorld), p = m.geometry.attributes.position, base = pos.length / p.itemSize, ix = m.geometry.index;
    for (let i = 0; i < p.count; i++) pos.push(...v.fromBufferAttribute(p, i).applyMatrix4(M).toArray());
    for (let i = 0; i < (ix ? ix.count : p.count); i++) idx.push(base + (ix ? ix.getX(i) : i));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, v.toArray().length));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return Object.assign(new THREE.Mesh(geo, material), { name: 'measure', visible: false });
}

export function buildAventadorBlender(K, deps, D0, pack) {
  const D = fitRig(D0), rig = buildAventador(K, deps, D, pack), body = rig.userData.parts.body, { toon, inked } = deps, layer = deps.layer || V(cfg.layer);
  const keep = new Set(Object.values(rig.userData.anchors).map(a => { let p = a; while (p && p.parent !== body) p = p.parent; return p; }));
  for (const c of [...body.children]) if (!keep.has(c)) body.remove(c);
  const ink = { ...V(D.material).ink }, { on, mats, ao } = slotMaterials({ toon, D, layer }), partSlot = V(cfg.parts);
  const skip = V(cfg.skipPrefix), made = [];
  gltf.scene.traverse(o => {
    if (!o.isMesh || skip.some(p => o.name.startsWith(p))) return;
    const slot = partSlot[o.name]; if (!slot) throw new Error(`glb part ${o.name} has no slot in aventador-blender.json parts`);
    const see = V(cfg.slots)[slot].finish === 'glass', g = see ? new THREE.Mesh(o.geometry, mats[slot]) : inked(o.geometry, mats[slot], V(ink.partThin ?? ink.bodyThin), V(ink.partThick ?? ink.bodyThick));
    if (see) g.userData.mesh = g;
    g.name = o.name; g.userData.mesh.name = o.name; g.userData.mesh.userData.slot = slot;
    g.position.copy(o.getWorldPosition(new THREE.Vector3())); g.quaternion.copy(o.getWorldQuaternion(new THREE.Quaternion()));
    body.add(g); made.push(g.userData.mesh);
  });
  const byPaint = Object.fromEntries(Object.entries(V(cfg.meshSlots)).map(([k, slot]) => [new THREE.Color(V(D.paint[k])).getHex(), slot]));
  if (on.colour) rig.traverse(o => { const slot = o.isMesh && !o.material.userData?.ink && !o.userData.slot && byPaint[o.material.color?.getHex()]; if (slot) { o.material = mats[slot]; o.userData.slot = slot; } });
  rig.userData.bodyParts = made.map(m => m.name);
  rig.userData.layer = { name: layer, on, ao };
  let tris = 0; const seen = new Set();
  rig.traverse(o => { if (o.isMesh && !o.material.userData?.ink && !seen.has(o.geometry)) { seen.add(o.geometry); tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
  rig.userData.tris = tris;
  rig.userData.measure = unionMesh(made, body, made[0].material);
  body.add(rig.userData.measure);
  return rig;
}

export function build(K, deps) {
  const D = deps.design || baseDesign();
  return buildAventadorBlender(K, deps, D, deps.toon.car.pack);
}
