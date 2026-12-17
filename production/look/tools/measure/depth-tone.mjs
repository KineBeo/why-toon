#!/usr/bin/env node
// G55 and G179 (scope shot:S1): far third against near third by the depth pass (B = 0 near, 255 far; 127 mid ignored). Contrast = luma std (8-bit) in the third.
// G55: far/near contrast ratio inside look.q.atmos_ratio. G179: ratio inside n1 to n2, far mean luma >= near mean luma, and far hue nearer to 220 deg than near by >= ATMOS_HUE_DEG (5 deg, literal of the G179 text).
import { measureBegin, pn, pr, loadFrames, loadPasses, count, lumaStats, hueSat, hueGap, f2, shotOf, verdict, fail, sizeCheck } from './_img.mjs';

const ATMOS_HUE_DEG = 5, BLUE = 220;
const b = measureBegin('depth-tone.mjs', ['G55', 'G179'], 'scope shot:S1.');
const shot = shotOf(b.val, b.gate), fails = [];
const [lo, hi] = b.gate === 'G55' ? pr(b, 'look.q.atmos_ratio') : [pn(b, 'look.s09.k06_atmospheric_perspective.n1'), pn(b, 'look.s09.k06_atmospheric_perspective.n2')];
const key = b.gate === 'G55' ? 'look.q.atmos_ratio' : 'look.s09.k06_atmospheric_perspective.n1 n2';
const fr = loadFrames(b, shot);
for (const f of fr) {
  const ps = loadPasses(b, shot, f, ['id', 'depth']); sizeCheck(b, f.img, ps.third, 'depth pass');
  const far = new Uint8Array(ps.third.length), near = new Uint8Array(ps.third.length);
  for (let i = 0; i < far.length; i++) { if (!ps.idx[i]) continue; if (ps.third[i] === 255) far[i] = 1; else if (ps.third[i] === 0) near[i] = 1; }
  if (!count(far) || !count(near)) { fails.push(`${shot} frame ${f.digits} has no far or no near third pixel`); continue; }
  const F = lumaStats(f.img, far), N = lumaStats(f.img, near), q = F.std / N.std;
  if (q < lo || q > hi) fails.push(`${shot} frame ${f.digits} far/near contrast ${f2(q)} x outside ${lo} to ${hi} x (${key})`);
  if (b.gate === 'G179') {
    if (F.mean < N.mean) fails.push(`${shot} frame ${f.digits} far mean luma ${f2(F.mean)} below near ${f2(N.mean)} (8-bit)`);
    const hf = hueSat(f.img, far, 0.08).hue, hn = hueSat(f.img, near, 0.08).hue, shift = hueGap(hn, BLUE) - hueGap(hf, BLUE);
    if (!(shift >= ATMOS_HUE_DEG)) fails.push(`${shot} frame ${f.digits} far hue ${f2(hf)} deg is ${f2(shift)} deg nearer to ${BLUE} deg than near ${f2(hn)} deg, needed >= ${ATMOS_HUE_DEG} deg`);
  }
}
verdict(b, fails, `${shot} far/near contrast inside ${lo} to ${hi} x${b.gate === 'G179' ? ', far lighter and bluer' : ''} over ${fr.length} frames`);
