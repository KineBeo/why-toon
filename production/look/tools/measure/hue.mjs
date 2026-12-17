#!/usr/bin/env node
// Hue and colour measures of mask regions of rendered frames. Hue angle in degrees (HSV), colour distance in CIE76 delta E, over mean colours of the masked pixels.
// G98 hero hue within n1 deg of its swatch and mean saturation >= n2 x swatch (shot). G67 hero hue shift <= n1 deg (shot). G39 hero mean colour within delta E n1 of the swatch (shot).
// G110 hero against a 20 px ring: luma difference >= 0.15 or hue difference >= 30 deg (shot). G49 house palette hue spread (shot). G51 lit hue warmer than shadow hue (shot).
// G54 palette jump across a cut in delta E (pair). G56 sun elevation and key hue across shots from rig.json (film). G126 asset hue against its reference patch (asset). G130 material hue against its albedo spec (material).
// Swatches: shots/<shot>.json swatches[<hero id after the colon>] as "#RRGGBB" or { hex }. A hero id with no swatch is a FAIL. The ring of 20 px is part of the gate text; the ink-free hue test ignores pixels under saturation 0.08.
import fs from 'node:fs';
import { measureBegin, pn, pr, loadFrames, loadPasses, classMask, idMask, count, lumaStats, hueSat, hsvOf, hexRgb, hueGap, deltaE, meanRgb, median, mean, f2, shotOf, verdict, shotList, fail, sizeCheck, manifest, pget, numOf, readJsonOpt, decodePng, dilate, pneed } from './_img.mjs';

const b = measureBegin('hue.mjs', ['G98', 'G67', 'G39', 'G110', 'G49', 'G51', 'G54', 'G56', 'G126', 'G130'], 'shot:S1 for G98 G67 G39 G110 G49 G51; pair:S1-S2 for G54; film:all for G56; asset:<id> for G126; material:<id> for G130.');
const circMean = (hs) => { let x = 0, y = 0; for (const h of hs) { x += Math.cos((h * Math.PI) / 180); y += Math.sin((h * Math.PI) / 180); } return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360; };
const SAT_FLOOR = 0.08, RING_PX = 20;
const fails = [];
let msg = '';
const swatchOf = (man, id) => { const s = man.swatches?.[String(id).split(':').pop()]; return s ? (typeof s === 'string' ? { hex: s } : s) : null; };
const heroEntries = (ps) => ps.ids.filter((e) => e.class === 'hero' || String(e.id).startsWith('hero:'));
// mean over frames of the pixels of one id, per hero; returns [{id, rgb, hue, sat, swatch}]
function heroMeasure(shot) {
  const man = manifest(b, shot), out = new Map();
  for (const f of loadFrames(b, shot)) {
    const ps = loadPasses(b, shot, f);
    for (const e of heroEntries(ps)) {
      const sw = swatchOf(man, e.id); if (!sw) fail(b.gate, `${shot} hero ${e.id} has no swatch in shots/${shot}.json`);
      const m = idMask(ps, (x) => x.id === e.id); sizeCheck(b, f.img, m, 'hero mask');
      const mr = meanRgb(f.img, m); if (!mr.n) continue;
      const hs = hueSat(f.img, m, SAT_FLOOR);
      const o = out.get(e.id) ?? { id: e.id, sw, rgbs: [], hues: [], sats: [] };
      o.rgbs.push(mr.rgb); o.hues.push(hs.hue); o.sats.push(hs.sat); out.set(e.id, o);
    }
  }
  if (!out.size) fail(b.gate, `${shot} has no hero pixel in any frame`);
  return [...out.values()].map((o) => {
    const h = o.hues.filter(Number.isFinite), rgb = [0, 1, 2].map((k) => mean(o.rgbs.map((r) => r[k])));
    const sh = hsvOf(...hexRgb(o.sw.hex));
    return { id: o.id, rgb, hue: h.length ? circMean(h) : NaN, sat: mean(o.sats), swHue: sh.h, swSat: sh.s, sw: o.sw };
  });
}
const cluster = (hues) => { // two-means on the circle; returns [c1, c2, spreadOfBest]
  const arc = (hs) => { const s = [...hs].sort((x, y) => x - y); let big = 0; for (let i = 0; i < s.length; i++) big = Math.max(big, ((s[(i + 1) % s.length] - s[i]) + 360) % 360 || (s.length === 1 ? 360 : 0)); return 360 - big; };
  return arc(hues);
};

if (b.gate === 'G98') {
  const shot = shotOf(b.val, b.gate), tol = pn(b, 'look.s05.k03_hue_intent.n1'), sr = pn(b, 'look.s05.k03_hue_intent.n2');
  for (const h of heroMeasure(shot)) {
    const d = hueGap(h.hue, h.swHue);
    if (!(d <= tol)) fails.push(`${shot} ${h.id} hue ${f2(h.hue)} deg is ${f2(d)} deg from swatch ${f2(h.swHue)} deg, limit ${tol} deg (look.s05.k03_hue_intent.n1)`);
    if (!(h.sat >= sr * h.swSat)) fails.push(`${shot} ${h.id} mean saturation ${f2(h.sat)} under ${sr} x swatch ${f2(h.swSat)} (look.s05.k03_hue_intent.n2)`);
  }
  msg = `${shot} hero hue within ${tol} deg and saturation >= ${sr} x swatch`;
} else if (b.gate === 'G67') {
  const shot = shotOf(b.val, b.gate), tol = pn(b, 'look.s03.k05_hue_stable_neutral_tone_mapper.n1');
  for (const h of heroMeasure(shot)) { const d = hueGap(h.hue, h.swHue); if (!(d <= tol)) fails.push(`${shot} ${h.id} hue shift ${f2(d)} deg above ${tol} deg (look.s03.k05_hue_stable_neutral_tone_mapper.n1)`); }
  msg = `${shot} hero hue shift <= ${tol} deg under the key light`;
} else if (b.gate === 'G39') {
  const shot = shotOf(b.val, b.gate), tol = pn(b, 'look.s01.k10_hero_color.n1');
  for (const h of heroMeasure(shot)) {
    const de = deltaE(h.rgb, hexRgb(h.sw.hex));
    if (!(de <= tol)) fails.push(`${shot} ${h.id} delta E ${f2(de)} to swatch ${h.sw.hex} above ${tol} (look.s01.k10_hero_color.n1)`);
    if (h.sw.luma_min !== undefined && !(lumaStats({ w: 1, h: 1, data: [...h.rgb, 255] }).mean / 255 >= h.sw.luma_min)) fails.push(`${shot} ${h.id} luma under the swatch floor ${h.sw.luma_min}`);
  }
  msg = `${shot} hero mean colour within delta E ${tol} of its swatch`;
} else if (b.gate === 'G110') {
  const shot = shotOf(b.val, b.gate), txt = String(pneed(b.params, 'look.film.hero_contrast', b.gate));
  const mm = txt.match(/luma difference\s*([\d.]+).*hue difference\s*([\d.]+)/);
  if (!mm) fail(b.gate, 'params look.film.hero_contrast has no luma and hue difference');
  const [lm, hm] = [Number(mm[1]), Number(mm[2])];
  const fr = loadFrames(b, shot); let seen = 0;
  for (const f of fr) {
    const ps = loadPasses(b, shot, f), hero = idMask(ps, (e) => e.class === 'hero' || String(e.id).startsWith('hero:'));
    sizeCheck(b, f.img, hero, 'hero mask'); if (!count(hero)) continue; seen++;
    const dil = dilate(hero, f.img.w, f.img.h, RING_PX), ring = new Uint8Array(hero.length);
    for (let i = 0; i < ring.length; i++) ring[i] = dil[i] && !hero[i] ? 1 : 0;
    const dl = Math.abs(lumaStats(f.img, hero).mean - lumaStats(f.img, ring).mean) / 255;
    const dh = hueGap(hueSat(f.img, hero, SAT_FLOOR).hue, hueSat(f.img, ring, SAT_FLOOR).hue);
    if (!(dl >= lm || dh >= hm)) fails.push(`${shot} frame ${f.digits} hero to ring luma difference ${f2(dl)} (0 to 1) under ${lm} and hue difference ${f2(dh)} deg under ${hm} (look.film.hero_contrast)`);
  }
  if (!seen) fails.push(`${shot} has no hero pixel in any frame`);
  msg = `${shot} hero against a ${RING_PX} px ring: luma >= ${lm} or hue >= ${hm} deg over ${seen} frames`;
} else if (b.gate === 'G49') {
  const shot = shotOf(b.val, b.gate), sp = pn(b, 'look.s02.k04_colour_harmony.n1'), comp = pn(b, 'look.s02.k04_colour_harmony.n2');
  const hues = [];
  for (const f of loadFrames(b, shot)) {
    const m = classMask(loadPasses(b, shot, f), 'house'); sizeCheck(b, f.img, m, 'house mask');
    const h = hueSat(f.img, m, SAT_FLOOR); if (Number.isFinite(h.hue)) hues.push(h.hue);
  }
  if (!hues.length) { if (manifest(b, shot).declared?.house_row === false) { console.log(`PASS G49 ${shot} declares no house row; judged by F HOUSE ROW`); process.exit(0); } fail(b.gate, `${shot} has house:* declared and no house hue measured`); }
  const spread = cluster(hues);
  let ok = spread <= sp, how = `spread ${f2(spread)} deg <= ${sp} deg (look.s02.k04_colour_harmony.n1)`;
  if (!ok) { // two clusters 150 to 210 deg apart: split at the largest gap, compare the cluster centres
    const s = [...hues].sort((x, y) => x - y), a = [], c = [], n = s.length;
    const gaps = s.map((_, i) => ({ i, g: ((s[(i + 1) % n] - s[i]) + 360) % 360 })).sort((x, y) => y.g - x.g).slice(0, 2).map((x) => x.i).sort((x, y) => x - y);
    s.forEach((h, i) => (gaps.length === 2 && i > gaps[0] && i <= gaps[1] ? a : c).push(h));
    const gap = a.length && c.length ? hueGap(mean(a), mean(c)) : 0;
    ok = gap >= comp - sp && gap <= comp; how = `no analogous spread (${f2(spread)} deg > ${sp}); cluster gap ${f2(gap)} deg outside ${comp - sp} to ${comp} (look.s02.k04_colour_harmony.n1 n2)`;
  }
  if (!ok) fails.push(`${shot} ${how}`); else msg = `${shot} house palette ${how}`;
} else if (b.gate === 'G51') {
  const shot = shotOf(b.val, b.gate), [lo, hi] = [pn(b, 'look.s02.k06_warm_cool.n1'), pn(b, 'look.s02.k06_warm_cool.n2')], WARM = 30;
  const fr = loadFrames(b, shot);
  for (const f of fr) {
    const ps = loadPasses(b, shot, f, ['light']), lit = new Uint8Array(ps.lit.length), sh = new Uint8Array(ps.lit.length);
    sizeCheck(b, f.img, ps.lit, 'light pass');
    for (let i = 0; i < lit.length; i++) { if (ps.any[i]) { if (ps.lit[i]) lit[i] = 1; else sh[i] = 1; } }
    if (!count(lit) || !count(sh)) { fails.push(`${shot} frame ${f.digits} has no lit or no shadow pixel`); continue; }
    const hl = hueSat(f.img, lit, SAT_FLOOR).hue, hs = hueSat(f.img, sh, SAT_FLOOR).hue;
    const d = hueGap(hs, WARM) - hueGap(hl, WARM); // positive when the lit side is nearer to orange (30 deg)
    if (!(d >= lo && d <= hi)) fails.push(`${shot} frame ${f.digits} lit hue ${f2(hl)} deg is warmer than shadow hue ${f2(hs)} deg by ${f2(d)} deg, needed ${lo} to ${hi} deg (look.s02.k06_warm_cool.n1 n2)`);
  }
  msg = `${shot} lit warmer than shadow by ${lo} to ${hi} deg over ${fr.length} frames`;
} else if (b.gate === 'G54') {
  const [sa, sb] = b.val.split('-').map((s) => shotOf(s, b.gate));
  const key = pget(b.params, 'look.s02.k09_palette_jump') !== undefined ? 'look.s02.k09_palette_jump' : 'look.s02.k09_palette_jump.n1', lim = numOf(pneed(b.params, key, b.gate), b.gate, key);
  if (manifest(b, sb).palette_jump === true) { console.log(`PASS G54 ${sb} marks a palette jump in its manifest`); process.exit(0); }
  const a = loadFrames(b, sa), c = loadFrames(b, sb);
  const de = deltaE(meanRgb(a[a.length - 1].img).rgb, meanRgb(c[0].img).rgb);
  if (de > lim) fails.push(`${sa} to ${sb} mean colour distance delta E ${f2(de)} above ${lim} (${key})`);
  msg = `${sa} to ${sb} delta E ${f2(de)} <= ${lim}`;
} else if (b.gate === 'G56') {
  const te = pn(b, 'look.s02.k11_one_time_of_day_for_all_shots.n1'), th = pn(b, 'look.s02.k11_one_time_of_day_for_all_shots.n2');
  const rig = readJsonOpt(b.c.at('lighting_rig', { version: b.version })) ?? fail(b.gate, `missing rig.json for ${b.version}`);
  const rows = Object.entries(rig.shots ?? {}).map(([s, r]) => {
    if (!Number.isFinite(r.sun_elevation_deg)) fail(b.gate, `${s} sun_elevation_deg is missing or not a finite number`);
    const col = (r.lights ?? []).find((l) => l.kind === 'sun')?.color;
    if (!/^#[0-9a-fA-F]{6}$/.test(col ?? '')) fail(b.gate, `${s} has no sun light colour`);
    return { s, el: r.sun_elevation_deg, hue: hsvOf(...hexRgb(col)).h };
  });
  if (!rows.length) fail(b.gate, 'rig.json has no shot');
  const me = median(rows.map((r) => r.el)), mh = circMean(rows.map((r) => r.hue));
  for (const r of rows) {
    if (Math.abs(r.el - me) > te) fails.push(`${r.s} sun elevation ${r.el} deg is ${f2(Math.abs(r.el - me))} deg from the film median ${me}, limit ${te} deg (look.s02.k11_one_time_of_day_for_all_shots.n1)`);
    if (hueGap(r.hue, mh) > th) fails.push(`${r.s} key hue ${f2(r.hue)} deg is ${f2(hueGap(r.hue, mh))} deg from the film median ${f2(mh)}, limit ${th} deg (look.s02.k11_one_time_of_day_for_all_shots.n2)`);
  }
  msg = `${rows.length} shots: sun elevation within ${te} deg of ${me}, key hue within ${th} deg`;
} else if (b.gate === 'G126' || b.gate === 'G130') {
  const id = b.val, tol = b.gate === 'G126' ? pn(b, 'look.s06.k10_reference_photo_a_b_compare.n1') : pn(b, 'look.s06.k13_hue_drift.n1');
  let want;
  if (b.gate === 'G126') {
    let rp; try { rp = b.c.at('style_reference_patch', { version: b.version, asset: id }); } catch { fail(b.gate, 'tree.json has no film template style_reference_patch ({asset})'); }
    if (!fs.existsSync(rp)) fail(b.gate, `reference patch ${rp} does not exist`);
    const im = decodePng(rp, b.gate); want = hueSat(im, null, SAT_FLOOR).hue;
  } else {
    const mj = readJsonOpt(b.c.at('material_file', { material: id, version: b.version })) ?? fail(b.gate, `no material file for ${id}`);
    if (!mj.albedo?.hex) fail(b.gate, `material ${id} names no albedo.hex spec`);
    want = hsvOf(...hexRgb(mj.albedo.hex)).h;
  }
  const hues = [];
  for (const shot of shotList(b.c)) for (const f of loadFrames(b, shot)) {
    const m = idMask(loadPasses(b, shot, f), (e) => String(e.id).includes(id)); sizeCheck(b, f.img, m, 'id mask');
    const h = hueSat(f.img, m, SAT_FLOOR).hue; if (Number.isFinite(h)) hues.push(h);
  }
  if (!hues.length) fail(b.gate, `no pixel of ${id} in any rendered frame`);
  const d = hueGap(circMean(hues), want);
  if (d > tol) fails.push(`${id} hue ${f2(circMean(hues))} deg is ${f2(d)} deg from ${f2(want)} deg, limit ${tol} deg (${b.gate === 'G126' ? 'look.s06.k10_reference_photo_a_b_compare.n1' : 'look.s06.k13_hue_drift.n1'})`);
  msg = `${id} hue ${f2(circMean(hues))} deg within ${tol} deg of ${f2(want)} deg`;
}
verdict(b, fails, msg);
