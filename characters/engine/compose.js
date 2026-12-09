import { makeRig } from './rig.js';
import { makeVehicleRig, socketWorld } from './vehicle.js';

const may = (item, archetype) => !item.allowedArchetypes || item.allowedArchetypes.includes(archetype);

export function seatedReach(body, prop) {
  const R = prop.seatedReach, car = makeVehicleRig(prop), rig = makeRig(body);
  car.updateMatrixWorld(true); car.userData.anchors[R.mount].add(rig.root);
  const P = { x: 0, y: 0, z: 0, yaw: 0, head: [0, 0, 0] };
  rig.setBody(P);
  const mid = rig.P.hip_R.clone().add(rig.P.hip_L).multiplyScalar(0.5);
  rig.root.parent.worldToLocal(mid); P.x -= mid.x; P.y -= mid.y; P.z -= mid.z; rig.setBody(P);
  const hip = rig.P.hip_R.clone().add(rig.P.hip_L).multiplyScalar(0.5);
  const hands = R.hands.map(name => { const g = socketWorld(car, name), s = rig.P.shoulder_R.distanceTo(g) < rig.P.shoulder_L.distanceTo(g) ? rig.P.shoulder_R : rig.P.shoulder_L; return { name, ratio: s.distanceTo(g) / rig.D.armLen }; });
  const feet = R.feet.map(name => ({ name, ratio: hip.distanceTo(socketWorld(car, name)) / rig.D.legLen }));
  return { hands, feet };
}

export function compositionFindings({ cast, height, acting, actingName, prop, propName, parts, body = null }) {
  const out = [], a = cast.archetype, list = x => x.allowedArchetypes.join(', ');
  if (!may(acting, a)) out.push(`composition: clip "${actingName}" is not allowed for body type "${a}" (allowed: ${list(acting)})`);
  if (prop) {
    if (!may(prop, a)) out.push(`composition: prop "${propName}" is not allowed for body type "${a}" (allowed: ${list(prop)})`);
    if (typeof prop.minBodyHeight === 'number' && height < prop.minBodyHeight) out.push(`composition: prop "${propName}" needs a body at least ${prop.minBodyHeight} m tall, this ${a} is ${height} m`);
    if (prop.seatedReach && acting.mount && body) {
      const r = seatedReach(body, prop);
      for (const x of [...r.hands.map(h => ({ ...h, limb: 'arm' })), ...r.feet.map(f => ({ ...f, limb: 'leg' }))]) if (x.ratio > 1) out.push(`composition: seated in "${propName}", this ${a}'s ${x.limb} reaches ${x.name} only at ${x.ratio.toFixed(2)} x its length`);
    }
  }
  for (const [key, part] of Object.entries(parts)) if (!may(part, a)) out.push(`composition: part "${key}" is not allowed for body type "${a}" (allowed: ${list(part)})`);
  return out;
}
