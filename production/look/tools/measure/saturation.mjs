#!/usr/bin/env node
// Mean saturation (HSV, 0 to 1) of mask regions. G53: accent mean >= n1 x set mean, set mean inside n2 to n3 (shot). G163: character mean within n1 x to n2 x of the set mean (shot).
// The set is every identified pixel that is not sky, not character and not accent.
import { fail, measureBegin, pn, loadFrames, loadPasses, classMask, idMask, count, hueSat, f2, shotOf, verdict, sizeCheck, mean } from './_img.mjs';

const b = measureBegin('saturation.mjs', ['G53', 'G163'], 'scope shot:S1.');
const shot = shotOf(b.val, b.gate), fails = [];
const acc = [], set = [], chr = [];
for (const f of loadFrames(b, shot)) {
  const ps = loadPasses(b, shot, f);
  const A = classMask(ps, 'accent'), C = classMask(ps, 'character'), S = classMask(ps, 'sky');
  sizeCheck(b, f.img, A, 'accent mask');
  const set_ = new Uint8Array(A.length);
  for (let i = 0; i < A.length; i++) set_[i] = ps.idx[i] && !S[i] && !C[i] && !A[i] ? 1 : 0;
  if (count(set_)) set.push(hueSat(f.img, set_).sat);
  if (count(A)) acc.push(hueSat(f.img, A).sat);
  if (count(C)) chr.push(hueSat(f.img, C).sat);
}
if (!set.length) fail(b.gate, `${shot} has no set pixel in any frame`);
const sm = mean(set); let msg;
if (b.gate === 'G53') {
  const r = pn(b, 'look.s02.k08_sat_hierarchy.n1'), lo = pn(b, 'look.s02.k08_sat_hierarchy.n2'), hi = pn(b, 'look.s02.k08_sat_hierarchy.n3');
  if (!acc.length) fail(b.gate, `${shot} has no accent pixel in any frame`);
  const am = mean(acc);
  if (am < r * sm) fails.push(`${shot} accent saturation ${f2(am)} is ${f2(am / sm)} x set mean ${f2(sm)}, needed >= ${r} x (look.s02.k08_sat_hierarchy.n1)`);
  if (sm < lo || sm > hi) fails.push(`${shot} set mean saturation ${f2(sm)} outside ${lo} to ${hi} (look.s02.k08_sat_hierarchy.n2 n3)`);
  msg = `${shot} accent ${f2(am)} = ${f2(am / sm)} x set mean ${f2(sm)}, set inside ${lo} to ${hi}`;
} else {
  const lo = pn(b, 'look.s08.k10_character_to_set_style_consistency.n1'), hi = pn(b, 'look.s08.k10_character_to_set_style_consistency.n2');
  if (!chr.length) fail(b.gate, `${shot} has no character pixel in any frame`);
  const cm = mean(chr), q = cm / sm;
  if (q < lo || q > hi) fails.push(`${shot} character saturation ${f2(cm)} is ${f2(q)} x set mean ${f2(sm)}, needed ${lo} to ${hi} x (look.s08.k10_character_to_set_style_consistency.n1 n2)`);
  msg = `${shot} character ${f2(cm)} = ${f2(q)} x set mean ${f2(sm)}, inside ${lo} to ${hi} x`;
}
verdict(b, fails, msg);
