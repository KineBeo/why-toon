// A vehicle prop declares who sits in it (spec.occupants). The occupant envelope is every point the seated head and its headwear can reach: the declared casts, their hat shapes,
// and the declared motion ranges (body roll, twist, chest lean, head yaw, pitch, roll), swept corner by corner on the real rig, in the prop frame. The prop builder fits its cabin to it.
import * as THREE from 'three';
import { makeRig } from './rig.js';
import { resolveBody } from './resolve.js';
import { castRefs, partFile, partKey } from './costume.js';
import { headwearShapes } from './headwear.js';

const DEG = Math.PI / 180, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const val = o => (o && typeof o === 'object' && 'value' in o ? o.value : o);
export const MOTION_TRACKS = { bodyRollDeg: 'roll', twistDeg: 'twist', chestLeanDeg: 'chestLean', leanDeg: 'lean' };
export const HEAD_TRACKS = { headYawDeg: 0, headPitchDeg: 1, headRollDeg: 2 };

export async function castOccupant(read, style, castFile) {
  const cast = await read(castFile), body = resolveBody(style, cast), shapes = [];
  for (const r of castRefs(cast).filter(x => x.kind === 'headwear')) shapes.push(...headwearShapes(await read(partFile(r.kind, r.id)), r.sizes));
  return { castFile, cast, body, shapes };
}

// the head and hat points of one occupant at one pose, prop frame
function pointsAt(rig, anchor, shapes, pose) {
  const P = { x: 0, y: 0, z: 0, yaw: 0, ...pose };
  rig.setBody(P);
  const mid = rig.P.hip_R.clone().add(rig.P.hip_L).multiplyScalar(0.5); rig.root.parent.worldToLocal(mid); P.x -= mid.x; P.y -= mid.y; P.z -= mid.z; rig.setBody(P);
  rig.root.updateMatrixWorld(true);
  const hc = rig.J.headCenter, R = rig.D.R, out = [], ball = (c, r) => { for (const a of AXES) out.push(c.clone().addScaledVector(V(...a), r)); };
  ball(hc.getWorldPosition(V()), R);
  for (const s of shapes) for (const e of [s.a, s.b]) ball(hc.localToWorld(V(...e.map(v => v * R))), s.r * R);
  return out;
}

export function sweep(occ, seat, motion, margin = 0) {
  const rig = makeRig(occ.body.params), anchor = new THREE.Object3D();
  anchor.position.set(...seat); anchor.add(rig.root); anchor.updateMatrixWorld(true);
  const lim = k => (val(motion[k]) || [0, 0]).map(d => d * DEG), keys = ['bodyRollDeg', 'twistDeg', 'chestLeanDeg', 'leanDeg', 'headYawDeg', 'headPitchDeg', 'headRollDeg'];
  const pts = [];
  for (let m = 0; m < 2 ** keys.length; m++) {
    const v = Object.fromEntries(keys.map((k, i) => [k, lim(k)[(m >> i) & 1]]));
    pts.push(...pointsAt(rig, anchor, occ.shapes, { roll: v.bodyRollDeg, twist: v.twistDeg, chestLean: v.chestLeanDeg, lean: v.leanDeg, head: [v.headYawDeg, v.headPitchDeg, v.headRollDeg] }));
  }
  const s = V(...seat);
  return pts.map(p => p.sub(s).multiplyScalar(1 + margin).add(s).toArray());
}

// the envelope of every occupant of a prop: { id, socket, headRoom, points }, points in the prop frame
export async function occupantEnvelopes(spec, { read, style }) {
  const out = [];
  for (const o of spec.occupants || []) {
    const seat = spec.sockets[o.socket], points = [];
    for (const f of o.casts) points.push(...sweep(await castOccupant(read, style, f), seat, o.motion, val(o.sizeMargin) || 0));
    out.push({ id: o.id, socket: o.socket, headRoom: val(o.headRoom), points });
  }
  return out;
}

// motion ranges the acting file asks of its body against the declared envelope, degrees
export function motionFindings(acting, motion) {
  const out = [], within = (name, v) => { const [lo, hi] = val(motion[name]); if (v < lo - 0.1 || v > hi + 0.1) out.push(`acting asks ${name} ${v.toFixed(1)} deg, outside the occupant envelope [${lo}, ${hi}]`); };
  for (const [name, track] of Object.entries(MOTION_TRACKS)) for (const k of acting.tracks[track] || []) within(name, k[1] / DEG);
  for (const [name, i] of Object.entries(HEAD_TRACKS)) for (const k of acting.tracks.head || []) within(name, k[1][i] / DEG);
  return [...new Set(out)];
}

// findings that a cast and its acting cannot sit in a prop: the cast is not an occupant, the mount is not the occupant's socket, the motion leaves the envelope
export function seatFindings(spec, castFile, acting) {
  const out = [];
  if (!spec.occupants || !acting.mount) return out;
  const occ = spec.occupants.find(o => o.socket === acting.mount);
  if (!occ) return [`acting.mount "${acting.mount}" is not the seat of any occupant of the prop`];
  if (!occ.casts.includes(castFile)) out.push(`cast "${castFile}" is not a declared occupant (${occ.casts.join(', ')}): the cabin is not fitted to it`);
  return [...out, ...motionFindings(acting, occ.motion)];
}
