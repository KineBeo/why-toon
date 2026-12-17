#!/usr/bin/env node
// G243: hue of the shadow part of the light-only pass (scope shot:S1). Shadow = pixels with an id and N.L <= 0 in <frame>.light.png; their rendered colour is measured in the frame.
// Pass per frame when mean hue is inside look.pyr.shadow_hue_band (deg) or mean saturation <= look.pyr.shadow_sat_neutral.
import { measureBegin, pn, pr, loadFrames, loadPasses, count, hueSat, f2, shotOf, verdict, sizeCheck } from './_img.mjs';

const b = measureBegin('shadow-hue.mjs', ['G243'], 'scope shot:S1.');
const shot = shotOf(b.val, b.gate), [lo, hi] = pr(b, 'look.pyr.shadow_hue_band'), neutral = pn(b, 'look.pyr.shadow_sat_neutral'), fails = [];
const fr = loadFrames(b, shot);
for (const f of fr) {
  const ps = loadPasses(b, shot, f, ['light']); sizeCheck(b, f.img, ps.lit, 'light pass');
  const sh = new Uint8Array(ps.lit.length); for (let i = 0; i < sh.length; i++) sh[i] = ps.any[i] && !ps.lit[i] ? 1 : 0;
  if (!count(sh)) { fails.push(`${shot} frame ${f.digits} has no shadow pixel in the light pass`); continue; }
  const { hue, sat } = hueSat(f.img, sh, 0);
  if (!((hue >= lo && hue <= hi) || sat <= neutral)) fails.push(`${shot} frame ${f.digits} shadow hue ${f2(hue)} deg outside ${lo} to ${hi} deg (look.pyr.shadow_hue_band) and saturation ${f2(sat)} above ${neutral} (look.pyr.shadow_sat_neutral)`);
}
verdict(b, fails, `${shot} shadow hue inside ${lo} to ${hi} deg or saturation <= ${neutral} over ${fr.length} frames`);
