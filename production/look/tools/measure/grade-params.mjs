#!/usr/bin/env node
// G181: grade params of one shot: at most look.s09.k08_primary_then_secondary_grade.n1 primary and .n2 secondary adjustments, primaries first.
// Reads grade/<version>/<shot>.json entries. An entry whose mask / maskId is all, full, frame, global or screen is primary; any other mask id is secondary.
import fs from 'node:fs';
import { setup, pn, fail, done, needShot, wrongGate } from './_img2.mjs';

const USAGE = `usage: node measure/grade-params.mjs <film-root> G181 shot:<S> <vNNN>   |   --film <root> --shot <S> --version <vNNN>
Counts primary and secondary grade entries of grade/<version>/<shot>.json against look.s09.k08_primary_then_secondary_grade.n1 (primary max) and .n2 (secondary max).
Exit 0 + "PASS G181 ..." or exit 1 + "FAIL G181 <reason>". Refuses a secondary entry listed before a primary one.`;
const S = setup('G181', USAGE);
wrongGate(S.G, 'grade-params', ['G181']); needShot(S);
const nP = pn(S.params, 'look.s09.k08_primary_then_secondary_grade.n1', S.G), nS = pn(S.params, 'look.s09.k08_primary_then_secondary_grade.n2', S.G);
const file = S.c.at('grade', { version: S.version, shot: S.val });
if (!fs.existsSync(file)) fail(S.G, `no grade file ${file}`);
let g; try { g = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { fail(S.G, `grade file is not JSON: ${e.message}`); }
const entries = Array.isArray(g.entries) ? g.entries : fail(S.G, 'grade file has no entries array');
const PRIMARY = /^(all|full|frame|global|screen|whole)$/i;
let prim = 0, sec = 0, secSeen = false; const bad = [];
for (const e of entries) {
  const m = String(e.mask ?? e.maskId ?? '');
  if (!m) { bad.push('an entry has no mask id'); continue; }
  if (PRIMARY.test(m)) { prim++; if (secSeen) bad.push(`primary entry ${m} comes after a secondary one`); } else { sec++; secSeen = true; }
}
if (prim > nP) bad.push(`${prim} primary adjustments, over ${nP} (look.s09.k08_primary_then_secondary_grade.n1)`);
if (sec > nS) bad.push(`${sec} secondary adjustments, over ${nS} (look.s09.k08_primary_then_secondary_grade.n2)`);
done(S.G, 'grade-params', [`${S.val} ${prim} primary (max ${nP}), ${sec} secondary (max ${nS})`], bad);
