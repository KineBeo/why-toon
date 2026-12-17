#!/usr/bin/env node
// G244: character value range and edge match against the set, per sampled frame of one shot (masks character:* and set = everything but character, face and sky).
// Linear luma p5 and p95 of the character lie inside those of the set widened by look.pyr.char_value_margin; mean edge width and detail density of the character are
// look.pyr.char_edge_ratio times those of the set. Edge floor NOISE_FLOOR (0.02 linear luma) in _img2.mjs. A frame with no character pixels is skipped; a shot with none fails.
import { setup, pn, pr, done, fail, needShot, wrongGate, shotFrames, idMask, isCls, isSet, pct, pick, edgeStats, f3 } from './_img2.mjs';

const USAGE = `usage: node measure/char-match.mjs <film-root> G244 shot:<S> <vNNN>   |   --film <root> --shot <S> --version <vNNN> [--frames n]
Exit 0 + "PASS G244 ..." or exit 1 + "FAIL G244 <reason>". Bounds: look.pyr.char_value_margin, look.pyr.char_edge_ratio.`;
const S = setup('G244', USAGE);
wrongGate(S.G, 'char-match', ['G244']); needShot(S);
const margin = pn(S.params, 'look.pyr.char_value_margin', S.G), [rLo, rHi] = pr(S.params, 'look.pyr.char_edge_ratio', S.G);
const lines = [], bad = []; let seen = 0;
for (const f of shotFrames(S, Number(S.a.frames ?? 6))) {
  const ch = idMask(f, (e) => isCls('character')(e) || isCls('face')(e)), set = idMask(f, isSet);
  const nc = ch.reduce((a, b) => a + b, 0), ns = set.reduce((a, b) => a + b, 0);
  if (nc < 50) continue;
  if (ns < 50) { bad.push(`frame ${f.frame}: no set pixels to compare with`); continue; }
  seen++;
  const cl = pick(f.lin, ch), sl = pick(f.lin, set);
  const c5 = pct(cl, 5), c95 = pct(cl, 95), s5 = pct(sl, 5), s95 = pct(sl, 95);
  if (c5 < s5 - margin) bad.push(`frame ${f.frame}: character luma p5 ${f3(c5)} is under set p5 ${f3(s5)} minus ${margin}`);
  if (c95 > s95 + margin) bad.push(`frame ${f.frame}: character luma p95 ${f3(c95)} is over set p95 ${f3(s95)} plus ${margin}`);
  const ec = edgeStats(f, ch), es = edgeStats(f, set);
  const wr = es.width ? ec.width / es.width : 0, dr = es.density ? ec.density / es.density : (ec.density ? Infinity : 1);
  if (wr < rLo || wr > rHi) bad.push(`frame ${f.frame}: edge width ratio ${f3(wr)} (character ${f3(ec.width)} px, set ${f3(es.width)} px) is outside ${rLo} to ${rHi}`);
  if (dr < rLo || dr > rHi) bad.push(`frame ${f.frame}: detail density ratio ${f3(dr)} is outside ${rLo} to ${rHi} (look.pyr.char_edge_ratio)`);
  lines.push(`${f.frame}: p5 ${f3(c5)}/${f3(s5)} p95 ${f3(c95)}/${f3(s95)} edge x${f3(wr)} detail x${f3(dr)}`);
}
if (!seen) fail(S.G, `${S.val}: no frame has a character mask`);
done(S.G, 'char-match', [`${S.val} ${lines.join(' | ')}`], bad);
