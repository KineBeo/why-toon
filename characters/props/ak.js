// Frame: +z along the barrel to the muzzle, y up, +x the gun's LEFT (the ejection port and the charging handle are on its
// right, -x). Origin: where the right hand holds the grip.
// SOCKETS (gun-local metres): grip, guard (support hand), charge (charging handle knob), port (ejection), muzzle, butt.
import * as THREE from 'three';

const GRIP = [0, -0.07, -0.055];
export function makeAK(K, { toon, inked, spec }) {
  const { rbox, rcone, ell, smin, smax, netsBudget, paintVerts, noise } = K;
  const lerp = (a, b, u) => a + (b - a) * u, cl = u => Math.max(0, Math.min(1, u));
  const stock = p => {
    const u = cl((-0.14 - p.z) / 0.265), top = lerp(0.032, 0.022, u), bot = lerp(-0.012, -0.1, u);
    const cy = (top + bot) / 2, hy = (top - bot) / 2, hx = lerp(0.016, 0.021, u), r = 0.006;
    const qx = Math.abs(p.x) - hx + r, qy = Math.abs(p.y - cy) - hy + r, qz = Math.abs(p.z + 0.2725) - 0.1325 + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
  };
  const MC = [-0.018, 0.52], MR = 0.4575;
  const mag = p => {
    const dy = MC[0] - p.y, dz = MC[1] - p.z, r = Math.hypot(dy, dz), a = Math.atan2(dy, dz);
    const dr = Math.abs(r - MR) - 0.0325, da = Math.max(-a, a - 0.45) * r, dx = Math.abs(p.x) - 0.0135;
    const rib = 0.0012 * Math.max(0, Math.sin(a * 70));
    const m = Math.max(dr, da, dx);
    return (m > 0 ? Math.hypot(Math.max(dr, 0), Math.max(da, 0), Math.max(dx, 0)) : m) - 0.002 + rib;
  };
  const wood = p => Math.min(stock(p),
    rcone({ x: p.x * 1.35, y: p.y, z: p.z }, [0, -0.02, -0.035], [0, -0.115, -0.075], 0.016, 0.019),
    rbox(p, [0, 0.004, 0.225], [0.022, 0.025, 0.085], 0.012),
    rcone(p, [0, 0.047, 0.152], [0, 0.047, 0.288], 0.0155));
  const steel = p => {
    let d = rbox(p, [0, 0.012, 0], [0.0175, 0.032, 0.14], 0.004);
    d = smin(d, ell(p, [0, 0.036, -0.01], [0.0185, 0.018, 0.13]), 0.006);
    d = smax(d, -rbox(p, [-0.019, 0.03, 0.005], [0.006, 0.008, 0.032], 0.002), 0.002);
    d = Math.min(d, rbox(p, [0, 0.05, 0.125], [0.012, 0.012, 0.02], 0.003));
    d = Math.min(d, rcone(p, [0, 0.012, 0.14], [0, 0.012, 0.448], 0.0105, 0.0095));
    d = Math.min(d, rcone(p, [0, 0.012, 0.444], [0, 0.012, 0.472], 0.0125));
    d = Math.min(d, rcone(p, [0, 0.047, 0.286], [0, 0.047, 0.336], 0.01));
    d = Math.min(d, rbox(p, [0, 0.03, 0.335], [0.012, 0.022, 0.012], 0.003));
    d = Math.min(d, rbox(p, [0, 0.042, 0.425], [0.008, 0.03, 0.009], 0.002));
    d = Math.min(d, rcone(p, [0, 0.07, 0.425], [0, 0.085, 0.425], 0.0028));
    for (const s of [-1, 1]) d = Math.min(d, rcone(p, [s * 0.008, 0.068, 0.425], [s * 0.008, 0.086, 0.425], 0.0024));
    d = Math.min(d, rcone(p, [-0.016, 0.03, 0.075], [-0.04, 0.03, 0.075], 0.005), ell(p, [-0.044, 0.03, 0.075], [0.009, 0.008, 0.009]));
    d = Math.min(d, rbox(p, [-0.0195, 0.022, -0.035], [0.0022, 0.009, 0.06], 0.0015));
    for (const [a, b] of [[[0, -0.021, 0.04], [0, -0.05, 0.03]], [[0, -0.05, 0.03], [0, -0.055, -0.008]], [[0, -0.055, -0.008], [0, -0.04, -0.03]]])
      d = Math.min(d, rcone(p, a, b, 0.0035));
    d = Math.min(d, rcone(p, [0, -0.02, 0.008], [0, -0.043, 0.002], 0.003));
    d = Math.min(d, rbox(p, [0, -0.035, -0.404], [0.022, 0.068, 0.004], 0.002));
    return d;
  };
  const f = p => Math.min(wood(p), steel(p), mag(p));
  const geo = netsBudget(f, [-0.062, -0.25, -0.425], [0.05, 0.1, 0.49], 70000, 0.0024);
  const WOOD = [0.56, 0.24, 0.1], STEEL = [0.17, 0.17, 0.21], MAG = [0.22, 0.21, 0.25];
  paintVerts(geo, f, (p, n, ao) => {
    const w = wood(p), s = steel(p), m = mag(p);
    if (w <= s && w <= m) { const g = 0.82 + 0.3 * noise(p.x * 40, p.y * 40, p.z * 260) + 0.08 * Math.sin(p.z * 520 + noise(p.x * 30, p.y * 30, p.z * 30) * 8); return WOOD.map(c => c * g); }
    const edge = 0.25 * Math.max(0, n.y) * (1 - ao);
    const base = s <= m ? STEEL : MAG; return base.map((c, i) => c + edge + (i === 2 ? 0.02 : 0));
  }, { light: 0.18, step: 0.004, inkAt: 0.45 });
  geo.translate(-GRIP[0], -GRIP[1], -GRIP[2]);
  const g = new THREE.Group(); g.name = 'AK-47';
  const body = inked(geo, toon(0xffffff, { vertexColors: true }), 0.0022, 0.0066);
  g.add(body);
  g.userData.sockets = Object.fromEntries(Object.entries(spec.sockets).map(([k, v]) => [k, new THREE.Vector3(...v)]));
  for (const [k, d] of Object.entries(spec.derivedSockets || {})) g.userData.sockets[k] = g.userData.sockets[d.from].clone().add(new THREE.Vector3(...d.offset));
  g.userData.tris = geo.index.count / 3;
  g.userData.measure = body.children[0];
  return g;
}
export const build = makeAK;
