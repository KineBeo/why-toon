#!/usr/bin/env node
// Clipping measures on rendered frames. G70 (pixels at 255 in all channels, sky excluded, <= ceiling), G191 (clipped share not above the baseline frame and inside look.q.clip_frame),
// G182 (pixels at luma 255 under n1 %, pixels at 0 under n3 %), G159 (character pixels above luma n1 under n2 % of the character area), G125 (metal pixels at 255 <= n3 %, scope material:<id>, all shots).
// G191 reads the baseline frame from the tree.json film template `style_baseline_frame` ({shot}); no template or no file is a FAIL.
import fs from 'node:fs';
import { measureBegin, pn, loadFrames, loadPasses, classMask, idMask, count, lumaAt, decodePng, f2, shotOf, verdict, shotList, fail, sizeCheck } from './_img.mjs';

const b = measureBegin('clip.mjs', ['G70', 'G191', 'G182', 'G159', 'G125'], 'G70 G191 G182 G159: scope shot:S1; G125: scope material:<id> (metal pixels of every shot).');
const fails = [];
const all255 = (d, i) => d[i * 4] === 255 && d[i * 4 + 1] === 255 && d[i * 4 + 2] === 255;
const share = (img, skip) => { let c = 0, t = 0; const n = img.w * img.h; for (let i = 0; i < n; i++) { if (skip && skip[i]) continue; t++; if (all255(img.data, i)) c++; } return t ? (100 * c) / t : 0; };
let msg = '';
if (b.gate === 'G70') {
  const shot = shotOf(b.val, b.gate), ceil = pn(b, 'look.s03.k08_clip_check.n3'), floor = pn(b, 'look.s03.k08_clip_check.n2');
  const fr = loadFrames(b, shot);
  fr.forEach((f) => {
    const sky = classMask(loadPasses(b, shot, f), 'sky'); sizeCheck(b, f.img, sky, 'sky mask');
    const s = share(f.img, sky);
    if (s > ceil || s < floor) fails.push(`${shot} frame ${f.digits} non-sky pixels at 255 ${f2(s)} % outside ${floor} to ${ceil} % (look.s03.k08_clip_check.n2 n3)`);
  });
  msg = `${shot} non-sky pixels at 255 inside ${floor} to ${ceil} % over ${fr.length} frames`;
} else if (b.gate === 'G191') {
  const shot = shotOf(b.val, b.gate), lim = pn(b, 'look.q.clip_frame');
  let bp; try { bp = b.c.at('style_baseline_frame', { version: b.version, shot }); } catch { fail(b.gate, 'tree.json has no film template style_baseline_frame ({BASELINE} frame of the shot)'); }
  if (!fs.existsSync(bp)) fail(b.gate, `baseline frame ${bp} does not exist`);
  const base = share(decodePng(bp, b.gate));
  const fr = loadFrames(b, shot);
  fr.forEach((f) => {
    const s = share(f.img);
    if (s > lim) fails.push(`${shot} frame ${f.digits} clipped ${f2(s)} % of frame above ${lim} % (look.q.clip_frame)`);
    if (s > base) fails.push(`${shot} frame ${f.digits} clipped ${f2(s)} % above the baseline frame ${f2(base)} %`);
  });
  msg = `${shot} clipped share <= baseline ${f2(base)} % and <= ${lim} % over ${fr.length} frames`;
} else if (b.gate === 'G182') {
  const shot = shotOf(b.val, b.gate), hi = pn(b, 'look.s09.k09_clipping_and_glare_control.n1'), lo = pn(b, 'look.s09.k09_clipping_and_glare_control.n3');
  const fr = loadFrames(b, shot);
  fr.forEach((f) => {
    const n = f.img.w * f.img.h; let w = 0, k = 0;
    for (let i = 0; i < n; i++) { const l = lumaAt(f.img.data, i); if (Math.round(l) >= 255) w++; if (Math.round(l) <= 0) k++; }
    if ((100 * w) / n >= hi) fails.push(`${shot} frame ${f.digits} luma 255 on ${f2((100 * w) / n)} % of pixels, limit under ${hi} % (look.s09.k09_clipping_and_glare_control.n1)`);
    if ((100 * k) / n >= lo) fails.push(`${shot} frame ${f.digits} luma 0 on ${f2((100 * k) / n)} % of pixels, limit under ${lo} % (look.s09.k09_clipping_and_glare_control.n3)`);
  });
  msg = `${shot} luma 255 under ${hi} % and luma 0 under ${lo} % over ${fr.length} frames`;
} else if (b.gate === 'G159') {
  const shot = shotOf(b.val, b.gate), hl = pn(b, 'look.s08.k07_stylized_specular.n1'), lim = pn(b, 'look.s08.k07_stylized_specular.n2');
  const fr = loadFrames(b, shot); let seen = 0;
  fr.forEach((f) => {
    const m = classMask(loadPasses(b, shot, f), 'character'); sizeCheck(b, f.img, m, 'character mask');
    const t = count(m); if (!t) return; seen++;
    let h = 0; for (let i = 0; i < m.length; i++) if (m[i] && lumaAt(f.img.data, i) > hl) h++;
    if ((100 * h) / t >= lim) fails.push(`${shot} frame ${f.digits} character pixels above luma ${hl} are ${f2((100 * h) / t)} % of its area, limit under ${lim} % (look.s08.k07_stylized_specular.n2)`);
  });
  if (!seen) fails.push(`${shot} has no character mask pixel in any frame`);
  msg = `${shot} character highlights above luma ${hl} under ${lim} % of its area over ${seen} frames`;
} else if (b.gate === 'G125') {
  const mat = b.val, lim = pn(b, 'look.s06.k09_metal_roughness.n3');
  let c = 0, t = 0;
  for (const shot of shotList(b.c)) for (const f of loadFrames(b, shot)) {
    const ps = loadPasses(b, shot, f);
    const named = ps.ids.some((e) => e.class === 'metal' && String(e.id).includes(mat));
    const m = idMask(ps, (e) => e.class === 'metal' && (!named || String(e.id).includes(mat)));
    sizeCheck(b, f.img, m, 'metal mask');
    for (let i = 0; i < m.length; i++) if (m[i]) { t++; if (all255(f.img.data, i)) c++; }
  }
  if (!t) fail(b.gate, `no metal pixel of ${mat} in any rendered frame`);
  if ((100 * c) / t > lim) fails.push(`${mat} metal pixels at 255 ${f2((100 * c) / t)} % above ${lim} % (look.s06.k09_metal_roughness.n3)`);
  msg = `${mat} metal pixels at 255 ${f2((100 * c) / t)} % <= ${lim} % over ${t} px`;
}
verdict(b, fails, msg);
