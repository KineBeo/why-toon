#!/usr/bin/env node
// G189: grade off against grade on, per sampled frame of one shot.
// On frames: frames/<v>/<shot>/<frame>.png. Off frames: frames/<v>/<shot>/grade-off/<frame>.png (the tester's renderer writes them with the grade disabled; this tool only diffs).
// luma std gain <= look.q.post_contrast_gain, mean hue shift <= look.film.grade_hue_shift (deg, pixels with saturation over 0.1), corner drop (on minus off, share of the centre luma) <= upper bound of look.q.vignette.
import fs from 'node:fs';
import path from 'node:path';
import { setup, pn, pr, fail, done, needShot, wrongGate, maskFrames, readImage, planes, hueOf, mean, std, f3 } from './_img2.mjs';

const USAGE = `usage: node measure/grade-offon.mjs <film-root> G189 shot:<S> <vNNN>   |   --film <root> --shot <S> --version <vNNN> [--frames n]
Diffs frames/<v>/<shot>/<frame>.png (grade on) with frames/<v>/<shot>/grade-off/<frame>.png (grade off). Exit 0 + "PASS G189 ..." or exit 1 + "FAIL G189 <reason>".
A missing off frame is a FAIL (the tool does not render).`;
const S = setup('G189', USAGE, { value: [] });
wrongGate(S.G, 'grade-offon', ['G189']); needShot(S);
const gainMax = pn(S.params, 'look.q.post_contrast_gain', S.G), hueMax = pn(S.params, 'look.film.grade_hue_shift', S.G), vig = pr(S.params, 'look.q.vignette', S.G);
const frames = maskFrames(S.c, S.G, S.version, S.val, Number(S.a.frames ?? 6));
const drop = (p, w, h) => {
  const cw = Math.round(w * 0.1), ch = Math.round(h * 0.1); let corner = [], centre = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const cx = x < cw || x >= w - cw, cy = y < ch || y >= h - ch;
    if (cx && cy) corner.push(p[y * w + x]);
    else if (Math.abs(x - w / 2) < w * 0.15 && Math.abs(y - h / 2) < h * 0.15) centre.push(p[y * w + x]);
  }
  const c0 = mean(centre); return c0 > 0 ? (c0 - mean(corner)) / c0 : 0;
};
const lines = [], bad = [];
for (const fr of frames) {
  const onP = S.c.at('frame_file', { version: S.version, shot: S.val, rest: `${fr}.png` });
  const offP = S.c.at('frame_file', { version: S.version, shot: S.val, rest: `grade-off/${fr}.png` });
  if (!fs.existsSync(offP)) { bad.push(`frame ${fr}: no grade-off render at ${path.relative(S.c.filmRoot, offP)}`); continue; }
  const on = readImage(onP, S.c, S.G), off = readImage(offP, S.c, S.G);
  if (on.w !== off.w || on.h !== off.h) { bad.push(`frame ${fr}: on ${on.w}x${on.h} and off ${off.w}x${off.h} differ in size`); continue; }
  const pOn = planes(on).lin, pOff = planes(off).lin;
  const sOn = std(pOn), sOff = std(pOff), gain = sOff > 0 ? (sOn - sOff) / sOff : 0;
  let ds = 0, n = 0;
  for (let i = 0; i < on.w * on.h; i++) {
    const a = hueOf(on.rgba[i * 4], on.rgba[i * 4 + 1], on.rgba[i * 4 + 2]), b = hueOf(off.rgba[i * 4], off.rgba[i * 4 + 1], off.rgba[i * 4 + 2]);
    if (a.s > 0.1 && b.s > 0.1) { const d = Math.abs(a.h - b.h) % 360; ds += Math.min(d, 360 - d); n++; }
  }
  const hue = n ? ds / n : 0, dd = drop(pOn, on.w, on.h) - drop(pOff, off.w, off.h);
  lines.push(`${fr}: std gain ${f3(gain)}, hue ${f3(hue)} deg, corner drop ${f3(dd)}`);
  if (gain > gainMax) bad.push(`frame ${fr}: luma std gain ${f3(gain)} is over ${gainMax} (look.q.post_contrast_gain)`);
  if (hue > hueMax) bad.push(`frame ${fr}: mean hue shift ${f3(hue)} deg is over ${hueMax} deg (look.film.grade_hue_shift)`);
  if (dd > vig[1]) bad.push(`frame ${fr}: corner drop ${f3(dd)} is over ${vig[1]} (look.q.vignette)`);
}
done(S.G, 'grade-offon', [`${S.val} ${lines.join(' | ')}`], bad);
