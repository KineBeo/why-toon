#!/usr/bin/env node
// G186: no face or action pixel inside the subtitle band. Band from look.film.subtitle_band ("y 570 to 625 at 480x854; ..."), scaled when the frame is another size.
// Face and action = face:* and character:* ids of the mask pass, every sampled frame of the shot. Also fails when the masks are not at the frame size.
import { setup, pv, fail, done, wrongGate, needShot, shotFrames, idMask, isCls } from './_img2.mjs';

const USAGE = `usage: node measure/safe-area.mjs <film-root> G186 shot:<S> <vNNN>   |   --film <root> --shot <S> --version <vNNN> [--frames n]
Exit 0 + "PASS G186 ..." or exit 1 + "FAIL G186 <reason>".`;
const S = setup('G186', USAGE);
wrongGate(S.G, 'safe-area', ['G186']); needShot(S);
const t = String(pv(S.params, 'look.film.subtitle_band', S.G)).match(/y\s*(\d+)\s*to\s*(\d+)\s*at\s*(\d+)x(\d+)/);
if (!t) fail(S.G, 'look.film.subtitle_band has no "y A to B at WxH" band');
const [y0, y1, bw, bh] = t.slice(1).map(Number);
const bad = [], lines = [];
for (const f of shotFrames(S, Number(S.a.frames ?? 8))) {
  const a = Math.round((y0 * f.h) / bh), b = Math.round((y1 * f.h) / bh), m = idMask(f, (e) => isCls('face')(e) || isCls('character')(e));
  let n = 0; for (let y = a; y <= Math.min(b, f.h - 1); y++) for (let x = 0; x < f.w; x++) if (m[y * f.w + x]) n++;
  lines.push(`${f.frame}: ${n} px in y ${a} to ${b}`);
  if (n) bad.push(`frame ${f.frame}: ${n} face or character pixels inside the subtitle band y ${a} to ${b} at ${f.w}x${f.h} (look.film.subtitle_band)`);
}
done(S.G, 'safe-area', [`${S.val} ${lines.join(' | ')}`], bad);
