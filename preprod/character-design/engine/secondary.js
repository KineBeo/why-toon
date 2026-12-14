// AC-6 G10 SLICE-2 MOTION: secondary motion of loose cloth (a cape, a tassel, a hat brim), driven by how the figure travels.
// A part opts in with params.secondary (parts/<kind>/<id>.json; a cast or overlay switches it off with params.secondary null):
//   stiffness (1/s^2) and damping (1/s) of a damped spring on one swing angle;
//   speedGain (rad per m/s of forward travel) and bobGain (rad per m/s of vertical bounce, counted only while travelling, scaled by
//   speed / fullSpeed m/s) set the angle the spring pulls toward; range [lo, hi] rad stops the swing (the body side is the stop).
// The drive is the acting's own travel (pose.travel: the position track without recoil jitter) and its hop, so a figure that stays on
// its spot (idle, a recoil, a seat in a moving car) has a target of exactly 0 and the part never leaves its rest shape.
// The state restarts at rest on a seek (time going back or jumping over MAX_GAP_S), so a still is always the rest shape.
const MAX_GAP_S = 0.25, SUBSTEP_S = 1 / 240, SETTLE = 2e-3;   // SETTLE: below this angle (rad) and rate (rad/s), with no pull, the part snaps to rest (2 mm on a 1 m cape, under 1 px at 480x854)
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function makeSwing(S) {
  let th = 0, w = 0, last = null;
  const [lo, hi] = S.range;
  return function step(pose, hold = false) {
    if (hold) return 0;
    const t = pose.t, [x, z] = pose.travel ?? [0, 0], y = pose.y ?? 0;
    if (t === undefined || !last || t <= last.t || t - last.t > MAX_GAP_S) { th = 0; w = 0; last = { t, x, z, y }; return 0; }
    const dt = t - last.t, vx = (x - last.x) / dt, vz = (z - last.z) / dt, vy = (y - last.y) / dt;
    const fwd = vx * Math.sin(pose.yaw) + vz * Math.cos(pose.yaw), move = Math.min(1, Math.hypot(vx, vz) / S.fullSpeed);
    const target = clamp(S.speedGain * fwd + S.bobGain * vy * move, lo, hi);
    const n = Math.ceil(dt / SUBSTEP_S), h = dt / n;
    for (let i = 0; i < n; i++) {
      w += (S.stiffness * (target - th) - S.damping * w) * h; th += w * h;
      if (th < lo) { th = lo; w = Math.max(0, w); } else if (th > hi) { th = hi; w = Math.min(0, w); }
    }
    if (target === 0 && Math.abs(th) < SETTLE && Math.abs(w) < SETTLE) th = w = 0;
    last = { t, x, z, y };
    return th;
  };
}

// Push points (Float32 xyz, in the frame `toLocal` maps world into) out of capsules given as world segments [a, b, r].
export function pushOut(pos, capsules, toLocal, THREE) {
  const segs = capsules.map(([a, b, r]) => [a.clone().applyMatrix4(toLocal), b.clone().applyMatrix4(toLocal), r]);
  const p = new THREE.Vector3(), q = new THREE.Vector3(), ab = new THREE.Vector3();
  let moved = 0;
  for (let i = 0; i < pos.length; i += 3) {
    p.set(pos[i], pos[i + 1], pos[i + 2]);
    for (const [a, b, r] of segs) {
      ab.subVectors(b, a); const u = clamp(q.subVectors(p, a).dot(ab) / (ab.lengthSq() || 1), 0, 1);
      q.copy(a).addScaledVector(ab, u); const d = p.distanceTo(q);
      if (d < r) { p.sub(q).multiplyScalar(r / (d || 1)).add(q); moved++; }
    }
    pos[i] = p.x; pos[i + 1] = p.y; pos[i + 2] = p.z;
  }
  return moved;
}

// The body capsules a loose part must stay outside: each leg as LEG_SEGMENTS pieces of its curve, radius legR * (1 + margin).
export const LEG_SEGMENTS = 8;
export function legCapsules(rig, margin = 0) {
  const out = [];
  for (const k of ['leg_R', 'leg_L']) { const c = rig.CV[k]; if (!c) continue; for (let i = 0; i < LEG_SEGMENTS; i++) out.push([c.getPoint(i / LEG_SEGMENTS), c.getPoint((i + 1) / LEG_SEGMENTS), rig.D.legR * (1 + margin)]); }
  return out;
}
