import * as THREE from 'three';
import { socketWorld } from './vehicle.js';

const EASE_BACK = { cubic: 2.7, quadratic: 1.7 };
const DEFAULT_DURATION_S = 10;
const RECOIL_JITTER_SEED_OFFSET = 99;
const TAIL_SIDE_PHASE = 1;

const easings = () => ({
  lin: x => x, eio: x => x < .5 ? 2 * x * x : 1 - 2 * (1 - x) ** 2, eo: x => 1 - (1 - x) ** 2, ei: x => x * x,
  snap: x => 1 - Math.pow(1 - x, 4), back: x => 1 + EASE_BACK.cubic * (x - 1) ** 3 + EASE_BACK.quadratic * (x - 1) ** 2,
});
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const chestToWorld = (chestQuat, armLen, v) => v.multiplyScalar(armLen).applyQuaternion(chestQuat);
function hash(n) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }

// AC-6 G12 SLICE-4 GAIT: gait = how a figure moves, the acting clip = what it does. gait is one style of style/gait.json (resolved by
// engine/dress.js with its fullSpeed and speedWindowS), or null: the clip exactly as acted. The style adds offsets on top of the clip's
// pose and never moves the path (x, z, yaw) or a socket-held hand. Travel terms are weighted by the position track's own speed.
const gaitPose = (G, P, t, BR, breathe, move, hop) => {
  const b = (G.breathe ?? 1) - 1;
  P.lean += (G.lean ?? 0) + (G.travelLean ?? 0) * move;
  P.chestLean += (G.chestLean ?? 0) - b * BR.chestLeanRad * breathe;
  P.head[1] += (G.headPitch ?? 0) + b * BR.headPitchRad * breathe;
  P.crouch += b * BR.crouchFrac * breathe + (G.travelCrouch ?? 0) * move;
  P.bodySquash *= 1 + b * BR.bodySquashFrac * breathe;
  if (G.sway) P.roll += G.sway.rad * Math.sin(2 * Math.PI * t / G.sway.periodS);
  P.y += ((G.bounce ?? 1) - 1) * hop * move;
};

export function makePlayer(A, marks, rules, gait = null) {
  const E = easings(), RC = rules.recoil, BR = rules.breathe, TL = rules.tail, noBlinkFace = new RegExp(rules.blink.noBlinkFacePattern);
  const T = v => { if (typeof v === 'number') return v; const m = /^([A-Za-z]+)([+-][\d.]+)?$/.exec(v); if (!m || !(m[1] in marks)) throw new Error(`acting: unknown time "${v}"`); return marks[m[1]] + (m[2] ? +m[2] : 0); };
  const tracks = {};
  for (const [k, keys] of Object.entries(A.tracks)) tracks[k] = k === 'blinks' ? keys.map(T) : keys.map(([t, v, e]) => [T(t), v, e]);
  for (const [k, keys] of Object.entries(tracks)) if (k !== 'blinks') for (let i = 1; i < keys.length; i++) if (keys[i][0] < keys[i - 1][0]) throw new Error(`acting: ${k} key ${i} goes back in time`);
  const events = A.events.map(e => ({ ...e, t: T(e.t) }));
  const shots = [];
  for (const e of events) if (e.type === 'burst') for (let i = 0; i < e.rounds; i++) shots.push(e.t + i / e.rate);
  const num = (keys, t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 0; i < keys.length - 1; i++) { const [t0, v0] = keys[i], [t1, v1, e] = keys[i + 1];
      if (t <= t1) { const u = E[e || 'eio'](clamp((t - t0) / (t1 - t0 || 1))); return Array.isArray(v0) ? v0.map((a, j) => a + (v1[j] - a) * u) : v0 + (v1 - v0) * u; } }
    return keys[keys.length - 1][1];
  };
  const pick = (keys, t) => { let k = keys[0]; for (const x of keys) if (t >= x[0]) k = x; return k; };
  const kick = t => { let k = 0, jx = 0, jz = 0; for (let i = 0; i < shots.length; i++) { const d = t - shots[i]; if (d >= 0 && d < RC.windowS) { const e = Math.exp(-d / RC.decayS) * Math.min(1, d / RC.attackS + RC.attackFloor); k += e; jx += e * (hash(i) - .5); jz += e * (hash(i + RECOIL_JITTER_SEED_OFFSET) - .5); } } return { k, jx, jz }; };

  function faceAt(t) {
    const [t0, v] = pick(tracks.face, t);
    if (typeof v === 'string') return v;
    return v.cycle[Math.floor((t - t0) / v.every + 1e-6) % v.cycle.length];
  }

  function apply(t, rig, prop) {
    const D = rig.D, { k, jx, jz } = kick(t);
    const breathe = Math.sin(2 * Math.PI * t / BR.periodS);
    const [x, z] = tracks.position ? num(tracks.position, t) : A.position;   // an optional position track (AC-6 G10: a run travels)
    const head = num(tracks.head, t).slice();
    head[1] += BR.headPitchRad * breathe - RC.headPitchRad * k; head[2] += RC.headRollRad * jx * k;
    const P = {
      x: x + RC.positionM * jx, z: z + RC.positionM * jz, yaw: num(tracks.yaw, t) + RC.yawRad * jx * k,
      crouch: (tracks.hipHeight ? 1 - (num(tracks.hipHeight, t) * D.legLen - D.hipJoint) / D.hipY : num(tracks.crouch, t)) + BR.crouchFrac * breathe + RC.crouchFrac * k, lean: num(tracks.lean, t) - RC.leanRad * k, roll: num(tracks.roll, t) + RC.rollRad * jz * k,
      twist: num(tracks.twist, t), chestLean: num(tracks.chestLean, t) - BR.chestLeanRad * breathe - RC.chestLeanRad * k,
      head, squash: num(tracks.squash, t) * (1 - RC.squashFrac * Math.min(k, 1)), bodySquash: num(tracks.bodySquash, t) * (1 + BR.bodySquashFrac * breathe),
    };
    const [spread, stagger, hop] = num(tracks.stance, t);
    P.y = hop;
    const G = gait;
    const move = G && tracks.position ? (([x0, z0], [x1, z1]) => clamp(Math.hypot(x1 - x0, z1 - z0) / G.speedWindowS / G.fullSpeed))(num(tracks.position, t - G.speedWindowS / 2), num(tracks.position, t + G.speedWindowS / 2)) : 0;
    if (G) gaitPose(G, P, t, BR, breathe, move, hop);
    const swingHand = (p, shoulder) => { if (!G || !move || (G.armSwing ?? 1) === 1) return p; const f = new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw)); return p.addScaledVector(f, p.clone().sub(shoulder).dot(f) * (G.armSwing - 1) * move); };
    rig.setBody(P);
    if (A.mount) {
      const mid = rig.P.hip_R.clone().add(rig.P.hip_L).multiplyScalar(0.5);
      rig.root.parent.worldToLocal(mid); P.x -= mid.x; P.y -= mid.y; P.z -= mid.z;
      rig.setBody(P);
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(rig.root.getWorldQuaternion(new THREE.Quaternion()));
      P.footYaw = [Math.atan2(fwd.x, fwd.z), Math.atan2(fwd.x, fwd.z)];
    }
    const chest = rig.J.chest, cq = chest.getWorldQuaternion(new THREE.Quaternion());
    const surfaceAt = (v, origin, unit) => {
      const left = new THREE.Vector3(Math.cos(P.yaw), 0, -Math.sin(P.yaw)), fwd = new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
      return new THREE.Vector3(origin.x, v.height * D.H, origin.z).addScaledVector(left, v.side * unit).addScaledVector(fwd, v.forward * unit);
    };
    const sideAt = (keys, shoulder, unit = D.armLen) => {
      const L = pick(keys, t), Ln = keys[keys.indexOf(L) + 1];
      const pt = v => typeof v === 'string' ? socketWorld(prop, v) : Array.isArray(v) ? shoulder.clone().add(chestToWorld(cq, unit, new THREE.Vector3(...v))) : surfaceAt(v, shoulder, unit);
      let p = pt(L[1]);
      if (Ln) p = p.lerp(pt(Ln[1]), E[Ln[2] || 'eio'](clamp((t - L[0]) / (Ln[0] - L[0] || 1))));
      return p;
    };
    const rootAt = new THREE.Vector3(P.x, 0, P.z);
    P.feet = tracks.footR && tracks.footL ? [sideAt(tracks.footR, rootAt, D.legLen), sideAt(tracks.footL, rootAt, D.legLen)] : rig.stance(P.x, P.z, P.yaw, spread, stagger).map(f => { f.y = hop * rules.hopFootShare; return f; });
    const aimL = tracks.aimL ? num(tracks.aimL, t) : [0, 0, 0];
    const aqL = cq.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-aimL[1], aimL[0], aimL[2], 'YXZ')));
    const placeHand = (sock, pos, quat) => {
      sock.position.copy(pos); sock.quaternion.copy(quat); sock.parent.worldToLocal(sock.position);
      sock.quaternion.premultiply(sock.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
      sock.updateMatrixWorld(true);
    };
    const sockPt = name => { if (Array.isArray(name)) return rig.P.shoulder_L.clone().add(chestToWorld(cq, D.armLen, new THREE.Vector3(...name)));
      if (typeof name !== 'string') return surfaceAt(name, rig.P.shoulder_L, D.armLen);
      return socketWorld(prop, name); };
    const leftPoint = () => {
      const L = pick(tracks.handL, t), Ln = tracks.handL[tracks.handL.indexOf(L) + 1];
      let p = sockPt(L[1]);
      if (Ln) { const u = E[Ln[2] || 'eio'](clamp((t - L[0]) / (Ln[0] - L[0] || 1))); p = p.lerp(sockPt(Ln[1]), u); }
      return p;
    };
    const leftHolds = A.propHand === 'L';
    const freeL = tracks.handL.every(x => Array.isArray(x[1]));
    let handL = leftHolds ? leftPoint() : null;
    if (leftHolds && freeL) handL = swingHand(handL, rig.P.shoulder_L);
    if (leftHolds) placeHand(rig.S.hand_L, handL, aqL);
    const aim = num(tracks.aim, t), socketHandR = tracks.handR.some(x => !Array.isArray(x[1]));
    const h = socketHandR ? null : num(tracks.handR, t);
    const handR = socketHandR ? sideAt(tracks.handR, rig.P.shoulder_R) : swingHand(rig.P.shoulder_R.clone().add(chestToWorld(cq, D.armLen, new THREE.Vector3(h[0], h[1], h[2] - RC.handPullArm * k))), rig.P.shoulder_R);
    const aq = cq.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-(aim[1] + RC.aimPitchRad * k), aim[0] + RC.aimYawRad * jx * k, aim[2], 'YXZ')));
    placeHand(rig.S.hand_R, handR, aq);
    if (!leftHolds) handL = freeL ? swingHand(leftPoint(), rig.P.shoulder_L) : leftPoint();
    P.hands = [{ pos: handR, quat: aq }, { pos: handL, quat: aqL }];
    P.bend = [rules.armBend.R, rules.armBend.L];
    rig.setLimbs(P);
    P.face = faceAt(t);
    const blink = tracks.blinks.some(b => t >= b && t < b + rules.blink.durationS);
    P.blink = blink && !noBlinkFace.test(P.face);
    P.tail = [TL.swingAmp * Math.sin(2 * Math.PI * t / TL.swingPeriodS) + TL.kickRad * Math.min(k, 1) + TL.leanShare * clamp(P.lean), TL.sideAmp * Math.sin(2 * Math.PI * t / TL.sidePeriodS + TAIL_SIDE_PHASE) + TL.sideKickRad * jx * k];
    P.kick = k;
    P.t = t; P.travel = [x, z];   // the acting's own travel, without recoil jitter: what drives secondary motion (engine/secondary.js)
    return P;
  }
  return { apply, events, shots, T, marks, dur: A.dur || DEFAULT_DURATION_S };
}
