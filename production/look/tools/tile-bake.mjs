// SOP 04 K2 K6 (G81, G86): the albedo bake of material-make --seamless. Pure function on RGBA bytes.
//   1. flatten: divide out the scan's row and column light profiles (smoothed over 7 px with wrap-around), so a brighter border band or a
//      gradient cannot repeat as a line every tile; the grain stays (it averages out over a whole row).
//   2. range: texels under the albedo floor (linear luma) get a grey lift up to it, texels over the ceiling scale down to it, so >= 98 % of texels are in range.
export const LIN = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const ENC = (l) => { const v = l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055; return Math.max(0, Math.min(255, Math.round(v * 255))); };
const lumaLin = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;


export function bakeSeamless({ w, h, rgba }, { floor = 0.03, ceil = 0.9, radius = 3 } = {}) {   // radius 0 (--destripe): every row and column pattern goes, for paint that must have no line in it
  const N = w * h, L = new Float64Array(N), lin = new Float64Array(N * 3);
  for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) lin[i * 3 + k] = LIN(rgba[i * 4 + k]); L[i] = lumaLin(lin[i * 3], lin[i * 3 + 1], lin[i * 3 + 2]); }
  let mean = 0; for (let i = 0; i < N; i++) mean += L[i]; mean /= N;
  // row and column light profiles (grain averages out over a whole row), smoothed with wrap-around so a border band and a gradient both go
  const col = new Float64Array(w), row = new Float64Array(h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { col[x] += L[y * w + x] / h; row[y] += L[y * w + x] / w; }
  const smooth = (p, r) => { const n = p.length, o = new Float64Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = -r; k <= r; k++) s += p[((i + k) % n + n) % n]; o[i] = s / (2 * r + 1); } return o; };
  const cs = smooth(col, radius), rs = smooth(row, radius);
  const out = new Uint8Array(rgba.length), lo = floor * 1.02, hi = ceil * 0.98;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, g = (mean * mean) / Math.max(1e-5, cs[x] * rs[y]);
    const c = [0, 1, 2].map((k) => lin[i * 3 + k] * g); let l = L[i] * g;
    if (l > hi) { for (let k = 0; k < 3; k++) c[k] *= hi / l; l = hi; }
    if (l < lo) for (let k = 0; k < 3; k++) c[k] += lo - l;   // a grey lift: a black texel has no hue to keep
    for (let k = 0; k < 3; k++) out[i * 4 + k] = ENC(Math.min(1, c[k]));
    out[i * 4 + 3] = rgba[i * 4 + 3];
  }
  return { w, h, rgba: out };
}

// the numbers the gates read: border-vs-interior luma (8-bit, 4 px border), share of texels inside floor..ceil (linear)
export function tileStats({ w, h, rgba }, { floor = 0.03, ceil = 0.9 } = {}) {
  let bS = 0, bN = 0, iS = 0, iN = 0, inR = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, y8 = 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
    const l = lumaLin(LIN(rgba[i]), LIN(rgba[i + 1]), LIN(rgba[i + 2])); if (l >= floor && l <= ceil) inR++;
    const edge = x < 4 || y < 4 || x >= w - 4 || y >= h - 4, mid = x > w / 4 && x < 3 * w / 4 && y > h / 4 && y < 3 * h / 4;
    if (edge) { bS += y8; bN++; } else if (mid) { iS += y8; iN++; } }
  return { borderMinusInterior: bS / bN - iS / iN, inRangePct: (100 * inR) / (w * h) };
}
