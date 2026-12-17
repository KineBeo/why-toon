#!/usr/bin/env node
// G213 (G98 G110): builds a hero material from the swatch hex of the shot manifest. There is no base-colour argument.
// Fault made impossible: DARK-HERO (albedo far from the swatch in hue or luma).
import path from 'node:path';
import { parseArgs, context, loadParams, paramNum, fail, hsv, fromHsv, hueGap, luma, sha256, writeFileMk, unsignedRecord, toolCall, readJson, readJsonOpt, readMaskIds } from './_lib.mjs';

const G = 'G213';
const USAGE = `usage: node hero-material.mjs [--film <film-root>] (--shot S4 [--asset taxi --swatch taxi] | --asset taxi) --version v001 [--value-ratio 1.0] [--hue-shift 0] [--roughness 0.55]
Reads shots/<shot>.json: swatches {name: hex}, hero [asset ids]. Reads masks/<version>/<shot>/<frame>.ids.json when present: its hero ids must equal the manifest hero list.
Writes resource-pack/<version>/materials/hero-<asset>.json. Refuses a hero set mismatch, a hue shift over look.q.hero_hue_shot, a luma ratio outside the band.
There is no argument that takes a colour. Exit 0 on pass; exit 1 with "FAIL G213 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'shot', 'asset', 'swatch', 'version', 'value-ratio', 'hue-shift', 'roughness'] }, G, USAGE);
if (!a.version) fail(G, 'needs --version');
if (!a.asset && !a.shot) fail(G, 'needs --asset or --shot');
const c = context(a, G);
const fs = await import('node:fs');
const { spawnSync } = await import('node:child_process');
const here = new URL(import.meta.url).pathname;
if (!a.asset) { // shot scope: build every hero of the shot, each from its own swatch
  const m = readJson(c.at('shot_manifest', { shot: a.shot }), G, 'shot manifest');
  if (!(m.hero ?? []).length) fail(G, `shot ${a.shot} lists no hero asset`);
  for (const h of m.hero) {
    const r = spawnSync('node', [here, '--film', c.filmRoot, '--shot', a.shot, '--asset', h, '--version', a.version], { stdio: 'inherit' });
    if (r.status !== 0) process.exit(1);
  }
  process.exit(0);
}
if (!a.shot) { // asset scope: the shot whose manifest lists the asset as hero
  const dir = path.dirname(c.at('shot_manifest', { shot: 'S1' }));
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []) {
    const m = readJsonOpt(path.join(dir, f));
    if (m && (m.hero ?? []).includes(a.asset)) { a.shot = f.replace(/\.json$/, ''); break; }
  }
  if (!a.shot) fail(G, `no shot manifest lists ${a.asset} as hero`);
}
const params = loadParams(c);
const hueMax = paramNum(params, 'look.q.hero_hue_shot', G);
const rMin = paramNum(params, 'look.pyr.hero_luma_ratio_min', G);
const rMax = paramNum(params, 'look.pyr.hero_luma_ratio_max', G);
const roughMin = paramNum(params, 'look.film.rough_min', G);
const f0Max = paramNum(params, 'look.pyr.dielectric_f0_max', G);

const manifest = readJson(c.at('shot_manifest', { shot: a.shot }), G, 'shot manifest');
if (!a.swatch) { // default swatch name: the asset id, else the one swatch whose name and the asset id contain each other
  const names = Object.keys(manifest.swatches ?? {});
  a.swatch = names.includes(a.asset) ? a.asset : names.find((n) => a.asset.includes(n) || n.includes(a.asset));
  if (!a.swatch) fail(G, `shot ${a.shot} has no swatch for ${a.asset}; pass --swatch`);
}
const swatch = manifest.swatches?.[a.swatch];
if (!/^#[0-9a-fA-F]{6}$/.test(swatch ?? '')) fail(G, `shot ${a.shot} manifest has no swatch hex named ${a.swatch}`);
const manifestHero = manifest.hero ?? [];
if (!manifestHero.includes(a.asset)) fail(G, `${a.asset} is not in the hero list of shot ${a.shot}`);
let maskHero = null;
const idsFile = readMaskIds(path.dirname(c.at('mask_frame_ids', { shot: a.shot, version: a.version, frame: '00000' }))); // null until the id pass is written
if (idsFile) maskHero = idsFile.filter((i) => (i.class ?? i.kind) === 'hero').map((i) => i.id);
if (maskHero && [...maskHero].sort().join() !== [...manifestHero].sort().join()) {
  fail(G, `hero set mismatch: manifest ${manifestHero.join(',')} vs object-ID pass ${maskHero.join(',')}`);
}

const ratio = a['value-ratio'] === undefined ? 1 : Number(a['value-ratio']);
const shift = a['hue-shift'] === undefined ? 0 : Number(a['hue-shift']);
const rough = a.roughness === undefined ? Math.max(roughMin, 0.55) : Number(a.roughness);
if (![ratio, shift, rough].every(Number.isFinite)) fail(G, 'value-ratio, hue-shift and roughness must be numbers');
if (Math.abs(shift) > hueMax) fail(G, `hue shift ${shift} deg is over ${hueMax} deg of the swatch`);
if (ratio < rMin || ratio > rMax) fail(G, `luma ratio ${ratio} is outside ${rMin} to ${rMax} of the swatch`);
if (rough < roughMin || rough > 1) fail(G, `roughness ${rough} is outside ${roughMin} to 1`);

const s = hsv(swatch);
const albedo = fromHsv((s.h + shift + 360) % 360, s.s, Math.min(1, s.v * ratio));
const lumaRatio = luma(albedo) / luma(swatch);
const gap = hueGap(hsv(albedo).h, s.h);
if (gap > hueMax || lumaRatio < rMin || lumaRatio > rMax) {
  fail(G, `built albedo ${albedo} leaves the swatch band (hue gap ${gap.toFixed(1)} deg, luma ratio ${lumaRatio.toFixed(2)})`);
}

const mat = {
  id: `hero-${a.asset}`, made_by: 'hero-material', shot: a.shot, asset: a.asset, swatch: { name: a.swatch, hex: swatch.toUpperCase() },
  albedo: { hex: albedo, colorSpace: 'srgb', hue_gap_deg: Number(gap.toFixed(2)), luma_ratio: Number(lumaRatio.toFixed(3)) },
  three: { type: 'MeshStandardMaterial', color: albedo, roughness: rough, metalness: 0, dielectric_f0_max: f0Max },
  layers: ['macro', 'detail'],
};
const bytes = JSON.stringify(mat, null, 1) + '\n';
mat.record = unsignedRecord('hero-material', a.version, sha256(`${swatch}|${ratio}|${shift}|${rough}`), bytes);
const dest = c.at('material_file', { material: mat.id, version: a.version });
writeFileMk(dest, JSON.stringify(mat, null, 1) + '\n');
toolCall('hero-material', process.argv.slice(2));
console.log(`PASS ${G} ${mat.id} albedo ${albedo} from swatch ${swatch}, wrote ${dest}`);
