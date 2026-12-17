#!/usr/bin/env node
// Exposure measures. G68 (film:all): exposureEV identical in every shot grade file (range <= n1) and grey card luma inside look.q.grey_card. G69 (shot): grey card patch luma inside look.q.grey_card.
// G124 (shot): pixels >= n1 (254) at most n2 % and pixels <= n3 (2) at most n4 % of every frame (false colour). G139 (film:all): per-shot mean luma spread <= n1 (8-bit) and one exposure value.
// Grey card = ID class `greycard` in the grey card pass frames/<v>/<shot>/greycard/ (look-render --greycard) (or an id containing grey-card); none in the pass is a FAIL. Exposure values come from grade/<version>/<shot>.json (exposureEV, toneMappingExposure), else rig.json exposure_delta_ev.
import { measureBegin, pn, pr, loadFrames, loadPasses, idMask, count, lumaStats, lumaAt, f2, shotOf, verdict, shotList, fail, sizeCheck, readJsonOpt } from './_img.mjs';

const b = measureBegin('exposure.mjs', ['G68', 'G69', 'G124', 'G139'], 'shot:S1 for G69 G124; film:all for G68 G139.');
const fails = [];
const cardLuma = (shot) => {
  const v = [];
  for (const f of loadFrames(b, shot, 'greycard')) {   // SOP 03 K7: the card lives only in the grey card review pass
    const m = idMask(loadPasses(b, shot, f, ['id'], 'greycard'), (e) => e.class === 'greycard' || String(e.id).includes('grey-card')); sizeCheck(b, f.img, m, 'grey card mask');
    if (count(m)) v.push(lumaStats(f.img, m).mean / 255);
  }
  return v;
};
const exposureValues = (key) => {
  const rig = readJsonOpt(b.c.at('lighting_rig', { version: b.version }));
  return shotList(b.c).map((s) => { const g = readJsonOpt(b.c.at('grade', { version: b.version, shot: s })); const v = g?.[key] ?? g?.exposureEV ?? g?.toneMappingExposure ?? rig?.exposure_delta_ev; return { s, v }; });
};
const spread = (vals) => { const miss = vals.filter((x) => x.v === undefined || x.v === null); if (miss.length) fail(b.gate, `no exposure value for ${miss.map((x) => x.s).join(' ')}`); const n = vals.map((x) => Number(x.v)); return Math.max(...n) - Math.min(...n); };
let msg;
if (b.gate === 'G69') {
  const shot = shotOf(b.val, b.gate), [lo, hi] = pr(b, 'look.q.grey_card'), v = cardLuma(shot);
  if (!v.length) fail(b.gate, `${shot} has no grey card patch in the ID pass`);
  v.forEach((x) => { if (x < lo || x > hi) fails.push(`${shot} grey card luma ${f2(x)} (sRGB 0 to 1) outside ${lo} to ${hi} (look.q.grey_card)`); });
  msg = `${shot} grey card luma inside ${lo} to ${hi} over ${v.length} frames`;
} else if (b.gate === 'G124') {
  const shot = shotOf(b.val, b.gate), cl = pn(b, 'look.s06.k08_false_color.n1'), clp = pn(b, 'look.s06.k08_false_color.n2'), cr = pn(b, 'look.s06.k08_false_color.n3'), crp = pn(b, 'look.s06.k08_false_color.n4');
  const fr = loadFrames(b, shot);
  fr.forEach((f) => {
    const n = f.img.w * f.img.h; let hiN = 0, loN = 0;
    for (let i = 0; i < n; i++) { const l = lumaAt(f.img.data, i); if (l >= cl) hiN++; if (l <= cr) loN++; }
    if ((100 * hiN) / n > clp) fails.push(`${shot} frame ${f.digits} pixels >= ${cl} are ${f2((100 * hiN) / n)} % above ${clp} % (look.s06.k08_false_color.n1 n2)`);
    if ((100 * loN) / n > crp) fails.push(`${shot} frame ${f.digits} pixels <= ${cr} are ${f2((100 * loN) / n)} % above ${crp} % (look.s06.k08_false_color.n3 n4)`);
  });
  msg = `${shot} clipped <= ${clp} % and crushed <= ${crp} % over ${fr.length} frames`;
} else if (b.gate === 'G68') {
  const lim = pn(b, 'look.s03.k06_exposure_ev_fixed_per_film.n1'), [lo, hi] = pr(b, 'look.q.grey_card'), sp = spread(exposureValues('exposureEV'));
  if (sp > lim) fails.push(`exposureEV range ${f2(sp)} across shots above ${lim} (look.s03.k06_exposure_ev_fixed_per_film.n1)`);
  let seen = 0;
  for (const s of shotList(b.c)) cardLuma(s).forEach((x) => { seen++; if (x < lo || x > hi) fails.push(`${s} grey card luma ${f2(x)} outside ${lo} to ${hi} (look.q.grey_card)`); });
  if (!seen) fails.push('no shot has a grey card patch in its ID pass');
  msg = `exposureEV range ${f2(sp)} <= ${lim}; grey card luma inside ${lo} to ${hi} over ${seen} frames`;
} else {
  const lim = pn(b, 'look.s07.k06_one_exposure_for_the_film.n2'), sp = spread(exposureValues('toneMappingExposure'));
  if (sp > 0) fails.push(`toneMappingExposure differs across shots by ${f2(sp)} (look.s07.k06_one_exposure_for_the_film)`);
  const means = shotList(b.c).map((s) => ({ s, m: lumaStats(loadFrames(b, s)[0].img).mean })), d = Math.max(...means.map((x) => x.m)) - Math.min(...means.map((x) => x.m));
  if (d > lim) fails.push(`per-shot mean luma spread ${f2(d)} (8-bit) above ${lim} (look.s07.k06_one_exposure_for_the_film.n2)`);
  msg = `one exposure value; per-shot mean luma spread ${f2(d)} (8-bit) <= ${lim}`;
}
verdict(b, fails, msg);
