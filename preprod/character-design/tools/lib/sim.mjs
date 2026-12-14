import * as THREE from 'three';
import path from 'path';
import { pathToFileURL } from 'url';
import { FPS } from './specs.mjs';
import { hold } from '../../engine/hold.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const imp = (root, rel) => import(pathToFileURL(path.join(root, rel)).href);

export async function loadEngine(root) {
  const [{ makeRig }, { makePlayer }] = await Promise.all([imp(root, 'engine/rig.js'), imp(root, 'engine/player.js')]);
  const { makeShotCamera } = await imp(root, 'engine/camera.js');
  const vehicle = await imp(root, 'engine/vehicle.js');
  return { makeRig, makePlayer, makeShotCamera, vehicle };
}

export function makeProp(spec) {
  const prop = new THREE.Object3D();
  prop.userData.sockets = Object.fromEntries(Object.entries(spec.sockets).map(([k, v]) => [k, V(...v)]));
  for (const [k, d] of Object.entries(spec.derivedSockets || {})) prop.userData.sockets[k] = prop.userData.sockets[d.from].clone().add(V(...d.offset));
  return prop;
}

const snapV = v => v.clone();
const spinAngle = w => { const r = w.hub.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(w.spin.getWorldQuaternion(new THREE.Quaternion())); return 2 * Math.atan2(r.x, r.w); };
const scaleVolume = o => o.scale.x * o.scale.y * o.scale.z;

export function simulate(engine, { body, rules, acting, marks, propSpec, t0, frames, cameraSpec = null, motionSpec = null, held = [], headwear = [] }) {
  const rig = engine.makeRig(body);
  const prop = propSpec.vehicle ? engine.vehicle.makeVehicleRig(propSpec) : makeProp(propSpec);
  rig.root.updateMatrixWorld(true);
  if (acting.mount) prop.userData.anchors[acting.mount].add(rig.root); else if (!propSpec.vehicle) hold(rig, prop, acting.propHand ?? 'R', acting.propGrip, propSpec);
  const extras = held.map(h => ({ id: h.spec.id, prop: hold(rig, makeProp(h.spec), h.hand, h.grip, h.spec) }));
  const player = engine.makePlayer(acting, marks, rules.acting);
  const motion = motionSpec ? engine.vehicle.makeVehicleMotion(motionSpec, player.T) : null;
  const camera = cameraSpec ? engine.makeShotCamera(cameraSpec, player.T, rules.camera, FPS, motion?.at) : null;
  const out = [];
  const q = new THREE.Quaternion();
  for (let f = 0; f < frames; f++) {
    const clipT = f / FPS, t = t0 + clipT;
    const vs = motion ? motion.at(t) : null;
    if (vs) engine.vehicle.poseVehicle(prop, vs);
    const P = player.apply(t, rig, prop);
    prop.updateMatrixWorld(true);
    const points = {};
    for (const k of Object.keys(rig.P)) points[k] = snapV(rig.P[k]);
    const sock = {};
    for (const k of Object.keys(prop.userData.sockets)) sock[k] = engine.vehicle.socketWorld(prop, k);
    for (const x of extras) for (const k of Object.keys(x.prop.userData.sockets)) sock[`${x.id}.${k}`] = engine.vehicle.socketWorld(x.prop, k);
    const headCenter = rig.J.headCenter.getWorldPosition(V());
    const headFwd = V(0, 0, 1).applyQuaternion(rig.J.headCenter.getWorldQuaternion(q));
    const frame = {
      f, t, clipT, face: P.face, kick: P.kick, points, sock, headCenter, headFwd,
      hips: { pos: rig.J.hips.getWorldPosition(V()), up: V(0, 1, 0).applyQuaternion(rig.J.hips.getWorldQuaternion(q)) },
      quat: { hips: rig.J.hips.quaternion.clone(), chest: rig.J.chest.quaternion.clone(), head: rig.J.head.quaternion.clone() },
      euler: { head: [rig.J.head.rotation.y, rig.J.head.rotation.x, rig.J.head.rotation.z], hips: [rig.J.hips.rotation.x, rig.J.hips.rotation.y, rig.J.hips.rotation.z], chest: [rig.J.chest.rotation.x, rig.J.chest.rotation.y] },
      chestQuat: rig.J.chest.getWorldQuaternion(new THREE.Quaternion()),
      volume: { headShape: scaleVolume(rig.J.headShape), hips: scaleVolume(rig.J.hips), head: scaleVolume(rig.J.head) },
      cam: camera ? camera.at(clipT, P.kick) : null,
      hat: headwear.map(h => { const hc = rig.J.headCenter, R = rig.D.R; return { id: h.id, a: hc.localToWorld(V(...h.a.map(v => v * R))), b: hc.localToWorld(V(...h.b.map(v => v * R))), r: h.r * R }; }),
      solidInv: (prop.userData.parts?.body ?? prop).matrixWorld.clone().invert(),
      propMatrix: prop.matrixWorld.clone(),
      vehicle: vs ? { state: vs, wheels: prop.userData.wheels.map(w => ({ name: w.name, matrix: w.spin.matrixWorld.clone(), angle: spinAngle(w) })) } : null,
    };
    out.push(frame);
  }
  return { frames: out, rig, player, prop };
}

export const lerpFrames = n => n;
