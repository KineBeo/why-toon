import * as THREE from 'three';
import path from 'path';
import { pathToFileURL } from 'url';
import { GATE_DIR, readJson, loadStyle } from './specs.mjs';
import { resolveRules } from '../../engine/resolve.js';
import { makeToon } from '../../engine/toon.js';

const ROOT = path.join(GATE_DIR, '..');
const imp = rel => import(pathToFileURL(path.join(ROOT, rel)).href);

export async function buildWorldProp(root, rel, spec) {
  const K = await import(pathToFileURL(path.join(root, '../world/kit/craft/index.js')).href);
  const { rng } = await import(pathToFileURL(path.join(root, '../world/kit/engine/rng.js')).href);
  const { build } = await import(pathToFileURL(path.join(root, rel.replace(/\.json$/, '.js'))).href);
  const { toon, inked } = makeToon(resolveRules(loadStyle(root), 'look').params);
  return build(K, { toon, inked, spec, rng });
}

export function meshPoints(obj, { skipInk = true } = {}) {
  const pts = [], v = new THREE.Vector3();
  obj.updateMatrixWorld(true);
  const inv = obj.matrixWorld.clone().invert();
  obj.traverse(o => {
    if (!o.isMesh || (skipInk && o.material?.userData?.ink) || o.isInstancedMesh) return;
    const m = inv.clone().multiply(o.matrixWorld), P = o.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); pts.push(v.x, v.y, v.z); }
  });
  return new Float32Array(pts);
}

export function landAngle(pts, hinge, axis) {
  const q = new THREE.Quaternion(), v = new THREE.Vector3();
  const lowest = a => { q.setFromAxisAngle(axis, a); let lo = Infinity; for (let i = 0; i < pts.length; i += 3) { v.set(pts[i] - hinge.x, pts[i + 1] - hinge.y, pts[i + 2] - hinge.z).applyQuaternion(q); lo = Math.min(lo, v.y + hinge.y); } return lo; };
  let a = 0, b = Math.PI / 2;
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (lowest(m) > 0) a = m; else b = m; }
  return a;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rel = process.argv[2] || 'props/orange-tree.json', spec = readJson(path.join(ROOT, rel));
  const K = await imp('../world/kit/craft/index.js'), { rng } = await imp('../world/kit/engine/rng.js'), { treeField } = await imp(rel.replace(/\.json$/, '.js'));
  const T = treeField(K, rng, spec.sculpt.seed);
  let top = 0; const h = 0.01; for (let x = -2; x <= 2; x += h) for (let z = -2; z <= 2; z += h) { let y = 4; while (y > top && T.f({ x, y, z }) > 0) y -= h; if (T.f({ x, y, z }) <= 0) top = Math.max(top, y); }
  console.log(`sculpt top ${top.toFixed(3)} (sculpt units, 1 cm probe)`);
  const g = await buildWorldProp(ROOT, rel, spec), U = g.userData;
  const box = new THREE.Box3().setFromObject(U.measure);
  console.log(`built height ${(box.max.y - box.min.y).toFixed(3)} m, scale ${U.scale.toFixed(4)}, trunk radius at the notch ${U.trunkRadius.toFixed(3)} m, tris ${U.tris}`);
  const up = new THREE.Group(); up.add(U.parts.crown.clone()); const pts = meshPoints(up);
  let vol = 0, cx = 0, cy = 0, cz = 0; const s = 0.04, F = U.field.top;
  for (let x = -2.6; x <= 2.6; x += s) for (let y = spec.chop.heightM; y <= spec.realSize.length + 0.1; y += s) for (let z = -2.6; z <= 2.6; z += s) if (F({ x, y, z }) < 0) { vol++; cx += x; cy += y; cz += z; }
  const com = new THREE.Vector3(cx / vol, cy / vol, cz / vol);
  console.log(`upper part centre of volume ${com.toArray().map(v => v.toFixed(3))}, distance to hinge ${com.distanceTo(U.hinge).toFixed(3)} m`);
  console.log(`land angle ${landAngle(pts, U.hinge, U.fallAxis).toFixed(4)} rad`);
  const q = new THREE.Quaternion().setFromAxisAngle(U.fallAxis, spec.fall.restRad), v = new THREE.Vector3(), trunk = new THREE.Group(); trunk.add(U.parts.bandHigh().clone());
  const tp = meshPoints(trunk); let low = Infinity;
  for (let i = 0; i < tp.length; i += 3) { v.set(tp[i] - U.hinge.x, tp[i + 1] - U.hinge.y, tp[i + 2] - U.hinge.z).applyQuaternion(q); low = Math.min(low, v.y + U.hinge.y); }
  console.log(`rest ${spec.fall.restRad} rad: lowest trunk-band vertex ${low.toFixed(3)} m above the ground before the slide, so the butt drops ${(low - spec.fall.crushFloorM).toFixed(3)} m to lie on the leaf bed`);
  const face = U.face;
  for (const r of [0.9, 1.1, 1.3, 1.5]) { let y = 0; while (y < 4.6 && U.field.full({ x: face.x * r, y, z: face.z * r }) > 0) y += 0.01; console.log(`canopy bottom ${r} m out toward the chopper: ${y.toFixed(2)} m`); }
}
