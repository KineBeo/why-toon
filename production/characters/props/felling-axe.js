import * as THREE from 'three';

const WOOD = [0.72, 0.5, 0.28], STEEL = [0.27, 0.28, 0.33], EDGE = [0.78, 0.8, 0.84];
const HANDLE = { knobZ: -0.2, topZ: 0.71, rx: 0.0135, ry: 0.0175, knobR: 0.024, bow: 0.012 };
const HEAD = { z0: 0.61, z1: 0.7, poll: -0.05, edge: 0.155, eyeX: 0.017, bitZ: [0.565, 0.675], cheek: 0.0035, taper: 3.2, pollX: 0.019 };

export function build(K, { toon, inked, spec }) {
  const { rbox, smin, smax, netsBudget, paintVerts, noise } = K;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const bowY = z => HANDLE.bow * Math.sin(Math.PI * clamp((z - HANDLE.knobZ) / (HANDLE.topZ - HANDLE.knobZ), 0, 1));
  const handle = p => {
    const z = clamp(p.z, HANDLE.knobZ, HANDLE.topZ), swell = 1 + 0.25 * Math.exp(-(((p.z - HANDLE.knobZ - 0.03) / 0.03) ** 2));
    const e = Math.hypot(p.x / (HANDLE.rx * swell), (p.y - bowY(z)) / (HANDLE.ry * swell)) - 1;
    const side = e * Math.min(HANDLE.rx, HANDLE.ry), cap = Math.max(HANDLE.knobZ - p.z, p.z - HANDLE.topZ);
    return smax(side, cap, 0.006);
  };
  const head = p => {
    const v = (p.y - HEAD.poll) / (HEAD.edge - HEAD.poll), t = clamp(v, 0, 1);
    const halfX = HEAD.eyeX * (1 - t) ** HEAD.taper + HEAD.cheek * (1 - t) + 0.0006;
    const zLo = t < 0.45 ? HEAD.z0 : HEAD.z0 + (HEAD.bitZ[0] - HEAD.z0) * (t - 0.45) / 0.55, zHi = t < 0.45 ? HEAD.z1 : HEAD.z1 + (HEAD.bitZ[1] - HEAD.z1) * (t - 0.45) / 0.55;
    const curve = 0.012 * Math.cos(Math.PI * clamp((p.z - (zLo + zHi) / 2) / (zHi - zLo), -0.5, 0.5)) * t * t;
    let d = Math.max(Math.abs(p.x) - halfX, p.y - HEAD.edge - curve, HEAD.poll - p.y, zLo - p.z, p.z - zHi);
    d = smin(d, rbox(p, [0, HEAD.poll + 0.01, (HEAD.z0 + HEAD.z1) / 2], [HEAD.pollX, 0.01, (HEAD.z1 - HEAD.z0) / 2], 0.004), 0.006);
    return d;
  };
  const f = p => Math.min(handle(p), head(p));
  const lo = [-0.04, -0.07, HANDLE.knobZ - 0.03], hi = [0.04, 0.19, HANDLE.topZ + 0.03];
  const geoHandle = netsBudget(handle, lo, hi, 9000, 0.004), geoHead = netsBudget(head, [-0.04, HEAD.poll - 0.02, HEAD.bitZ[0] - 0.02], [0.04, HEAD.edge + 0.03, HEAD.z1 + 0.02], 9000, 0.0025);
  paintVerts(geoHandle, f, p => WOOD.map(c => c * (0.84 + 0.22 * noise(p.x * 60, p.y * 60, p.z * 420))), { light: 0.18, step: 0.004, inkAt: 0.45 });
  paintVerts(geoHead, f, p => { const t = clamp((p.y - HEAD.poll) / (HEAD.edge - HEAD.poll), 0, 1), bevel = clamp((t - 0.82) / 0.12, 0, 1); return STEEL.map((c, i) => c + (EDGE[i] - c) * bevel); }, { light: 0.22, step: 0.003, inkAt: 0.45 });
  const g = new THREE.Group(); g.name = spec.name;
  const handleMesh = inked(geoHandle, toon(0xffffff, { vertexColors: true }), 0.0016, 0.0048), headMesh = inked(geoHead, toon(0xffffff, { vertexColors: true }), 0.0016, 0.0048);
  g.add(handleMesh, headMesh);
  g.userData.sockets = Object.fromEntries(Object.entries(spec.sockets).map(([k, v]) => [k, new THREE.Vector3(...v)]));
  g.userData.tris = (geoHandle.index.count + geoHead.index.count) / 3;
  g.userData.measure = g;
  g.userData.parts = { handle: handleMesh.userData.mesh, head: headMesh.userData.mesh };
  g.userData.field = { handle, head };
  return g;
}
