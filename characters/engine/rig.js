// Frame: +z is the character's front, y up, +x its LEFT (so its right side is -x).
// Joints (Object3D, world matrices valid after solve): root, hips, chest, neck, head, headShape (squash pivot), headCenter.
// Joint points (Vector3, world): shoulder_R/L, elbow_R/L, wrist_R/L, hip_R/L, knee_R/L, ankle_R/L.
// Sockets (Object3D): head_top, hand_R, hand_L (oriented by the pose), back.
//
// Pose (what engine/player.js hands in, already in metres for THIS body):
//   { x, z, y, yaw, crouch, lean, roll, twist, chestLean, head:[yaw,pitch,roll], squash, bodySquash,
//     feet:[R, L] (world Vector3), hands:[{ pos, quat }, { pos, quat }] (world), bend:[R, L] (elbow hint, body-local) }
import * as THREE from 'three';

export function makeRig(body) {
  const sc = body.scales, pr = body.proportions, po = body.posture, H = sc.height;
  const D = {
    H, R: pr.headRadius * H * sc.headSize,
    hipY: pr.hipHeight * H, torsoH: pr.torso * H,
    bodyR: pr.bodyRadius * H * sc.girth, bodyDepth: pr.bodyDepth,
    legLen: pr.hipHeight * H * pr.legLengthFactor, armLen: pr.arm * H * sc.armScale,
    hipX: pr.hipHalfWidth * H * sc.girth, shoulderX: pr.shoulderHalfWidth * H * sc.girth, shoulderY: pr.shoulderLevel,
    legR: pr.legRadius * H / pr.referenceHeight * Math.sqrt(sc.girth), armR: pr.armRadius * H / pr.referenceHeight * Math.sqrt(sc.girth), handR: pr.handRadius * H / pr.referenceHeight,
    refH: pr.referenceHeight, headCenterRatio: pr.headCenterRatio, chestPivot: pr.chestPivot, neckPivot: pr.neckPivot, backAt: pr.backSocketHeight,
    hipTwist: pr.hipTwistShare, chestTwist: pr.chestTwistShare, hipJoint: pr.hipJointHeight, armBend: [pr.armBendHint.R, pr.armBendHint.L], legBendSide: pr.legBendSide,
    footSpacing: pr.stanceFootSpacing, footStagger: pr.stanceFootStagger, stoop: po.backStoop, headForward: po.headForward, stepLength: po.stepLength,
  };
  const O = () => { const o = new THREE.Object3D(); o.rotation.order = 'YXZ'; return o; };
  const root = O(), hips = O(), chest = O(), neck = O(), head = O(), headShape = O(), headCenter = O();
  const head_top = O(), back = O(), hand_R = O(), hand_L = O();
  root.add(hips); hips.add(chest); chest.add(neck); neck.add(head); head.add(headShape); headShape.add(headCenter);
  headCenter.position.y = D.R * D.headCenterRatio; headCenter.add(head_top); head_top.position.y = D.R;
  chest.position.y = D.torsoH * D.chestPivot; neck.position.y = D.torsoH * D.neckPivot;
  chest.add(back); back.position.set(0, D.torsoH * D.backAt, -D.bodyR * D.bodyDepth);
  const worldPosedSockets = [hand_R, hand_L];
  root.add(...worldPosedSockets);
  const J = { root, hips, chest, neck, head, headShape, headCenter };
  const S = { head_top, back, hand_R, hand_L };
  const P = {}, CV = {};
  for (const k of ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle']) for (const s of ['R', 'L']) P[`${k}_${s}`] = new THREE.Vector3();

  const v = new THREE.Vector3(), q = new THREE.Quaternion(), mInv = new THREE.Matrix4();
  function setBody(p) {
    root.position.set(p.x, p.y || 0, p.z); root.rotation.set(0, p.yaw, 0);
    hips.position.set(0, D.hipY - (p.crouch || 0) * D.hipY, 0);
    hips.rotation.set(p.lean || 0, (p.twist || 0) * D.hipTwist, p.roll || 0);
    chest.rotation.set((p.chestLean || 0) + D.stoop, (p.twist || 0) * D.chestTwist, 0);
    const bs = p.bodySquash || 1; hips.scale.set(1 / Math.sqrt(bs), bs, 1 / Math.sqrt(bs));
    head.rotation.set(p.head[1] + D.headForward, p.head[0], p.head[2]);
    head.scale.set(Math.sqrt(bs), 1 / bs, Math.sqrt(bs));
    const s = p.squash || 1; headShape.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
    root.updateMatrixWorld(true);
    for (const [k, sgn] of [['R', -1], ['L', 1]]) {
      P[`shoulder_${k}`].set(sgn * D.shoulderX, D.torsoH * D.shoulderY - D.torsoH * D.chestPivot, 0).applyMatrix4(chest.matrixWorld);
      P[`hip_${k}`].set(sgn * D.hipX, D.hipJoint, 0).applyMatrix4(hips.matrixWorld);
    }
  }
  function setLimbs(p) {
    const fwd = v.set(0, 0, 1).applyQuaternion(hips.getWorldQuaternion(q)).clone();
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    for (const [i, k, sgn] of [[0, 'R', -1], [1, 'L', 1]]) {
      const h = p.hands[i], a = P[`shoulder_${k}`];
      P[`wrist_${k}`].copy(h.pos);
      const b = p.bend?.[i] || D.armBend[i];
      const bend = side.clone().multiplyScalar(sgn * b[0]).add(new THREE.Vector3(0, b[1], 0)).add(fwd.clone().multiplyScalar(b[2]));
      CV[`arm_${k}`] = arcCurve(a, h.pos, D.armLen, bend); P[`elbow_${k}`].copy(CV[`arm_${k}`].getPoint(0.5));
      const sock = k === 'R' ? hand_R : hand_L;
      sock.position.copy(h.pos); if (h.quat) sock.quaternion.copy(h.quat);
      const f = p.feet[i]; P[`ankle_${k}`].copy(f);
      CV[`leg_${k}`] = arcCurve(P[`hip_${k}`], f, D.legLen, fwd.clone().add(side.clone().multiplyScalar(sgn * D.legBendSide))); P[`knee_${k}`].copy(CV[`leg_${k}`].getPoint(0.5));
    }
    mInv.copy(root.matrixWorld).invert();
    for (const s of worldPosedSockets) {
      if (s.parent !== root) throw new Error('rig: hand socket must be a child of root to convert its world pose to root-local');
      s.position.applyMatrix4(mInv); s.quaternion.premultiply(q.setFromRotationMatrix(mInv));
    }
    root.updateMatrixWorld(true);
  }
  function stance(x, z, yaw, spread, stagger) {
    const left = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    return [-1, 1].map((s, i) => new THREE.Vector3(x, 0, z).addScaledVector(left, s * D.hipX * spread * D.footSpacing).addScaledVector(fwd, (i ? -1 : 1) * (stagger * D.stepLength) / 2 + (i ? D.footStagger : -D.footStagger)));
  }
  const attach = { head: headCenter, torso: hips, hands: root, limbs: root, feet: root };
  return { D, J, S, P, CV, attach, setBody, setLimbs, stance, root };
}

export function arcCurve(a, b, L, bend) {
  const chord = b.clone().sub(a), c = chord.length();
  const n = bend.clone().sub(chord.clone().multiplyScalar(bend.dot(chord) / (c * c || 1))).normalize();
  const h = Math.sqrt(Math.max(0, (L * L - c * c) * 3 / 16));
  const ctrl = a.clone().add(b).multiplyScalar(0.5).add(n.multiplyScalar(2 * h));
  return new THREE.QuadraticBezierCurve3(a.clone(), ctrl, b.clone());
}
