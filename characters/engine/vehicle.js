// Frame of a vehicle prop: +z forward, y up, +x the vehicle's LEFT; origin on the ground at the middle of the wheelbase.
// Parts: chassis (root: position and yaw on the ground) > body (roll and pitch) > steeringWheel (turns about its column);
// wheels hang on the chassis (steer about y, spin about x), so body roll never lifts a tyre.
// A socket sits on the body unless spec.socketParts names another part; spec.socketEuler turns a socket (a reclined seat).
import * as THREE from 'three';

const GRAVITY = { mps2: 9.81 };
const E = { lin: x => x, eio: x => x < .5 ? 2 * x * x : 1 - 2 * (1 - x) ** 2, eo: x => 1 - (1 - x) ** 2, ei: x => x * x, snap: x => 1 - Math.pow(1 - x, 4) };
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const O = () => { const o = new THREE.Object3D(); o.rotation.order = 'YXZ'; return o; };

export function keyed(keys, T) {
  const K = keys.map(([t, v, e]) => [T(t), v, e]);
  return t => {
    if (t <= K[0][0]) return K[0][1];
    for (let i = 0; i < K.length - 1; i++) { const [t0, v0] = K[i], [t1, v1, e] = K[i + 1]; if (t <= t1) return v0 + (v1 - v0) * E[e || 'eio'](clamp((t - t0) / (t1 - t0 || 1))); }
    return K[K.length - 1][1];
  };
}

export function makeVehicleMotion(M, T) {
  const speed = keyed(M.speed, T), course = keyed(M.course, T), slip = keyed(M.slip, T), steer = keyed(M.steer, T), dt = M.stepS;
  const head = t => M.heading + course(t);
  const xs = [M.start[0]], zs = [M.start[1]], ds = [0];
  const grow = n => { while (xs.length <= n) { const k = xs.length - 1, tm = (k + 0.5) * dt, v = speed(tm), c = head(tm);
    xs.push(xs[k] + v * Math.sin(c) * dt); zs.push(zs[k] + v * Math.cos(c) * dt); ds.push(ds[k] + v * dt); } };
  function at(t) {
    const u = Math.max(0, t) / dt, k = Math.floor(u), f = u - k;
    grow(k + 1);
    const lerp = a => a[k] + (a[k + 1] - a[k]) * f, c = head(t), v = speed(t);
    const turn = (head(t + dt) - head(t - dt)) / (2 * dt), accel = (speed(t + dt) - speed(t - dt)) / (2 * dt);
    return { t, x: lerp(xs), z: lerp(zs), dist: lerp(ds), course: c, yaw: c + slip(t), slip: slip(t), speed: v, steer: steer(t), latG: v * turn / GRAVITY.mps2, lonG: accel / GRAVITY.mps2 };
  }
  return { at };
}

export function makeVehicleRig(spec) {
  const V = spec.vehicle, root = O(), body = O(), parts = { chassis: root, body };
  root.add(body);
  if (V.steeringWheel) {
    const S = V.steeringWheel, column = O(), turn = O();
    column.position.set(...S.at); column.rotation.set(S.tilt, 0, 0); body.add(column); column.add(turn); parts.steeringWheel = turn;
  }
  const wheels = Object.entries(V.wheels).map(([name, w]) => { const hub = O(), spin = O(); hub.position.set(...w.at); hub.add(spin); root.add(hub); parts[`wheel${name}`] = spin; return { name, hub, spin, radius: w.radius, steers: !!w.steers }; });
  const anchors = {};
  for (const [name, at] of Object.entries(spec.sockets)) {
    const a = O(); a.position.set(...at);
    if (spec.socketEuler?.[name]) a.rotation.set(...spec.socketEuler[name]);
    (parts[spec.socketParts?.[name] || 'body'] || body).add(a); anchors[name] = a;
  }
  root.userData = { sockets: Object.fromEntries(Object.entries(spec.sockets).map(([k, v]) => [k, new THREE.Vector3(...v)])), anchors, parts, wheels, vehicle: V };
  return root;
}

export function poseVehicle(root, S) {
  const { parts, wheels, vehicle: V } = root.userData;
  root.position.set(S.x, 0, S.z); root.rotation.set(0, S.yaw, 0);
  parts.body.rotation.set(-V.pitchPerG * S.lonG, 0, V.rollPerG * S.latG);
  if (parts.steeringWheel) parts.steeringWheel.rotation.set(0, 0, -S.steer * V.steeringWheel.steeringRatio);
  for (const w of wheels) { w.hub.rotation.set(0, w.steers ? S.steer : 0, 0); w.spin.rotation.set(S.dist / w.radius, 0, 0); }
  root.updateMatrixWorld(true);
}

export function socketWorld(prop, name) {
  const a = prop.userData.anchors?.[name];
  return a ? a.getWorldPosition(new THREE.Vector3()) : prop.localToWorld(prop.userData.sockets[name].clone());
}
