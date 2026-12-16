// take-player.js: ONE player for every character take in the take-v1 format (production/animation/TAKE-FORMAT.md).
// Self-contained: no film paths, no scene names. The caller hands in THREE, how to find anchor objects (a vehicle group), their
// sockets, props and named nodes (door pivots). A take drives a why-toon rig ({ rig, body } from engine/dress.js) through
// rig.setBody / rig.setLimbs / body.update only, so the same take plays in any scene or player that builds the same cast.
export const TAKE_FORMAT = 'take-v1';

const c01 = x => Math.max(0, Math.min(1, x));
export const EASE = {
  lin: u => u, step: u => (u >= 1 ? 1 : 0), ss: u => u * u * (3 - 2 * u),
  io: u => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
  out: u => 1 - Math.pow(1 - u, 3), in: u => u * u * u,
  os: u => { const a = 1.9; return 1 + (a + 1) * Math.pow(u - 1, 3) + a * Math.pow(u - 1, 2); },
};
const mix = (a, b, u) => (Array.isArray(a) ? a.map((x, j) => x + (b[j] - x) * u) : a + (b - a) * u);
const cr = (p0, p1, p2, p3, u) => { const u2 = u * u, u3 = u2 * u;   // Catmull-Rom through p1..p2
  return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3); };

// keys: [[frame, value, ease?], ...] sorted by frame; value = number or number[]. ease on a key shapes the segment that ENDS at it.
// interp: 'linear' | 'step' | 'spline' (default for a segment whose key has no ease).
export function evalKeys(keys, f, interp = 'linear') {
  if (!keys || !keys.length) return undefined;
  if (f <= keys[0][0]) return keys[0][1];
  const n = keys.length; if (f >= keys[n - 1][0]) return keys[n - 1][1];
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (keys[m][0] <= f) lo = m; else hi = m; }
  const [f0, v0] = keys[lo], [f1, v1, e] = keys[hi], u = c01((f - f0) / Math.max(1e-9, f1 - f0));
  const mode = e || interp;
  if (mode === 'spline') { const vp = keys[Math.max(0, lo - 1)][1], vn = keys[Math.min(n - 1, hi + 1)][1];
    return Array.isArray(v0) ? v0.map((x, j) => cr(vp[j], x, v1[j], vn[j], u)) : cr(vp, v0, v1, vn, u); }
  if (mode === 'step') return u >= 1 ? v1 : v0;
  return mix(v0, v1, (EASE[mode] || EASE.lin)(u));
}

// retime: [[sceneFrame, takeFrame], ...] piecewise linear; null = identity
export const retimeFrame = (rt, f) => (rt && rt.length ? evalKeys(rt.map(([a, b]) => [a, b]), f, 'linear') : f);

const POINT_TRACKS = ['root', 'hand_right', 'hand_left', 'elbow_right', 'elbow_left', 'foot_right', 'foot_left'];

// opts: { THREE, anchor(name) -> Object3D|null, sockets(name) -> {socketName: {p:[x,y,z]}}|null, prop(id) -> Object3D|null, node(anchorName, nodeName) -> Object3D|null }
export function makeTakePlayer({ THREE, anchor = () => null, sockets = () => null, prop = () => null, node = () => null }) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M0 = new THREE.Matrix4(), takes = new Map();   // character -> [take]
  const keyOf = s => String(s).toLowerCase();
  // a point value is [x, y, z] (anchor frame, from the take's anchor socket) or ['@socket', dx, dy, dz]; resolved once per take
  const pointKeys = (take, keys) => keys.map(k => { const v = k[1];
    if (typeof v[0] === 'string') { const S = sockets(take.anchor.object) || {}, s = S[v[0].slice(1)]; if (!s) throw new Error(`take: no socket ${v[0]} on ${take.anchor.object}`);
      return [k[0], [s.p[0] + v[1], s.p[1] + v[2], s.p[2] + v[3]], k[2]]; }
    return [k[0], [v[0] + take._base[0], v[1] + take._base[1], v[2] + take._base[2]], k[2]]; });
  // sockets are read when a take first plays (the vehicle may load after the takes)
  function prep(take) { if (take._pts) return take;
    const a = take.anchor, S = a.object !== 'world' ? sockets(a.object) : null, sp = a.socket ? (S && S[a.socket]) : null;
    if (a.socket && !sp) throw new Error(`take ${take.character} ${take.shot}: socket ${a.socket} not found on ${a.object}`);
    take._base = sp ? sp.p : [0, 0, 0];
    take._pts = Object.fromEntries(POINT_TRACKS.filter(k => take.tracks[k]).map(k => [k, k === 'root' ? take.tracks.root.map(q => [q[0], [q[1][0] + take._base[0], q[1][1] + take._base[1], q[1][2] + take._base[2]], q[2]]) : pointKeys(take, take.tracks[k])]));
    return take; }
  function add(take) {
    if (take.format !== TAKE_FORMAT) throw new Error(`take: format ${take.format} is not ${TAKE_FORMAT}`);
    take.anchor ||= { object: 'world' }; take.tracks ||= {};
    const L = takes.get(take.character) || []; L.push(take); L.sort((x, y) => x.frame_range[0] - y.frame_range[0]); takes.set(take.character, L);
    return take;
  }
  const takeAt = (character, f, shot) => (takes.get(character) || []).find(t => t.tracks && t.tracks.root && f >= t.frame_range[0] && f <= t.frame_range[1] && (!shot || keyOf(t.shot) === keyOf(shot)) && evalKeys(t.tracks.visible, retimeFrame(t.retime, f), 'step') !== 0) || null;
  const frameOf = take => { if (take.anchor.object === 'world') return { M: M0, yaw: 0 };
    const g = anchor(take.anchor.object); if (!g) throw new Error(`take: anchor ${take.anchor.object} missing`); g.updateMatrixWorld(true);
    const fw = V(0, 0, 1).transformDirection(g.matrixWorld); return { M: g.matrixWorld, yaw: Math.atan2(fw.x, fw.z) }; };
  // sample a take at scene frame f: plain numbers in world space (for a pose, a probe or a cache)
  function sample(take, f) {
    prep(take);
    const tf = retimeFrame(take.retime, f), T = take.tracks, ip = take.interp || 'linear', { M, yaw } = frameOf(take);
    const W = k => { const v = evalKeys(take._pts[k], tf, ip); return v ? V(...v).applyMatrix4(M) : null; };
    const body = evalKeys(T.body, tf, ip) || [0, 0, 0, 0, 0, 1, 1], head = evalKeys(T.head, tf, ip) || [0, 0, 0];
    let face = null; if (take.faces && take.faces.length) { for (const q of take.faces) if (q[0] <= tf) face = q; }
    return { tf, yaw: yaw + (evalKeys(T.yaw, tf, ip) || 0), root: W('root'), body, head, hands: [W('hand_right'), W('hand_left')], elbows: [W('elbow_right'), W('elbow_left')],
      feet: [W('foot_right'), W('foot_left')], footYaw: T.foot_yaw ? evalKeys(T.foot_yaw, tf, ip).map(v => yaw + v) : null, face: face ? [face[1], !!face[2]] : null };
  }
  // pose one cast member ({ rig, body, ft? }) from its take at scene frame f; returns the sample, or null when no take covers f
  function pose(character, cast, f, shot) {
    const take = takeAt(character, f, shot); if (!take) return null;
    const s = sample(take, f), rig = cast.rig, b = s.body;
    const P = { x: s.root.x, y: s.root.y, z: s.root.z, yaw: s.yaw, crouch: b[0], lean: b[1], twist: b[2], roll: b[3], chestLean: b[4], bodySquash: b[5], squash: b[6], head: s.head.slice(), t: f / (take.frame_rate || 30) };
    P.travel = [P.x, P.z];
    rig.setBody(P);
    P.hands = s.hands.map((h, i) => ({ pos: h || rig.P[`wrist_${'RL'[i]}`].clone() }));
    P.feet = s.feet.map((q, i) => q || rig.P[`ankle_${'RL'[i]}`].clone());
    if (s.footYaw) P.footYaw = s.footYaw;
    rig.setLimbs(P);
    for (const [i, side] of [[0, 'R'], [1, 'L']]) { const E = s.elbows[i]; if (!E) continue;
      const sh = rig.P[`shoulder_${side}`], wr = rig.P[`wrist_${side}`]; rig.P[`elbow_${side}`].copy(E);
      rig.CV[`arm_${side}`] = new THREE.QuadraticBezierCurve3(sh.clone(), E.clone().multiplyScalar(2).sub(sh.clone().add(wr).multiplyScalar(0.5)), wr.clone()); }
    cast.body.update(P);
    if (s.face) { cast.body.setFace(s.face[0], s.face[1]); if (take.face_tween && cast.ft) cast.ft(s.face[0], s.face[1], Math.round(s.tf)); }
    s.P = P; s.take = take; return s;
  }
  // props and named nodes of every take that covers f (call after the scene's own props are placed for the frame)
  function poseProps(f) {
    const done = [];
    for (const L of takes.values()) for (const take of L) { if (!take.props || f < take.frame_range[0] || f > take.frame_range[1]) continue;
      const tf = retimeFrame(take.retime, f);
      for (const [id, pr] of Object.entries(take.props)) {
        if (pr.node) { const o = node(pr.anchor || take.anchor.object, pr.node); if (!o) continue; const q = evalKeys(pr.keys, tf, 'linear'); o.quaternion.set(q[0], q[1], q[2], q[3]).normalize(); o.updateMatrixWorld(true); done.push(id); continue; }
        // prop ids are snake_case (G39): barrier_1 plays the scene prop barrier-1
        const o = prop(id) || prop(id.replace(/_/g, '-')); if (!o) continue; const v = evalKeys(pr.keys, tf, 'linear'); if (!v) continue;
        const an = pr.anchor || take.anchor.object, { M } = an === 'world' ? { M: M0 } : frameOf({ anchor: { object: an } });
        const m = new THREE.Matrix4().compose(V(v[0], v[1], v[2]), new THREE.Quaternion(v[3], v[4], v[5], v[6]).normalize(), V(1, 1, 1)).premultiply(M);
        if (o.parent) { o.parent.updateMatrixWorld(true); m.premultiply(new THREE.Matrix4().copy(o.parent.matrixWorld).invert()); }
        m.decompose(o.position, o.quaternion, o.scale); o.scale.set(1, 1, 1);
        if (pr.visible) o.visible = evalKeys(pr.visible, tf, 'step') !== 0; o.updateMatrixWorld(true); done.push(id); } }
    return done;
  }
  // walk overlay (a procedural walker's acting layer, e.g. background passers): plain numbers at scene frame f, or null
  function overlay(character, f) {
    const take = (takes.get(character) || []).find(t => t.overlay && f >= t.frame_range[0] && f <= t.frame_range[1]); if (!take) return null;
    const O = take.overlay, tf = retimeFrame(take.retime, f), k = K => (K ? evalKeys(K, tf, take.interp || 'linear') : 0);
    return { base: O.base, swing_scale: O.swing_scale ?? 1, bob_scale: O.bob_scale ?? 1, sway_scale: O.sway_scale ?? 1,
      look: O.look ? { target: O.look.target, range_m: O.look.range_m, w: k(O.look.weight) } : null, phone: O.phone ? { hand: k(O.phone.hand), head: k(O.phone.head) } : null };
  }
  // characters whose take covers frame f (the Creator poses only these)
  const inShot = (f, shot) => [...takes.keys()].filter(c => takeAt(c, f, shot));
  return { add, takes, takeAt, sample, pose, poseProps, overlay, inShot, evalKeys };
}
