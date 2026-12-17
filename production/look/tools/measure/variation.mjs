#!/usr/bin/env node
// G112: total saturation drop caused by per-instance variation on one asset, at most look.s05.k13_variation_limit.n1 percent.
// Reads two lookdev renders of the asset: lookdev/<v>/<asset>/variation-off.png and variation-on.png (same camera, same size; the lookdev tester renders them).
// Saturation = mean HSV saturation over pixels that are not the corner background colour in the off render. Drop % = (off - on) / off x 100; a gain is a drop of 0.
import fs from 'node:fs';
import { setup, pn, fail, done, wrongGate, readImage, hueOf, f3 } from './_img2.mjs';

const USAGE = `usage: node measure/variation.mjs <film-root> G112 asset:<id> <vNNN>   |   --film <root> --asset <id> --version <vNNN>
Exit 0 + "PASS G112 ..." or exit 1 + "FAIL G112 <reason>". A missing render is a FAIL (the tool does not render).`;
const S = setup('G112', USAGE);
wrongGate(S.G, 'variation', ['G112']);
if (S.kind !== 'asset') fail(S.G, `scope must be asset:<id>, got ${S.kind}`);
const max = pn(S.params, 'look.s05.k13_variation_limit.n1', S.G);
const get = (n) => { const p = S.c.at('lookdev_asset', { version: S.version, asset: S.val, rest: n }); if (!fs.existsSync(p)) fail(S.G, `no render ${n} for ${S.val} at ${p}`); return readImage(p, S.c, S.G); };
const off = get('variation-off.png'), on = get('variation-on.png');
if (off.w !== on.w || off.h !== on.h) fail(S.G, 'variation-off and variation-on differ in size');
const bg = [off.rgba[0], off.rgba[1], off.rgba[2]];
let sOff = 0, sOn = 0, n = 0;
for (let i = 0; i < off.w * off.h; i++) {
  const r = off.rgba[i * 4], g = off.rgba[i * 4 + 1], b = off.rgba[i * 4 + 2];
  if (Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]) < 12) continue;
  sOff += hueOf(r, g, b).s; sOn += hueOf(on.rgba[i * 4], on.rgba[i * 4 + 1], on.rgba[i * 4 + 2]).s; n++;
}
if (!n) fail(S.G, `${S.val}: the render shows only background`);
const drop = Math.max(0, ((sOff - sOn) / sOff) * 100);
done(S.G, 'variation', [`${S.val} saturation drop ${f3(drop)} % (ceiling ${max} %)`], drop > max ? [`${S.val} variation drops saturation by ${f3(drop)} %, over ${max} % (look.s05.k13_variation_limit.n1)`] : []);
