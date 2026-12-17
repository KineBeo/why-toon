#!/usr/bin/env node
// G212 (G98 G103 G113): the only writer of house colours. Every colour comes from look.film.palette; there is no colour argument.
// Faults made impossible: SAME-BROWN (two neighbouring houses in one hue family), FLAT-CITY colour half (fewer than 4 hues in a row, grey houses).
import path from 'node:path';
import { parseArgs, context, loadParams, param, paramNum, fail, HEX, hsv, fromHsv, hueGap, sha256, writeFileMk, unsignedRecord, toolCall, readJson, readJsonOpt, readMaskIds, paramOpt } from './_lib.mjs';

const G = 'G212';
const USAGE = `usage: node palette-assign.mjs [--film <film-root>] --shot S5 --version v001 [--houses house:1,house:2,...]
With --check: re-reads assignment/<version>/houses-<shot>.json against the row rules (exit 0 when the shot shows no house id).
Writes assignment/<version>/houses-<shot>.json: one palette colour per house, in row order (consecutive houses are neighbours).
Houses come from --houses or from masks/<version>/<shot>/<frame>.ids.json (class house, written by render/mask-pass.mjs).
There is no argument that takes a colour. Exit 0 on pass; exit 1 with "FAIL G212 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'shot', 'version', 'houses'], bool: ['check'] }, G, USAGE);
if (!a.shot || !a.version) fail(G, 'needs --shot and --version');
const c = context(a, G);
const params = loadParams(c);

const width = paramNum(params, 'look.pyr.hue_family_width', G);
const famMin = paramNum(params, 'look.pyr.palette_families_min', G);
const hueMin = paramNum(params, 'look.film.house_hues_min', G);
const gapMin = paramNum(params, 'look.film.house_hue_gap', G);
const maxShare = 0.5;
// the floor and the hex list come from different places: the floor from look.film.palette_min (labelled fallback 6 = the AC floor of look.film.palette),
// the list from the palette file (tree key palette_file) or, when params.json holds an array of hex strings, from look.film.palette itself
const colourMin = paramOpt(params, 'look.film.palette_min') ? paramNum(params, 'look.film.palette_min', G) : 6;
const jitterV = [0.03, paramNum(params, 'look.s05.k06_per_instance_variation.n1', G) / 100];
const jitterHmax = paramNum(params, 'look.s05.k06_per_instance_variation.n2', G);

if (a.check) {
  const idf = readMaskIds(path.dirname(c.at('mask_frame_ids', { shot: a.shot, version: a.version, frame: '00000' })));
  const ids = idf ? idf.filter((i) => (i.class ?? i.kind) === 'house') : [];
  if (!ids.length) { console.log(`PASS ${G} ${a.shot} shows no house row`); process.exit(0); }
  const f = readJsonOpt(c.at('house_colours', { shot: a.shot, version: a.version }));
  if (!f) fail(G, `shot ${a.shot} shows ${ids.length} houses and has no assignment file`);
  const hs = f.houses ?? [];
  for (const h of hs) { if (!('sig' in h)) fail(G, `house ${h.house} colour has no signature field`); if (hsv(h.hex).s < 0.15) fail(G, `house ${h.house} is grey`); }
  for (let i = 1; i < hs.length; i++) if (Math.floor(hsv(hs[i].base).h / width) === Math.floor(hsv(hs[i - 1].base).h / width)) fail(G, `houses ${hs[i - 1].house} and ${hs[i].house} share a hue family`);
  const kinds = new Set(hs.map((h) => h.base)).size;
  if (hs.length >= hueMin && kinds < hueMin) fail(G, `row has ${kinds} hues, key needs ${hueMin}`);
  for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) if (hs[i].base !== hs[j].base && hueGap(hsv(hs[i].hex).h, hsv(hs[j].hex).h) < gapMin) fail(G, `houses ${hs[i].house} and ${hs[j].house} differ by under ${gapMin} deg`);
  console.log(`PASS ${G} ${a.shot} ${hs.length} houses, ${kinds} hues re-read`);
  process.exit(0);
}
const palFile = readJsonOpt(c.at('palette_file', { version: a.version }));
const palRaw = palFile ? (Array.isArray(palFile) ? palFile : palFile.colours ?? palFile.palette ?? []) : paramOpt(params, 'look.film.palette')?.value;
if (!Array.isArray(palRaw)) fail(G, `no palette: write ${c.at('palette_file', { version: a.version })} ({ "colours": ["#RRGGBB", ...] })`);
const hexes = [...new Set(palRaw.map(String))].filter((h) => /^#[0-9a-fA-F]{6}$/.test(h)).map((h) => h.toUpperCase());
if (hexes.length < colourMin) fail(G, `palette holds ${hexes.length} colours, key needs at least ${colourMin}`);
const colours = hexes.map((hex) => ({ hex, ...hsv(hex) }));
const grey = colours.filter((x) => x.s < 0.15 || x.v < 0.12);
const pool = colours.filter((x) => !grey.includes(x));
const family = (h) => Math.floor(h / width);
const byFam = new Map();
for (const x of pool) { if (!byFam.has(family(x.h))) byFam.set(family(x.h), []); byFam.get(family(x.h)).push(x); }
if (byFam.size < famMin) fail(G, `palette has ${byFam.size} hue families of ${width} deg, needs ${famMin}`);

let houses;
if (a.houses) houses = a.houses.split(',').map((s) => s.trim()).filter(Boolean);
else {
  const ids = readMaskIds(path.dirname(c.at('mask_frame_ids', { shot: a.shot, version: a.version, frame: '00000' })));
  if (!ids) fail(G, `no <frame>.ids.json in masks/${a.version}/${a.shot}; pass --houses or run the mask pass`);
  houses = ids.filter((i) => (i.class ?? i.kind) === 'house').sort((p, q) => (p.order ?? 0) - (q.order ?? 0)).map((i) => i.id);
}
if (new Set(houses).size !== houses.length) fail(G, 'duplicate house ids');
if (!houses.length) fail(G, `shot ${a.shot} shows no house ids; nothing to assign`);

// pick one representative per family so that picked hues are at least gapMin apart, families in a stride order so neighbours differ
const reps = [...byFam.entries()].sort((p, q) => p[0] - q[0]).map(([, xs]) => xs[0]);
const chosen = [];
for (const r of reps) if (chosen.every((x) => hueGap(x.h, r.h) >= gapMin)) chosen.push(r);
if (chosen.length < Math.min(hueMin, houses.length)) fail(G, `palette gives ${chosen.length} hues at least ${gapMin} deg apart, row needs ${hueMin}`);
const stride = chosen.length > 2 ? Math.max(1, Math.floor(chosen.length / 2) - (chosen.length % 2 === 0 ? 1 : 0)) : 1;
const seq = []; // visit order with a stride coprime to the count, so adjacent picks sit in different families
for (let k = 0, i = 0; k < chosen.length; k++, i = (i + stride) % chosen.length) {
  let j = i; while (seq.includes(chosen[j])) j = (j + 1) % chosen.length; seq.push(chosen[j]);
}

const seedUnit = (id, n) => parseInt(sha256(`${id}:${n}`).slice(0, 8), 16) / 0xffffffff;
const out = houses.map((id, i) => {
  const base = seq[i % seq.length];
  const dh = (seedUnit(id, 'h') * 2 - 1) * jitterHmax * 0.4;
  const dv = jitterV[0] + seedUnit(id, 'v') * (jitterV[1] - jitterV[0]) * 0.8;
  const sign = seedUnit(id, 's') < 0.5 ? -1 : 1;
  const hex = fromHsv((base.h + dh + 360) % 360, base.s, Math.min(1, Math.max(0.05, base.v * (1 + sign * dv))));
  return { house: id, row_index: i, base: base.hex, hex, family: family(base.h), hue: Math.round(hsv(hex).h * 10) / 10, sig: null };
});

// self-check the three row rules before writing; the file is never written on a failure
for (let i = 1; i < out.length; i++) if (out[i].family === out[i - 1].family) fail(G, `houses ${out[i - 1].house} and ${out[i].house} share hue family ${out[i].family}`);
const distinct = [];
for (const o of out) if (distinct.every((h) => hueGap(h, o.hue) >= gapMin)) distinct.push(o.hue);
const kinds = new Set(out.map((o) => o.base)).size;
if (out.length >= hueMin && kinds < hueMin) fail(G, `row has ${kinds} hues, key needs ${hueMin}`);
for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
  if (out[i].base !== out[j].base && hueGap(out[i].hue, out[j].hue) < gapMin) fail(G, `houses ${out[i].house} and ${out[j].house} differ by under ${gapMin} deg`);
}
if (out.length > 1) {
  const clusters = new Map();
  for (const o of out) { const k = Math.round(o.hue / 20); clusters.set(k, (clusters.get(k) ?? 0) + 1); }
  if (Math.max(...clusters.values()) / out.length > maxShare) fail(G, `more than ${maxShare * 100} % of houses sit in one 20 deg hue cluster`);
}

const inputHash = sha256(JSON.stringify({ hexes, houses, width, version: a.version }));
const body = { tool: 'palette-assign', shot: a.shot, version: a.version, palette: hexes, houses: out };
const bytes = JSON.stringify(body, null, 1) + '\n';
body.record = unsignedRecord('palette-assign', a.version, inputHash, bytes);
const dest = c.at('house_colours', { shot: a.shot, version: a.version });
writeFileMk(dest, JSON.stringify(body, null, 1) + '\n');
toolCall('palette-assign', process.argv.slice(2));
console.log(`PASS ${G} ${out.length} houses, ${kinds} hues, wrote ${dest}`);
