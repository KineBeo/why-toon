#!/usr/bin/env node
// G157: rim band width of the character in px at 480x854, within look.s08.k06_rim_light.n1 to .n2. The band is defined by rimBand() in _img2.mjs
// (inner band within 8 px of the silhouette, luma above the character mean plus half a std; width = band pixels / silhouette length).
import { setup, pn, fail, done, needShot, wrongGate, shotFrames, idMask, isCls, count, rimBand, f3 } from './_img2.mjs';

const USAGE = `usage: node measure/rim.mjs <film-root> G157 shot:<S> <vNNN>   |   --film <root> --shot <S> --version <vNNN> [--frames n]
Exit 0 + "PASS G157 ..." or exit 1 + "FAIL G157 <reason>". A shot with no character pixels fails.`;
const S = setup('G157', USAGE);
wrongGate(S.G, 'rim', ['G157']); needShot(S);
const lo = pn(S.params, 'look.s08.k06_rim_light.n1', S.G), hi = pn(S.params, 'look.s08.k06_rim_light.n2', S.G);
const bad = [], lines = []; let seen = 0;
for (const f of shotFrames(S, Number(S.a.frames ?? 6))) {
  const ch = idMask(f, (e) => isCls('character')(e) || isCls('face')(e));
  if (count(ch) < 50) continue;
  seen++;
  const r = rimBand(f, ch); lines.push(`${f.frame}: ${f3(r.widthPx)} px`);
  if (r.widthPx < lo || r.widthPx > hi) bad.push(`frame ${f.frame}: rim band ${f3(r.widthPx)} px is outside ${lo} to ${hi} px (look.s08.k06_rim_light)`);
}
if (!seen) fail(S.G, `${S.val}: no frame has a character mask`);
done(S.G, 'rim', [`${S.val} rim ${lines.join(', ')}`], bad);
