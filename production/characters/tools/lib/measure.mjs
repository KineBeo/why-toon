import * as THREE from 'three';
import { FPS, resolveTime } from './specs.mjs';

const deg = r => r * 180 / Math.PI;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const inRange = (t, a, b) => t >= a - 1e-9 && t <= b + 1e-9;

export function segmentDistance(p1, q1, p2, q2) {
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
  const cl = x => Math.max(0, Math.min(1, x));
  let s = den > 1e-12 ? cl((b * f - c * e) / den) : 0, t = e > 1e-12 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = a > 1e-12 ? cl(-c / a) : 0; } else if (t > 1) { t = 1; s = a > 1e-12 ? cl((b - c) / a) : 0; }
  return p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t));
}

export const timeOf = (v, marks) => resolveTime(v, marks);

export function contactGap(sim, acting, marks) {
  let worst = { value: 0, where: '' };
  for (const c of acting.intent.contacts) {
    const a = resolveTime(c.from, marks), b = resolveTime(c.to, marks);
    for (const fr of sim.frames) {
      if (!inRange(fr.t, a, b)) continue;
      const d = fr.points[`wrist_${c.hand}`].distanceTo(fr.sock[c.point]);
      if (d > worst.value) worst = { value: d, where: `${c.id} f${fr.f}` };
    }
  }
  return worst;
}

export function seatGap(sim, acting, marks) {
  let worst = { value: 0, where: '' };
  for (const c of acting.intent.seats || []) {
    const a = resolveTime(c.from, marks), b = resolveTime(c.to, marks);
    for (const fr of sim.frames) {
      if (!inRange(fr.t, a, b)) continue;
      const y = (fr.points.hip_R.y + fr.points.hip_L.y) / 2, d = Math.abs(y - c.height * sim.rig.D.legLen);
      if (d > worst.value) worst = { value: d, where: `${c.id} f${fr.f}` };
    }
  }
  return worst;
}

export function surfaceGap(sim, acting, marks) {
  let worst = { value: 0, where: '' };
  for (const c of acting.intent.surfaces || []) {
    const a = resolveTime(c.from, marks), b = resolveTime(c.to, marks);
    for (const fr of sim.frames) {
      if (!inRange(fr.t, a, b)) continue;
      const d = Math.abs(fr.points[`wrist_${c.hand}`].y - c.height * sim.rig.D.H);
      if (d > worst.value) worst = { value: d, where: `${c.id} f${fr.f}` };
    }
  }
  return worst;
}

export function touchGap(sim, acting, marks) {
  let worst = { value: 0, where: '' };
  for (const c of acting.intent.touches || []) {
    const a = resolveTime(c.from, marks), b = resolveTime(c.to, marks);
    for (const fr of sim.frames) {
      if (!inRange(fr.t, a, b)) continue;
      const tip = fr.sock[c.tool], d = typeof c.target === 'number' ? Math.abs(tip.y - c.target * sim.rig.D.H) : tip.distanceTo(fr.sock[c.target]);
      if (d > worst.value) worst = { value: d, where: `${c.id} f${fr.f}` };
    }
  }
  return worst;
}

export function reach(sim, D) {
  let arm = { value: 0, where: '' }, leg = { value: 0, where: '' };
  for (const fr of sim.frames) for (const s of ['R', 'L']) {
    const a = fr.points[`shoulder_${s}`].distanceTo(fr.points[`wrist_${s}`]) / D.armLen;
    const l = fr.points[`hip_${s}`].distanceTo(fr.points[`ankle_${s}`]) / D.legLen;
    if (a > arm.value) arm = { value: a, where: `arm_${s} f${fr.f}` };
    if (l > leg.value) leg = { value: l, where: `leg_${s} f${fr.f}` };
  }
  return { arm, leg };
}

export function footPlant(sim, acting, marks) {
  let ground = { value: 0, where: '' }, skate = { value: 0, where: '' };
  for (const p of acting.intent.plants) {
    const a = resolveTime(p.from, marks), b = resolveTime(p.to, marks);
    const fs = sim.frames.filter(fr => inRange(fr.t, a, b));
    if (!fs.length) continue;
    const home = fs[0].points[`ankle_${p.foot}`];
    for (const fr of fs) {
      const ank = fr.points[`ankle_${p.foot}`];
      const g = Math.abs(ank.y), s = Math.hypot(ank.x - home.x, ank.z - home.z);
      if (g > ground.value) ground = { value: g, where: `foot ${p.foot} f${fr.f}` };
      if (s > skate.value) skate = { value: s, where: `foot ${p.foot} f${fr.f}` };
    }
  }
  return { ground, skate };
}

const flex = (a, b, c) => deg(b.clone().sub(a).angleTo(b.clone().sub(c)));
export function jointAngles(fr) {
  const P = fr.points, e = fr.euler;
  const spineFwd = deg(e.hips[0] + e.chest[0]), twist = deg(e.hips[1] + e.chest[1]);
  return {
    neckYaw: deg(Math.abs(e.head[0])), neckDown: deg(e.head[1]), neckUp: deg(-e.head[1]), neckRoll: deg(Math.abs(e.head[2])),
    spineForward: spineFwd, spineBack: -spineFwd, spineSide: deg(Math.abs(e.hips[2])), spineTwist: Math.abs(twist),
    elbow_R: flex(P.shoulder_R, P.elbow_R, P.wrist_R), elbow_L: flex(P.shoulder_L, P.elbow_L, P.wrist_L),
    knee_R: flex(P.hip_R, P.knee_R, P.ankle_R), knee_L: flex(P.hip_L, P.knee_L, P.ankle_L),
  };
}

export function jointLimits(sim, limits) {
  const worst = { value: 0, where: '' };
  for (const fr of sim.frames) {
    const a = jointAngles(fr);
    const over = {
      neckYaw: a.neckYaw - limits.neck.yaw, neckDown: a.neckDown - limits.neck.pitchDown, neckUp: a.neckUp - limits.neck.pitchUp, neckRoll: a.neckRoll - limits.neck.roll,
      spineForward: a.spineForward - limits.spine.forward, spineBack: a.spineBack - limits.spine.back, spineSide: a.spineSide - limits.spine.side, spineTwist: a.spineTwist - limits.spine.twist,
      elbow_R: limits.elbow.minInterior - a.elbow_R, elbow_L: limits.elbow.minInterior - a.elbow_L, knee_R: limits.knee.minInterior - a.knee_R, knee_L: limits.knee.minInterior - a.knee_L,
    };
    for (const [k, v] of Object.entries(over)) if (v > worst.value) { worst.value = v; worst.where = `${k} f${fr.f}`; }
  }
  return worst;
}

function snapWindows(acting, marks, snapTail) {
  const wins = [];
  for (const [name, keys] of Object.entries(acting.tracks)) {
    if (name === 'blinks') continue;
    for (let i = 1; i < keys.length; i++) {
      const ease = keys[i][2];
      if (ease === 'snap' || ease === 'back') wins.push([resolveTime(keys[i - 1][0], marks), resolveTime(keys[i][0], marks) + snapTail]);
    }
  }
  for (const e of acting.events) {
    if (!acting.intent.snapEvents.includes(e.type)) continue;
    const t = resolveTime(e.t, marks), span = e.type === 'burst' ? (e.rounds - 1) / e.rate : 0;
    wins.push([t - snapTail, t + span + snapTail]);
  }
  return wins;
}

function angularSpeeds(a, b, armLen) {
  const dt = 1 / FPS, s = {};
  for (const k of ['hips', 'chest', 'head']) s[k] = deg(a.quat[k].angleTo(b.quat[k])) / dt;
  const ja = jointAngles(a), jb = jointAngles(b);
  for (const k of ['elbow_R', 'elbow_L', 'knee_R', 'knee_L']) s[k] = Math.abs(ja[k] - jb[k]) / dt;
  for (const side of ['R', 'L']) {
    const swing = fr => { const P = fr.points; return P[`elbow_${side}`].clone().sub(P[`shoulder_${side}`].clone().add(P[`wrist_${side}`]).multiplyScalar(0.5)); };
    s[`elbowSwing_${side}`] = swing(a).distanceTo(swing(b)) / armLen / dt;
  }
  return s;
}

export function popSpeed(sim, acting, marks, snapTail, armLen) {
  const wins = snapWindows(acting, marks, snapTail), worst = { angular: { value: 0, where: '' }, swing: { value: 0, where: '' } };
  const snapped = t => wins.some(([a, b]) => inRange(t, a, b));
  for (let i = 1; i < sim.frames.length; i++) {
    const a = sim.frames[i - 1], b = sim.frames[i];
    if (snapped(a.t) || snapped(b.t)) continue;
    for (const [k, v] of Object.entries(angularSpeeds(a, b, armLen))) { const w = k.startsWith('elbowSwing') ? worst.swing : worst.angular; if (v > w.value) { w.value = v; w.where = `${k} f${b.f}`; } }
  }
  return worst;
}

export function volumeDrift(sim) {
  const worst = { value: 0, where: '' };
  for (const fr of sim.frames) for (const [k, v] of Object.entries(fr.volume)) if (Math.abs(v - 1) > worst.value) { worst.value = Math.abs(v - 1); worst.where = `${k} f${fr.f}`; }
  return worst;
}

export function capsules(fr, D, propSpec) {
  const P = fr.points, up = fr.hips.up;
  const list = [
    { id: 'torso', a: fr.hips.pos, b: fr.hips.pos.clone().addScaledVector(up, D.torsoH), r: D.bodyR * D.bodyDepth, group: 'torso' },
    { id: 'head', a: fr.headCenter, b: fr.headCenter, r: D.R, group: 'head' },
  ];
  for (const s of ['R', 'L']) {
    list.push({ id: `upperArm_${s}`, a: P[`shoulder_${s}`], b: P[`elbow_${s}`], r: D.armR, group: `arm_${s}`, part: 'upper' });
    list.push({ id: `foreArm_${s}`, a: P[`elbow_${s}`], b: P[`wrist_${s}`], r: D.armR, group: `arm_${s}`, part: 'fore' });
    list.push({ id: `thigh_${s}`, a: P[`hip_${s}`], b: P[`knee_${s}`], r: D.legR, group: `leg_${s}`, part: 'upper' });
    list.push({ id: `shin_${s}`, a: P[`knee_${s}`], b: P[`ankle_${s}`], r: D.legR, group: `leg_${s}`, part: 'fore' });
  }
  for (const c of propSpec.collision || []) list.push({ id: 'prop', a: fr.sock[c.from], b: fr.sock[c.to], r: c.radius, group: 'prop' });
  return list;
}

export function interpenetration(sim, D, propSpec, allowed) {
  const worst = { value: 0, where: '' };
  const exempt = (x, y) => allowed.some(([p, q]) => (p === x.id && q === y.id) || (p === y.id && q === x.id));
  for (const fr of sim.frames) {
    const cs = capsules(fr, D, propSpec);
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const x = cs[i], y = cs[j];
      if (x.group === y.group || exempt(x, y)) continue;
      const depth = x.r + y.r - segmentDistance(x.a, x.b, y.a, y.b);
      if (depth > worst.value) { worst.value = depth; worst.where = `${x.id}/${y.id} f${fr.f}`; }
    }
  }
  return worst;
}

export function actorOverlap(a, b) {
  const worst = { value: 0, where: '' };
  a.sim.frames.forEach((fa, i) => {
    const ca = capsules(fa, a.sim.rig.D, a.prop), cb = capsules(b.sim.frames[i], b.sim.rig.D, b.prop);
    for (const x of ca) for (const y of cb) {
      const depth = x.r + y.r - segmentDistance(x.a, x.b, y.a, y.b);
      if (depth > worst.value) { worst.value = depth; worst.where = `${a.id}.${x.id}/${b.id}.${y.id} f${fa.f}`; }
    }
  });
  return worst;
}

export function propGround(sim, propSpec) {
  const worst = { value: 0, where: '' };
  for (const fr of sim.frames) for (const c of propSpec.collision || []) for (const k of [c.from, c.to]) {
    const depth = c.radius - fr.sock[k].y;
    if (depth > worst.value) { worst.value = depth; worst.where = `${k} f${fr.f}`; }
  }
  return worst;
}

export function finiteHealth(sim, bound) {
  let bad = 0, where = '';
  const check = (v, label, f) => { if (!Number.isFinite(v) || Math.abs(v) > bound) { bad++; if (!where) where = `${label} f${f}`; } };
  for (const fr of sim.frames) {
    for (const [k, p] of Object.entries(fr.points)) { check(p.x, k, fr.f); check(p.y, k, fr.f); check(p.z, k, fr.f); }
    for (const [k, q] of Object.entries(fr.quat)) for (const c of [q.x, q.y, q.z, q.w]) check(c, k, fr.f);
    for (const [k, v] of Object.entries(fr.volume)) check(v, k, fr.f);
    for (const [k, p] of Object.entries(fr.sock)) { check(p.x, k, fr.f); check(p.y, k, fr.f); check(p.z, k, fr.f); }
    check(fr.kick, 'kick', fr.f);
  }
  return { value: bad, where };
}

export function eventTiming(player, acting, marks) {
  const worst = { value: 0, where: '' };
  for (const s of acting.intent.sync) {
    const ev = player.events.filter(e => e.type === s.event);
    const want = marks[s.mark] + s.offset;
    if (!ev.length) { worst.value = Infinity; worst.where = `${s.event} missing`; continue; }
    const near = ev.reduce((a, e) => Math.abs(e.t - want) < Math.abs(a.t - want) ? e : a), d = Math.abs(near.t - want) * FPS;
    if (d > worst.value) { worst.value = d; worst.where = `${s.event} ${near.t.toFixed(3)} vs ${want.toFixed(3)}`; }
  }
  for (const e of player.events) {
    const wants = acting.intent.sync.filter(s => s.event === e.type).map(s => marks[s.mark] + s.offset);
    if (!wants.length) continue;
    const want = wants.reduce((a, w) => Math.abs(w - e.t) < Math.abs(a - e.t) ? w : a), d = Math.abs(e.t - want) * FPS;
    if (d > worst.value) { worst.value = d; worst.where = `${e.type} ${e.t.toFixed(3)} vs ${want.toFixed(3)}`; }
  }
  return worst;
}

export function marksOrder(marks, duration) {
  const keys = Object.keys(marks);
  let bad = 0, where = '';
  for (let i = 0; i < keys.length; i++) {
    if (marks[keys[i]] < 0 || marks[keys[i]] > duration) { bad++; where ||= `${keys[i]} outside clip`; }
    if (i && marks[keys[i]] < marks[keys[i - 1]] - 1e-9) { bad++; where ||= `${keys[i - 1]} then ${keys[i]} goes back`; }
  }
  return { value: bad, where };
}

const GATE_FRUSTUM = { near: 0.05, far: 200, fovFallbackDeg: 40 };

export function cameraMetrics(sim, camSpec, cast, aspect, subtitleTop) {
  const cam = new THREE.PerspectiveCamera(GATE_FRUSTUM.fovFallbackDeg, aspect, GATE_FRUSTUM.near, GATE_FRUSTUM.far);
  let inside = 0, faceWorst = { value: 0, where: '' }, talkFrames = 0;
  const talk = camSpec.talkFaces;
  const shots = [];
  for (const fr of sim.frames) {
    cam.position.copy(fr.cam.pos); cam.lookAt(fr.cam.tg); cam.fov = fr.cam.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    const p = fr.headCenter.clone().project(cam);
    const sx = (p.x + 1) / 2, sy = (1 - p.y) / 2;
    const ok = sx >= camSpec.safe.xMin && sx <= camSpec.safe.xMax && sy >= camSpec.safe.yMin && sy <= subtitleTop;
    if (ok) inside++;
    shots.push({ f: fr.f, x: p.x, y: p.y, ang: cam.quaternion.clone(), sx, sy });
    if (talk.includes(fr.face)) {
      talkFrames++;
      const toCam = fr.cam.pos.clone().sub(fr.headCenter).normalize();
      const a = deg(fr.headFwd.angleTo(toCam));
      if (a > faceWorst.value) faceWorst = { value: a, where: `${fr.face} f${fr.f}` };
    }
  }
  return { share: inside / sim.frames.length, face: faceWorst, talkFrames, track: shots };
}

export function whipRuns(track, speedMin) {
  const runs = []; let start = -1;
  for (let i = 1; i < track.length; i++) {
    const d = Math.hypot(track[i].x - track[i - 1].x, track[i].y - track[i - 1].y) + deg(track[i].ang.angleTo(track[i - 1].ang)) * 0;
    const camTurn = deg(track[i].ang.angleTo(track[i - 1].ang)) * FPS;
    const fast = camTurn > speedMin;
    if (fast && start < 0) start = i;
    if (!fast && start >= 0) { runs.push({ from: start, len: i - start }); start = -1; }
  }
  if (start >= 0) runs.push({ from: start, len: track.length - start });
  return runs;
}

export function mountGap(sim, acting) {
  const worst = { value: 0, where: '' };
  if (!acting.mount) return worst;
  for (const fr of sim.frames) {
    const mid = fr.points.hip_R.clone().add(fr.points.hip_L).multiplyScalar(0.5), d = mid.distanceTo(fr.sock[acting.mount]);
    if (d > worst.value) { worst.value = d; worst.where = `f${fr.f}`; }
  }
  return worst;
}

export const solidLive = (s, fr) => !s.activeWhen || (fr.vehicle?.state?.pivots?.[s.activeWhen.pivot] ?? 0) < s.activeWhen.below;
// signed distance from p to a rounded box; a solid may be tilted about x (tiltRad), for a raked pane
export const boxSd = (p, s) => {
  let r = p;
  if (s.tiltRad || s.rollRad) {
    const d = p.clone().sub(new THREE.Vector3(...s.at)), ct = Math.cos(-(s.tiltRad || 0)), st = Math.sin(-(s.tiltRad || 0)), cr = Math.cos(-(s.rollRad || 0)), sr = Math.sin(-(s.rollRad || 0));
    const x1 = d.x * cr - d.y * sr, y1 = d.x * sr + d.y * cr;
    r = new THREE.Vector3(s.at[0] + x1, s.at[1] + y1 * ct - d.z * st, s.at[2] + y1 * st + d.z * ct);
  }
  const q = [0, 1, 2].map(i => Math.abs(r.getComponent(i) - s.at[i]) - s.half[i] + s.round);
  return Math.hypot(...q.map(x => Math.max(x, 0))) + Math.min(Math.max(...q), 0) - s.round;
};
// the hat of the actor in this frame as capsules (sim.mjs fills fr.hat from the cast's headwear shapes); a cast with no hat has none
export const hatCapsules = fr => (fr.hat || []).map(h => ({ id: `hat ${h.id}`, a: h.a, b: h.b, r: h.r, group: 'head' }));

// a body is inside the limits the prop's occupants declare (height and head radius, metres); outside them the cabin solids fitted to the occupants do not apply and the seat refuses the cast (L0 composition)
export const withinBodyLimits = (propSpec, D) => { const L = propSpec.occupants?.[0]?.bodyLimits; return !L || (D.H >= L.heightM.value[0] && D.H <= L.heightM.value[1] && D.R >= L.headRadiusM.value[0] && D.R <= L.headRadiusM.value[1]); };

export function solidPenetration(sim, D, propSpec, samples) {
  const worst = { value: 0, where: '', skipped: 0 };
  if (!propSpec.solids) return worst;
  const fits = withinBodyLimits(propSpec, D), solids = propSpec.solids.filter(x => fits || !x.forOccupants);
  if (!fits) worst.skipped = propSpec.solids.length - solids.length;
  for (const fr of sim.frames) for (const c of [...capsules(fr, D, { collision: [] }), ...hatCapsules(fr)]) {
    const a = c.a.clone().applyMatrix4(fr.solidInv), b = c.b.clone().applyMatrix4(fr.solidInv);
    for (let i = 0; i <= samples; i++) {
      const p = a.clone().lerp(b, i / samples);
      for (const s of solids.filter(x => solidLive(x, fr))) { const depth = c.r - boxSd(p, s); if (depth > worst.value) { worst.value = depth; worst.where = `${c.id}/${s.id} f${fr.f}`; } }
    }
  }
  return worst;
}

const posOf = m => V(m.elements[12], m.elements[13], m.elements[14]);
const fwdOf = m => V(m.elements[8], m.elements[9], m.elements[10]);

export function tyreContact(sim, shape) {
  const worst = { value: 0, where: '', frames: 0, wheels: 0 }, p = V();
  for (const fr of sim.frames) {
    const ws = (fr.vehicle?.wheels || []).filter(w => shape?.wheels[w.name]);
    if (!ws.length) continue;
    worst.frames++; worst.wheels = Math.max(worst.wheels, ws.length);
    for (const w of ws) {
      const pts = shape.wheels[w.name].pts; let low = Infinity;
      for (let i = 0; i < pts.length; i += 3) { p.set(pts[i], pts[i + 1], pts[i + 2]).applyMatrix4(w.matrix); if (p.y < low) low = p.y; }
      const g = Math.abs(low);
      if (g > worst.value) { worst.value = g; worst.where = `${w.name} f${fr.f}`; }
    }
  }
  return worst;
}

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export function wheelSpin(sim, shape) {
  const worst = { value: 0, where: '', frames: 0, wheels: 0 };
  for (let i = 1; i < sim.frames.length; i++) {
    const a = sim.frames[i - 1], b = sim.frames[i];
    if (!a.vehicle || !b.vehicle) continue;
    const path = posOf(b.propMatrix).distanceTo(posOf(a.propMatrix));
    const ws = b.vehicle.wheels.map((w, k) => [w, a.vehicle.wheels[k]]).filter(([w]) => shape?.wheels[w.name]);
    if (!ws.length) continue;
    worst.frames++; worst.wheels = Math.max(worst.wheels, ws.length);
    for (const [w, w0] of ws) { const e = Math.abs(wrap(w.angle - w0.angle) * shape.wheels[w.name].radius - path); if (e > worst.value) { worst.value = e; worst.where = `${w.name} f${b.f}`; } }
  }
  return worst;
}

export function slipRange(sim, drift, marks, minMove) {
  const worst = { value: 0, where: '', peak: 0, frames: 0 };
  if (!drift) return worst;
  const a = resolveTime(drift.from, marks), b = resolveTime(drift.to, marks);
  for (let i = 1; i < sim.frames.length - 1; i++) {
    const fr = sim.frames[i];
    if (!fr.vehicle || !sim.frames[i - 1].vehicle || !sim.frames[i + 1].vehicle) continue;
    const p = posOf(sim.frames[i - 1].propMatrix), n = posOf(sim.frames[i + 1].propMatrix), fw = fwdOf(fr.propMatrix);
    if (Math.hypot(n.x - p.x, n.z - p.z) < minMove) continue;
    worst.frames++;
    const slip = deg(Math.abs(wrap(Math.atan2(fw.x, fw.z) - Math.atan2(n.x - p.x, n.z - p.z))));
    worst.peak = Math.max(worst.peak, slip);
    const out = inRange(fr.t, a, b) ? Math.max(drift.minDeg - slip, slip - drift.maxDeg, 0) : Math.max(slip - drift.maxDeg, 0);
    if (out > worst.value) { worst.value = out; worst.where = `slip ${slip.toFixed(1)} deg f${fr.f}`; }
  }
  return worst;
}

export function longitudinalG(sim, gravity) {
  const worst = { value: 0, where: '', frames: 0 }, dt = 1 / FPS;
  const speed = i => posOf(sim.frames[i + 1].propMatrix).distanceTo(posOf(sim.frames[i - 1].propMatrix)) / (2 * dt);
  const ok = i => i >= 1 && i < sim.frames.length - 1 && sim.frames.slice(i - 1, i + 2).every(fr => fr.vehicle);
  for (let i = 2; i < sim.frames.length - 2; i++) {
    if (!ok(i - 1) || !ok(i + 1)) continue;
    worst.frames++;
    const g = Math.abs(speed(i + 1) - speed(i - 1)) / (2 * dt) / gravity;
    if (g > worst.value) { worst.value = g; worst.where = `f${sim.frames[i].f}`; }
  }
  return worst;
}

export function propWholeShare(sim, shape, aspect, clip) {
  const cam = new THREE.PerspectiveCamera(GATE_FRUSTUM.fovFallbackDeg, aspect, clip.near, clip.far), [lo, hi] = shape.box;
  const corners = []; for (const x of [lo.x, hi.x]) for (const y of [lo.y, hi.y]) for (const z of [lo.z, hi.z]) corners.push(V(x, y, z));
  let inside = 0, firstOut = '';
  for (const fr of sim.frames) {
    cam.position.copy(fr.cam.pos); cam.lookAt(fr.cam.tg); cam.fov = fr.cam.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    const all = corners.every(c => { const p = c.clone().applyMatrix4(fr.propMatrix).project(cam); return p.z < 1 && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1; });
    if (all) inside++; else if (!firstOut) firstOut = `first cropped f${fr.f}`;
  }
  return { share: inside / sim.frames.length, inside, where: firstOut };
}
