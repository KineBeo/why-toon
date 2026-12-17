#!/usr/bin/env node
// G167: character in the set, per sampled frame. lit-side luma and shadow-side luma of the character divided by those of the set both within look.film.toon_set_ratio;
// the warm-cool hue gap (hue of the mean lit colour minus hue of the mean shadow colour, signed degrees) of the character is within look.film.toon_wc_tol of the set's.
// Lit side = pixels the light pass marks N.L > 0. Set = every id except character, face and sky. Measured in the frame, nothing from params.
import { setup, pr, pn, fail, done, wrongGate, needShot, shotFrames, idMask, isCls, isSet, litMask, pick, mean, count, hueOf, f3 } from './_img2.mjs';

const USAGE = `usage: node measure/set-match.mjs <film-root> G167 shot:<S> <vNNN>   |   --film <root> --shot <S> --version <vNNN> [--frames n]
Exit 0 + "PASS G167 ..." or exit 1 + "FAIL G167 <reason>". Bounds: look.film.toon_set_ratio, look.film.toon_wc_tol.`;
const S = setup('G167', USAGE);
wrongGate(S.G, 'set-match', ['G167']); needShot(S);
const [rLo, rHi] = pr(S.params, 'look.film.toon_set_ratio', S.G), tol = pn(S.params, 'look.film.toon_wc_tol', S.G);
const bad = [], lines = []; let seen = 0;
const side = (f, m) => {
  const col = (mask) => { const px = []; for (let i = 0; i < mask.length; i++) if (mask[i]) px.push(i); return px.length ? [0, 1, 2].map((k) => mean(px.map((i) => f.img.rgba[i * 4 + k]))) : null; };
  const lit = litMask(f, m, true), sh = litMask(f, m, false);
  return { lit, sh, litL: count(lit) ? mean(pick(f.lin, lit)) : NaN, shL: count(sh) ? mean(pick(f.lin, sh)) : NaN, litC: col(lit), shC: col(sh) };
};
const gap = (s) => { if (!s.litC || !s.shC) return NaN; const d = hueOf(...s.litC).h - hueOf(...s.shC).h; return ((d + 540) % 360) - 180; };
for (const f of shotFrames(S, Number(S.a.frames ?? 6))) {
  const ch = idMask(f, (e) => isCls('character')(e) || isCls('face')(e)), set = idMask(f, isSet);
  if (count(ch) < 50 || count(set) < 50) continue;
  seen++;
  const c = side(f, ch), s = side(f, set), rl = c.litL / s.litL, rs = c.shL / s.shL, gc = gap(c), gs = gap(s);
  lines.push(`${f.frame}: lit x${f3(rl)}, shadow x${f3(rs)}, warm-cool gap ${f3(gc)} vs ${f3(gs)} deg`);
  if (Number.isFinite(rl) && (rl < rLo || rl > rHi)) bad.push(`frame ${f.frame}: lit-side luma ratio ${f3(rl)} is outside ${rLo} to ${rHi} (look.film.toon_set_ratio)`);
  if (Number.isFinite(rs) && (rs < rLo || rs > rHi)) bad.push(`frame ${f.frame}: shadow-side luma ratio ${f3(rs)} is outside ${rLo} to ${rHi} (look.film.toon_set_ratio)`);
  if (Number.isFinite(gc) && Number.isFinite(gs) && Math.abs(gc - gs) > tol) bad.push(`frame ${f.frame}: warm-cool gap differs by ${f3(Math.abs(gc - gs))} deg, over ${tol} deg (look.film.toon_wc_tol)`);
  if (!Number.isFinite(rl) && !Number.isFinite(rs)) bad.push(`frame ${f.frame}: no lit or shadow side to compare`);
}
if (!seen) fail(S.G, `${S.val}: no frame has both a character and a set`);
done(S.G, 'set-match', [`${S.val} ${lines.join(' | ')}`], bad);
