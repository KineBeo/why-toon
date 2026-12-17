#!/usr/bin/env node
// G71 (SOP 03 K9 colour checker reference frame): the 24 ColorChecker patches through the film's chain, measured where SOP 03 K9 puts the yardstick.
// Decision (SOP 03 K9 "a fixed yardstick that proves the pipeline did not drift"; SOP 03 K5 owns the tone mapper's look): delta E is measured SCENE-REFERRED,
// on the frame rendered through the real pipeline up to, not including, the view transform (tone map off, sRGB OETF only: pipeline_checker_scene).
// The Neutral view transform compresses darks by design (Khronos PBR Neutral), so a display-referred delta E against the raw chart measures the tone curve, not drift;
// VFX lookdev reads charts in the scene-linear working space for the same reason (OCIO/ACES: the chart is validated in the working space, the view transform is checked on its own).
// The display frame (pipeline_checker) still carries the black-patch floor (n2): the darkest patch must not crush to 0 after the view transform.
// Patch layout (both frames, 480x854): patch i at x = 12 + (i % 6) * 77, y = 34 + floor(i / 6) * 92; the chain output is the lower half [y + 40, y + 80), sampled in its inner 50 x 30 px.
// Bound: max delta E76 <= min(look.s03.k09_colour_checker_reference_frame.n1, look.q.chart_delta_e); black patch (24) display luma > n2.
import fs from 'node:fs';
import { measureBegin, pn, decodePng, deltaE, f2, verdict, fail } from './_img.mjs';

const b = measureBegin('checker.mjs', ['G71'], 'Scope shot:<S> (one reference frame per pipeline; every shot reads it). Reads pipeline/<v>/reference-checker-scene.png and reference-checker.png.');
const CC = [[115, 82, 68], [194, 150, 130], [98, 122, 157], [87, 108, 67], [133, 128, 177], [103, 189, 170], [214, 126, 44], [80, 91, 166], [193, 90, 99], [94, 60, 108], [157, 188, 64], [224, 163, 46],
  [56, 61, 150], [70, 148, 73], [175, 54, 60], [231, 199, 31], [187, 86, 149], [8, 133, 161], [243, 243, 242], [200, 200, 200], [160, 160, 160], [122, 122, 121], [85, 85, 85], [52, 52, 52]];
const frame = (key) => { const p = b.c.at(key, { version: b.version }); if (!fs.existsSync(p)) fail(b.gate, `missing ${key} ${p}`); const im = decodePng(p, b.gate); if (im.w !== 480 || im.h !== 854) fail(b.gate, `${p} is ${im.w}x${im.h}, not 480x854`); return im; };
const patch = (im, i) => {
  const x0 = 12 + (i % 6) * 77 + 10, y0 = 34 + Math.floor(i / 6) * 92 + 45, s = [0, 0, 0]; let n = 0;
  for (let y = y0; y < y0 + 30; y++) for (let x = x0; x < x0 + 50; x++) { const k = (y * im.w + x) * 4; s[0] += im.data[k]; s[1] += im.data[k + 1]; s[2] += im.data[k + 2]; n++; }
  return s.map((v) => v / n);
};
const ceil = Math.min(pn(b, 'look.s03.k09_colour_checker_reference_frame.n1'), pn(b, 'look.q.chart_delta_e'));
const floor = pn(b, 'look.s03.k09_colour_checker_reference_frame.n2');
const scene = frame('pipeline_checker_scene'), disp = frame('pipeline_checker');
const dS = CC.map((t, i) => deltaE(patch(scene, i), t));
const dD = CC.map((t, i) => deltaE(patch(disp, i), t));
const worst = dS.indexOf(Math.max(...dS));
const black = patch(disp, 23); const blackL = 0.2126 * black[0] + 0.7152 * black[1] + 0.0722 * black[2];
const fails = [];
if (dS[worst] > ceil) fails.push(`scene-referred max delta E76 ${f2(dS[worst])} at patch ${worst + 1} above ${ceil} (min of look.s03.k09_colour_checker_reference_frame.n1 and look.q.chart_delta_e)`);
if (!(blackL > floor)) fails.push(`black patch display luma ${f2(blackL)} not above ${floor} (look.s03.k09_colour_checker_reference_frame.n2)`);
verdict(b, fails, `scene-referred max delta E76 ${f2(dS[worst])} (patch ${worst + 1}), mean ${f2(dS.reduce((x, y) => x + y, 0) / 24)}, bound ${ceil}; black patch display luma ${f2(blackL)} > ${floor}; display-referred max delta E76 ${f2(Math.max(...dD))} (the Neutral view transform, judged by G67 and G69, not here)`);
