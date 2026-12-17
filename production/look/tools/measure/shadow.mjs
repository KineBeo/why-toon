#!/usr/bin/env node
// Shadow, ambient occlusion and bounce of one shot. Serves three gates:
//   G141 lighting/<v>/rig.json shots.<S>.lights[sun].shadow.radius within look.s07.k08_shadow_softness.n1 to .n2, shadow.bias set and within the range of look.film.shadow_bias;
//        peter-panning: the lowest 3 rows of the character mask lie at most look.s07.k08_shadow_softness.n3 px (mean) from the nearest contact-class pixel.
//   G142 shots.<S>.ao_intensity (rig) within look.s07.k09_ao_grounding.n1 to .n2; contact-class pixels keep p5 luma8 >= n3 (not crushed to black).
//   G144 shadow side = scene pixels (not sky) the light pass marks N.L <= 0; mean 8-bit luma within look.s07.k11_bounce_and_indirect_light.n1 to .n2.
// Frames sampled from the mask pass. Frames without a character or contact mask skip those parts.
import { setup, pn, pv, fail, done, wrongGate, needShot, shotFrames, idMask, isCls, isScene, litMask, pick, mean, pct, count, readJsonOpt, f3 } from './_img2.mjs';

const USAGE = `usage: node measure/shadow.mjs <film-root> G141|G142|G144 shot:<S> <vNNN>   |   --film <root> --shot <S> --version <vNNN> --gate <G> [--frames n]
Exit 0 + "PASS <G> ..." or exit 1 + "FAIL <G> <reason>". G141 and G142 read the rig first (static), then the frames.`;
const S = setup('G141', USAGE);
wrongGate(S.G, 'shadow', ['G141', 'G142', 'G144']); needShot(S);
const { G, params } = S, bad = [], lines = [];
const rig = readJsonOpt(S.c.at('lighting_rig', { version: S.version }))?.shots?.[S.val] ?? (G === 'G144' ? null : fail(G, `lighting rig has no shot ${S.val}`));
const frames = shotFrames(S, Number(S.a.frames ?? 4));
if (G === 'G141') {
  const lo = pn(params, 'look.s07.k08_shadow_softness.n1', G), hi = pn(params, 'look.s07.k08_shadow_softness.n2', G), gap = pn(params, 'look.s07.k08_shadow_softness.n3', G);
  let bR = pv(params, 'look.film.shadow_bias', G); const bRange = [-0.002, -0.0001];
  const sun = (rig.lights ?? []).find((l) => l.kind === 'sun'), sh = sun?.shadow;
  if (!sh) bad.push('the sun light has no shadow block');
  else {
    if (!(sh.radius >= lo && sh.radius <= hi)) bad.push(`shadow.radius ${sh.radius} is outside ${lo} to ${hi} (look.s07.k08_shadow_softness)`);
    if (typeof sh.bias !== 'number') bad.push('shadow.bias is not set');
    else if (sh.bias < bRange[0] || sh.bias > bRange[1]) bad.push(`shadow.bias ${sh.bias} is outside ${bRange[0]} to ${bRange[1]} (look.film.shadow_bias ${bR})`);
    lines.push(`radius ${sh.radius}, bias ${sh.bias}`);
  }
  for (const f of frames) {
    const ch = idMask(f, isCls('character')), ct = idMask(f, isCls('contact'));
    if (count(ch) < 50 || !count(ct)) continue;
    let low = 0; for (let i = 0; i < ch.length; i++) if (ch[i]) low = Math.max(low, (i / f.w) | 0);
    const feet = []; for (let y = low - 2; y <= low; y++) for (let x = 0; x < f.w; x++) if (ch[y * f.w + x]) feet.push([x, y]);
    const cpx = []; for (let i = 0; i < ct.length; i++) if (ct[i]) cpx.push([i % f.w, (i / f.w) | 0]);
    const ds = feet.filter((_, i) => i % 3 === 0).map(([x, y]) => Math.min(...cpx.map(([cx, cy]) => Math.hypot(cx - x, cy - y))));
    const d = mean(ds); lines.push(`${f.frame}: feet to contact ${f3(d)} px`);
    if (d > gap) bad.push(`frame ${f.frame}: gap between character and contact shadow ${f3(d)} px is over ${gap} px (peter-panning)`);
  }
} else if (G === 'G142') {
  const lo = pn(params, 'look.s07.k09_ao_grounding.n1', G), hi = pn(params, 'look.s07.k09_ao_grounding.n2', G), floor = pn(params, 'look.s07.k09_ao_grounding.n3', G);
  const ao = rig.ao_intensity ?? fail(G, `rig shot ${S.val} has no ao_intensity (ao: ${rig.ao})`);
  if (ao < lo || ao > hi) bad.push(`AO intensity ${ao} is outside ${lo} to ${hi} (look.s07.k09_ao_grounding)`);
  lines.push(`ao ${ao}`);
  for (const f of frames) {
    const ct = idMask(f, isCls('contact')); if (!count(ct)) continue;
    const p5 = pct(pick(f.l8, ct), 5); lines.push(`${f.frame}: contact p5 luma ${f3(p5)}`);
    if (p5 < floor) bad.push(`frame ${f.frame}: shadowed contact pixels p5 luma ${f3(p5)} is under ${floor} (crushed black)`);
  }
} else {
  const lo = pn(params, 'look.s07.k11_bounce_and_indirect_light.n1', G), hi = pn(params, 'look.s07.k11_bounce_and_indirect_light.n2', G);
  for (const f of frames) {
    const sh = litMask(f, idMask(f, isScene), false), n = count(sh);
    if (n < 50) continue;
    const mu = mean(pick(f.l8, sh)); lines.push(`${f.frame}: shadow side luma ${f3(mu)}`);
    if (mu < lo || mu > hi) bad.push(`frame ${f.frame}: shadow-side luma ${f3(mu)} is outside ${lo} to ${hi} (look.s07.k11_bounce_and_indirect_light)`);
  }
  if (!lines.length) fail(G, `${S.val}: no frame has a shadow side`);
}
done(G, 'shadow', [`${S.val} ${lines.join(' | ')}`], bad);
