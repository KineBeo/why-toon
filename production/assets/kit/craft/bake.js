// craft: painting a sculpt from its own field (moved from hall/lib.js, 02/12, unchanged): spherical UVs and a bake into a
// colour and object-space normal map (bakeSphere), or the same paint per vertex (paintVerts). Each texel or vertex gets the
// prop's colour there (paint(p, n, ao, rnd)), a soft painted top light, and its crevices inked (ambient occlusion from the field).
import * as THREE from 'three';
import { rng } from '../engine/rng.js';
import { v3, clamp01, mix, smooth } from './math.js';
import { canvas, texOf, INK, canDraw } from './canvas.js';
import { VKL } from './material.js';

// ---------------------------------------------------------------- the spherical bake
// UVs round an axis through c: u the angle round it, v from one pole (along -axis) to the other. Vertices of a triangle that
// crosses the seam get u + 1 (the mesh goes non-indexed for that; triangles stay as they are).
function frame(axis) { const a = axis.clone().normalize(), t = Math.abs(a.y) < 0.9 ? v3(0, 1, 0) : v3(1, 0, 0), e1 = t.sub(a.clone().multiplyScalar(t.dot(a))).normalize(), e2 = a.clone().cross(e1); return { a, e1, e2 }; }
export function sphereUV(geo, c, axis = v3(1, 0, 0)) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, uv = new Float32Array(P.count * 2), F = frame(axis), d = v3();
  for (let i = 0; i < P.count; i++) { d.fromBufferAttribute(P, i).sub(c).normalize(); uv[2 * i] = Math.atan2(d.dot(F.e2), d.dot(F.e1)) / (2 * Math.PI) + 0.5; uv[2 * i + 1] = Math.asin(Math.max(-1, Math.min(1, d.dot(F.a)))) / Math.PI + 0.5; }
  for (let i = 0; i < P.count; i += 3) { const u = [uv[2 * i], uv[2 * i + 2], uv[2 * i + 4]]; if (Math.max(...u) - Math.min(...u) > 0.5) for (let k = 0; k < 3; k++) if (u[k] < 0.5) uv[2 * (i + k)] += 1; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
// paint(p, n, ao, rnd) -> [r, g, b] sRGB 0..1: the prop's colour at surface point p (three axes) with normal n. The bake
// multiplies in a soft painted top light and inks the crevices (ao from the field: 1 open, 0 shut).
export function bakeSphere(f, c, rMax, paint, { w = 512, h = 256, axis = v3(1, 0, 0), ink = INK, inkAt = 0.55, light = 0.22, seed = 7, normalMap = true } = {}) {
  const cv = canvas(w, h), cx = cv.getContext('2d'), nv = canvas(w, h), nx = nv.getContext('2d');
  if (!canDraw(cx)) return { map: texOf(cv), normal: normalMap ? texOf(nv, { srgb: false }) : null };
  const img = cx.createImageData(w, h), nimg = nx.createImageData(w, h), F = frame(axis), d = v3(), p = v3(), t1 = v3(), n = v3(), E = 1.5e-3, R = rng(seed);
  const at = (x, y, z) => f(t1.set(x, y, z));
  for (let j = 0; j < h; j++) {
    const lat = (0.5 - (j + 0.5) / h) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    for (let i = 0; i < w; i++) {
      const lon = ((i + 0.5) / w - 0.5) * 2 * Math.PI;
      d.copy(F.e1).multiplyScalar(cl * Math.cos(lon)).addScaledVector(F.e2, cl * Math.sin(lon)).addScaledVector(F.a, sl);
      // from outside inward: the first crossing is the outermost surface along the ray
      let t = rMax, v = at(c.x + d.x * t, c.y + d.y * t, c.z + d.z * t), guard = 0;
      while (v > 4e-4 && t > 0 && guard++ < 200) { t -= Math.max(v * 0.9, 6e-4); v = at(c.x + d.x * t, c.y + d.y * t, c.z + d.z * t); }
      if (v < -4e-4) { let a = t, b = t + Math.max(v * -1, 1e-3); for (let k = 0; k < 8; k++) { const m = (a + b) / 2; if (at(c.x + d.x * m, c.y + d.y * m, c.z + d.z * m) < 0) a = m; else b = m; } t = (a + b) / 2; }
      p.set(c.x + d.x * t, c.y + d.y * t, c.z + d.z * t);
      n.set(at(p.x + E, p.y, p.z) - at(p.x - E, p.y, p.z), at(p.x, p.y + E, p.z) - at(p.x, p.y - E, p.z), at(p.x, p.y, p.z + E) - at(p.x, p.y, p.z - E)).normalize();
      // ambient occlusion: how far the field stays under the open distance a few steps out along the normal
      let occ = 0; for (let k = 1; k <= 5; k++) { const s = 0.012 * k; occ += (s - Math.max(0, at(p.x + n.x * s, p.y + n.y * s, p.z + n.z * s))) / s / (1 << k); }
      const ao = clamp01(1 - 1.6 * occ);
      let col = paint(p, n, ao, R);
      const top = 1 - light + light * 1.35 * smooth(-0.7, 0.9, n.y), dark = mix(0.55, 1, smooth(0.25, 0.9, ao));
      col = col.map(x => x * top * dark);
      if (ao < inkAt) { const k = smooth(inkAt, inkAt - 0.18, ao) * 0.85; col = col.map((x, q) => mix(x, ink[q], k)); }
      const o = (j * w + i) * 4; img.data[o] = 255 * clamp01(col[0]); img.data[o + 1] = 255 * clamp01(col[1]); img.data[o + 2] = 255 * clamp01(col[2]); img.data[o + 3] = 255;
      nimg.data[o] = 128 + 127 * n.x; nimg.data[o + 1] = 128 + 127 * n.y; nimg.data[o + 2] = 128 + 127 * n.z; nimg.data[o + 3] = 255;
    }
  }
  cx.putImageData(img, 0, 0); nx.putImageData(nimg, 0, 0);
  const map = texOf(cv); map.wrapT = THREE.ClampToEdgeWrapping;
  const normal = normalMap ? texOf(nv, { srgb: false }) : null; if (normal) normal.wrapT = THREE.ClampToEdgeWrapping;
  return { map, normal };
}

// paint a sculpt per vertex (a small prop's budget leaves too few texels for a sphere bake to land cleanly in its folds):
// paint(p, n, ao) at each vertex, a soft painted top light, crevices darkened and inked; sets the geometry's colour
export function paintVerts(geo, f, paint, { ink = INK, inkAt = 0.55, light = 0.22, step = 0.012, seed = 7 } = {}) {
  const P = geo.attributes.position, col = new Float32Array(P.count * 3), p = v3(), n = v3(), t1 = v3(), E = 1.5e-3, R = rng(seed);
  const at = (x, y, z) => f(t1.set(x, y, z));
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i);
    n.set(at(p.x + E, p.y, p.z) - at(p.x - E, p.y, p.z), at(p.x, p.y + E, p.z) - at(p.x, p.y - E, p.z), at(p.x, p.y, p.z + E) - at(p.x, p.y, p.z - E)).normalize();
    let occ = 0; for (let k = 1; k <= 5; k++) { const s = step * k; occ += (s - Math.max(0, at(p.x + n.x * s, p.y + n.y * s, p.z + n.z * s))) / s / (1 << k); }
    const ao = clamp01(1 - 1.6 * occ);
    let c = paint(p, n, ao, R);
    const top = 1 - light + light * 1.35 * smooth(-0.7, 0.9, n.y), dark = mix(0.55, 1, smooth(0.25, 0.9, ao));
    c = c.map(x => x * top * dark);
    if (ao < inkAt) { const k = smooth(inkAt, inkAt - 0.18, ao) * 0.85; c = c.map((x, q) => mix(x, ink[q], k)); }
    const lin = new THREE.Color().setRGB(clamp01(c[0]), clamp01(c[1]), clamp01(c[2]), THREE.SRGBColorSpace);
    col[i * 3] = Math.min(1, lin.r / VKL); col[i * 3 + 1] = Math.min(1, lin.g / VKL); col[i * 3 + 2] = Math.min(1, lin.b / VKL);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); return geo;
}
