// craft: painted canvases and their textures (moved from hall/lib.js, 02/12, unchanged): a canvas drawn by a function, its
// texture, a css colour from sRGB 0..1, the kit's ink colour, a height canvas to a normal map, and the per-page cache every
// painter keys its canvas by (once).
import * as THREE from 'three';
import { clamp01 } from './math.js';

// ---------------------------------------------------------------- canvases (a test's stub canvas draws nothing: no bake)
export const canvas = (w, h, draw) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'); if (draw) draw(c, w, h); return cv; };
export const texOf = (cv, { srgb = true, repeat = null } = {}) => { const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (repeat) t.repeat.set(...repeat); return t; };
export const css = (c, a = 1) => `rgba(${c.map(v => Math.round(255 * clamp01(v))).join(',')},${a})`;
export const INK = [0.2, 0.1, 0.09];   // dark brown/plum, never black (the bible: ink lines dark brown on sets)
export const canDraw = c => !!(c && typeof c.getImageData === 'function' && c.createImageData?.(1, 1)?.data);

// a height canvas -> a tangent-space normal map (Sobel)
export function normalFrom(cv, strength = 2.5) {
  const w = cv.width, h = cv.height, c = cv.getContext('2d'), out = canvas(w, h), o = out.getContext('2d');
  if (!canDraw(c)) return texOf(out, { srgb: false });
  const src = c.getImageData(0, 0, w, h).data, img = o.createImageData(w, h), H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1));
    const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1));
    let nx = -dx * strength, ny = dy * strength, nz = 1; const l = Math.hypot(nx, ny, nz); const i = (y * w + x) * 4;
    img.data[i] = 128 + 127 * nx / l; img.data[i + 1] = 128 + 127 * ny / l; img.data[i + 2] = 128 + 127 * nz / l; img.data[i + 3] = 255;
  }
  o.putImageData(img, 0, 0); return texOf(out, { srgb: false });
}

const ONCE = new Map();
export const once = (k, f) => ONCE.has(k) ? ONCE.get(k) : ONCE.set(k, f()).get(k);
