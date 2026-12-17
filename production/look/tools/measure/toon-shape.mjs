#!/usr/bin/env node
// Toon shape of the character, one shot. Serves four gates:
//   G245 rim luma <= look.pyr.rim_to_lit_ratio_max x key-lit luma; cel band step >= look.pyr.band_step_min (1-D k-means of the character luma, k = toonBands);
//        1 to 2 highlight blobs (look.pyr.spec_blob_count) whose 10 to 90 % edge is <= look.pyr.spec_edge_px px.
//   G157 rim band width within look.s08.k06_rim_light.n1 to .n2 px (shared with rim.mjs).
//   G150 toonBands in toon/<v>/toon.json within look.s08.k01_quantized_light_ramp_cel_bands.n1 to .n2 and look.film.toon_bands.
//   G159 character pixels above luma 250 (8 bit, key look.s08.k07_stylized_specular.n1) cover under .n2 percent of the character area.
import fs from 'node:fs';
import { setup, pn, pr, fail, done, needShot, wrongGate, shotFrames, idMask, isCls, pick, mean, count, components, rimBand, f3, readJsonOpt } from './_img2.mjs';

const USAGE = `usage: node measure/toon-shape.mjs <film-root> G245|G157|G150|G159 shot:<S> <vNNN>   |   --film <root> --shot <S> --version <vNNN> --gate <G> [--frames n]
Exit 0 + "PASS <G> ..." or exit 1 + "FAIL <G> <reason>". A shot frame with no character pixels is skipped; a shot with none fails (G150 reads toon.json only).`;
const S = setup('G245', USAGE);
wrongGate(S.G, 'toon-shape', ['G245', 'G157', 'G150', 'G159']); needShot(S);
const { G, params } = S, bad = [], lines = [];
const toon = () => readJsonOpt(S.c.at('toon', { version: S.version })) ?? fail(G, 'no toon/<version>/toon.json');

if (G === 'G150') {
  const lo = pn(params, 'look.s08.k01_quantized_light_ramp_cel_bands.n1', G), hi = pn(params, 'look.s08.k01_quantized_light_ramp_cel_bands.n2', G), film = pr(params, 'look.film.toon_bands', G);
  const b = toon().toonBands;
  if (!Number.isInteger(b)) fail(G, 'toon.json has no integer toonBands');
  if (b < lo || b > hi) bad.push(`toonBands ${b} is outside ${lo} to ${hi}`);
  if (b < film[0] || b > film[1]) bad.push(`toonBands ${b} is outside the film value ${film[0]} to ${film[1]} (look.film.toon_bands)`);
  done(G, 'toon-shape', [`toonBands ${b} (library ${lo} to ${hi}, film ${film[0]} to ${film[1]})`], bad);
}

const kmeans1d = (vals, k) => { // returns sorted centres
  const s = Float32Array.from(vals).sort(); let cen = Array.from({ length: k }, (_, i) => s[Math.floor(((i + 0.5) * s.length) / k)]);
  for (let it = 0; it < 30; it++) {
    const sum = new Array(k).fill(0), n = new Array(k).fill(0);
    for (const v of s) { let j = 0; for (let q = 1; q < k; q++) if (Math.abs(v - cen[q]) < Math.abs(v - cen[j])) j = q; sum[j] += v; n[j]++; }
    cen = cen.map((c, j) => (n[j] ? sum[j] / n[j] : c));
  }
  return cen.sort((a, b) => a - b);
};
const bandsN = G === 'G245' ? toon().toonBands : 0;
let rimLo = 0, rimHi = 0, ratioMax = 0, stepMin = 0, blobR = [], edgeMax = 0, hiLuma = 0, hiPct = 0;
if (G === 'G157') { rimLo = pn(params, 'look.s08.k06_rim_light.n1', G); rimHi = pn(params, 'look.s08.k06_rim_light.n2', G); }
if (G === 'G245') { ratioMax = pn(params, 'look.pyr.rim_to_lit_ratio_max', G); stepMin = pn(params, 'look.pyr.band_step_min', G); blobR = pr(params, 'look.pyr.spec_blob_count', G); edgeMax = pn(params, 'look.pyr.spec_edge_px', G); }
if (G === 'G159') { hiLuma = pn(params, 'look.s08.k07_stylized_specular.n1', G); hiPct = pn(params, 'look.s08.k07_stylized_specular.n2', G); }

let seen = 0;
for (const f of shotFrames(S, Number(S.a.frames ?? 6))) {
  const ch = idMask(f, (e) => isCls('character')(e) || isCls('face')(e)), n = count(ch);
  if (n < 50) continue;
  seen++;
  if (G === 'G157') {
    const r = rimBand(f, ch);
    lines.push(`${f.frame}: rim ${f3(r.widthPx)} px`);
    if (r.widthPx < rimLo || r.widthPx > rimHi) bad.push(`frame ${f.frame}: rim band ${f3(r.widthPx)} px at ${f.w}x${f.h} is outside ${rimLo} to ${rimHi} px (look.s08.k06_rim_light)`);
  } else if (G === 'G159') {
    const hot = pick(f.l8, ch).filter((v) => v > hiLuma).length, share = (100 * hot) / n;
    lines.push(`${f.frame}: ${f3(share)} % above ${hiLuma}`);
    if (share >= hiPct) bad.push(`frame ${f.frame}: ${f3(share)} % of the character is above luma ${hiLuma}, limit ${hiPct} % (look.s08.k07_stylized_specular.n2)`);
  } else { // G245
    const r = rimBand(f, ch), ratio = r.litMean > 0 ? r.rimMean / r.litMean : NaN;
    if (Number.isFinite(ratio) && ratio > ratioMax) bad.push(`frame ${f.frame}: rim luma / key-lit luma ${f3(ratio)} is over ${ratioMax} (look.pyr.rim_to_lit_ratio_max)`);
    const cen = kmeans1d(pick(f.lin, ch), Math.max(2, bandsN)); let step = Infinity;
    for (let i = 1; i < cen.length; i++) step = Math.min(step, cen[i] - cen[i - 1]);
    if (step < stepMin) bad.push(`frame ${f.frame}: smallest cel band step ${f3(step)} luma is under ${stepMin} (look.pyr.band_step_min)`);
    const hot = new Uint8Array(ch.length); for (let i = 0; i < hot.length; i++) if (ch[i] && f.l8[i] > 250) hot[i] = 1;
    const blobs = components(hot, f.w, f.h, 4); let worst = 0;
    for (const px of blobs) { // 10 to 90 % ramp along the centroid row, left edge
      const ys = px.map((i) => (i / f.w) | 0), y = Math.round(ys.reduce((a, b) => a + b, 0) / ys.length), xs = px.filter((i) => ((i / f.w) | 0) === y).map((i) => i % f.w);
      if (!xs.length) continue;
      const x0 = Math.min(...xs), base = f.l8[y * f.w + Math.max(0, x0 - 6)], span = 255 - base;
      if (span < 10) continue;
      let a = null, b = null;
      for (let x = Math.max(0, x0 - 6); x <= x0 + 1; x++) {
        const t = (f.l8[y * f.w + x] - base) / span;
        if (a === null && t >= 0.1) a = x; if (b === null && t >= 0.9) b = x;
      }
      if (a !== null && b !== null) worst = Math.max(worst, b - a);
    }
    if (blobs.length < blobR[0] || blobs.length > blobR[1]) bad.push(`frame ${f.frame}: ${blobs.length} highlight blobs, expected ${blobR[0]} to ${blobR[1]} (look.pyr.spec_blob_count)`);
    if (worst > edgeMax) bad.push(`frame ${f.frame}: highlight 10 to 90 % edge ${worst} px is over ${edgeMax} px (look.pyr.spec_edge_px)`);
    lines.push(`${f.frame}: rim/lit ${f3(ratio)}, band step ${f3(step)}, ${blobs.length} blobs, edge ${worst} px`);
  }
}
if (!seen) fail(G, `${S.val}: no frame has a character mask`);
done(G, 'toon-shape', [`${S.val} ${lines.join(' | ')}`], bad);
