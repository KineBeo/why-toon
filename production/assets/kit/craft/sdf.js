// craft: signed distances and their blends (moved from hall/lib.js, 02/12, unchanged). p is {x, y, z} in three axes, c a
// centre [x, y, z], r a radius or [rx, ry, rz].
// ---------------------------------------------------------------- signed distances (p: {x, y, z}, three axes)
export const sph = (p, c, r) => Math.hypot(p.x - c[0], p.y - c[1], p.z - c[2]) - r;
export const ell = (p, c, r) => { const x = (p.x - c[0]) / r[0], y = (p.y - c[1]) / r[1], z = (p.z - c[2]) / r[2], k0 = Math.hypot(x, y, z), k1 = Math.hypot(x / r[0], y / r[1], z / r[2]); return k1 ? k0 * (k0 - 1) / k1 : -Math.min(...r); };
// a round cone (capsule when ra = rb) from a to b
export const rcone = (p, a, b, ra, rb = ra) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p.x - a[0], p.y - a[1], p.z - a[2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L2)); return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t) - (ra + (rb - ra) * t); };
// a box of half sizes h about c, its edges rounded by r
export const rbox = (p, c, h, r = 0) => { const qx = Math.abs(p.x - c[0]) - h[0] + r, qy = Math.abs(p.y - c[1]) - h[1] + r, qz = Math.abs(p.z - c[2]) - h[2] + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r; };
export const torusY = (p, c, R, r) => Math.hypot(Math.hypot(p.x - c[0], p.z - c[2]) - R, p.y - c[1]) - r;
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
// p turned by angle a about the y axis through c (to place a part turned)
export const rotY = (p, c, a) => { const s = Math.sin(a), co = Math.cos(a), x = p.x - c[0], z = p.z - c[2]; return { x: c[0] + co * x + s * z, y: p.y, z: c[2] - s * x + co * z }; };
export const rotX = (p, c, a) => { const s = Math.sin(a), co = Math.cos(a), y = p.y - c[1], z = p.z - c[2]; return { x: p.x, y: c[1] + co * y - s * z, z: c[2] + s * y + co * z }; };
export const rotZ = (p, c, a) => { const s = Math.sin(a), co = Math.cos(a), x = p.x - c[0], y = p.y - c[1]; return { x: c[0] + co * x - s * y, y: c[1] + s * x + co * y, z: p.z }; };
