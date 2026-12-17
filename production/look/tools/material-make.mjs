#!/usr/bin/env node
// G215 (G85 G106 G87): the only way to create a material. Surfaces over 1 m2 get macro variation, a detail map and a triplanar or stochastic node.
// Faults made impossible: PLAIN-WALL (a big surface with fewer than 2 layers), a texture with the wrong colour space tag.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, context, loadParams, param, paramNum, fail, sha256, writeFileMk, unsignedRecord, toolCall, readJsonOpt } from './_lib.mjs';
import { loadAsset, meshArea } from './look-load.mjs';
import { readImage, lin1 } from './measure/_img2.mjs';
import { bakeSeamless, tileStats } from './tile-bake.mjs';
import { encodePng } from '../render/mask-pass.mjs';

const G = 'G215';
const USAGE = `usage: node material-make.mjs [--film <film-root>] --material <id> --kind asphalt|concrete|brick|plaster|metal|other --version v001 --glb <handoff.glb>
       --albedo <file> [--normal <file>] [--roughness-map <file>] [--orm <file>] [--detail <file>] [--scale-m <m per tile>] [--layers 2..4] [--roughness 0.8] [--lods LOD0,LOD1,LOD2 material ids, all equal]
       [--uv-mode triplanar|uv] [--ramp default|<toon ramp>] [--decals <id>:<kind>:<png>[:opacity],...] [--place <id>=<cx>,<cz>,<w>,<d>[,<rotDeg>];...] [--ink]
       [--macro <grey png> [--macro-m 10..60, default 23] [--macro-strength 0..1, default 0.35]] [--seamless [--destripe]]
       node material-make.mjs [--film <film-root>] --material <id> --version v001 --add [--macro ...] [--decals ...] [--place ...] [--albedo <file>] [--replace-decals]   (adds to a factory-made material, keeps the rest) [--distance near|mid|far] [--anisotropy 4..16] [--source-row <PBR database row> | --source-photo <ref id>]
There is no colour argument: baseColor is the measured mean of the albedo map (SOP 04 K3), so the colour lives in the map (Layout: an albedo map turns baseColor white).
--orm is one packed map, glTF order r occlusion, g roughness, b metallic (SOP 04 K10); it is written to the roughness slot with packed: true.
The surface area is measured on the handoff mesh (--glb), never read from a manifest field.
Over 1 m2: macro variation, detail map and triplanar node are all written (look.film.large_surface_layers = 3). Fewer than look.film.large_surface_min_layers layers: refused.
--decals (SOP 05 K7): story detail over the base material, each an sRGB PNG with alpha, kind marking|crossing|sign|stain|crack|wear|story;
copied to tree key resource_decal; more than look.film.decal_max decals: refused (G104).
--macro (SOP 04 K7 macro variation): one grey map (r = g = b, mean 0.5 +- 0.03, linear) laid from above in world xz at --macro-m metres per tile;
Layout multiplies the albedo by mix(1, macro * 2, strength). Needs an albedo map and a provenance entry. Copied to tree key resource_map (mapkind macro).
--add --albedo swaps the albedo map of a made material (a re-derived source map with its own provenance row); baseColor is measured again from it.
--add --replace-decals lets --decals replace a decal of the same id (a re-faded marking) instead of refusing it.
--place gives a decal of this run (or one the material already has, with --add) one world rectangle: center [cx, cz], size [w, d] metres, rotation about up.
--seamless (SOP 04 K2 K6, G81 G86): bakes the albedo map (tools/tile-bake.mjs): the scan's low-frequency light is divided out with a wrap-around blur, so no
brighter border repeats as a line every tile, and texels under the albedo floor are lifted to it with their hue kept. With --add it re-bakes the material's own albedo. --destripe also divides out every row and column pattern (a scan with grooves or
shutter ribs on a smooth paint shows as stripes under the sun).
With --check (needs only --material --version): re-reads the made material file against the same rules.
Writes resource-pack/<version>/materials/<material>.json. Exit 0 on pass; exit 1 with "FAIL G215 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'material', 'kind', 'version', 'glb', 'albedo', 'normal', 'roughness-map', 'orm', 'detail', 'scale-m', 'layers', 'roughness', 'lods', 'uv-mode', 'ramp', 'distance', 'anisotropy', 'source-row', 'source-photo', 'decals', 'macro', 'macro-m', 'macro-strength', 'place'], bool: ['check', 'ink', 'add', 'seamless', 'destripe', 'replace-decals'] }, G, USAGE);
for (const k of a.check || a.add ? ['material', 'version'] : ['material', 'kind', 'version', 'glb', 'albedo']) if (!a[k]) fail(G, `needs --${k}`);
const c = context(a, G);
const params = loadParams(c);
const minLayers = paramNum(params, 'look.film.large_surface_min_layers', G);
const largeLayers = paramNum(params, 'look.film.large_surface_layers', G);
const maxLayers = paramNum(params, 'look.s04.k07_detail_and_macro_layers.n2', G);
const roughMin = paramNum(params, 'look.film.rough_min', G);
const specMax = paramNum(params, 'look.pyr.specular_scale_max', G);
const f0Max = paramNum(params, 'look.pyr.dielectric_f0_max', G);
const decalMax = paramNum(params, 'look.film.decal_max', 'G104');
const DECAL_KINDS = ['marking', 'crossing', 'sign', 'stain', 'crack', 'wear', 'story'];

const MACRO_M = [10, 60];
const macroStats = (file) => { // SOP 04 K7: a macro map is grey (r = g = b) with mean 0.5, so strength alone sets how far the albedo moves
  const img = readImage(file, c, G); let sum = 0, n = 0, off = 0;
  for (let i = 0; i < img.rgba.length; i += 4) { const [r, g, b] = [img.rgba[i], img.rgba[i + 1], img.rgba[i + 2]]; off = Math.max(off, Math.abs(r - g), Math.abs(g - b)); sum += r; n++; }
  const mean = sum / n / 255;
  if (off > 2) fail(G, `macro map ${path.basename(file)} is not grey (channels differ by up to ${off})`);
  if (Math.abs(mean - 0.5) > 0.03) fail(G, `macro map ${path.basename(file)} mean is ${mean.toFixed(3)}, needs 0.5 +- 0.03`);
  return { mean, size: Math.max(img.w, img.h) };
};
const macroSpec = () => {
  if (!a.macro) { if (a['macro-m'] !== undefined || a['macro-strength'] !== undefined) fail(G, '--macro-m and --macro-strength need --macro'); return null; }
  const m = a['macro-m'] === undefined ? 23 : Number(a['macro-m']), s = a['macro-strength'] === undefined ? 0.35 : Number(a['macro-strength']);
  if (!(m >= MACRO_M[0] && m <= MACRO_M[1])) fail(G, `--macro-m ${a['macro-m']} is outside ${MACRO_M[0]} to ${MACRO_M[1]} metres`);
  if (!(s >= 0 && s <= 1)) fail(G, `--macro-strength ${a['macro-strength']} is outside 0 to 1`);
  if (!fs.existsSync(a.macro)) fail(G, `macro map ${a.macro} does not exist`);
  const st = macroStats(a.macro);
  return { file: a.macro, metresPerTile: m, strength: s, size: st.size };
};
const placeSpecs = () => Object.fromEntries((a.place ? a.place.split(';').filter(Boolean) : []).map((p) => { // id=cx,cz,w,d[,rot]
  const [id, nums] = p.split('='); const v = (nums ?? '').split(',').map(Number);
  if (!id || ![4, 5].includes(v.length) || v.some((x) => !Number.isFinite(x))) fail('G104', `--place "${p}" is not id=cx,cz,w,d[,rotDeg]`);
  if (!(v[2] > 0 && v[3] > 0)) fail('G104', `--place ${id} size must be over 0`);
  if (v.length === 5 && Math.abs(v[4]) > 360) fail('G104', `--place ${id} rotation ${v[4]} is outside -360 to 360`);
  return [id, { center: [v[0], v[1]], size: [v[2], v[3]], ...(v.length === 5 ? { rotationDeg: v[4] } : {}) }];
}));
const provEntry = (f) => { // G91: every source map has a Poly Haven provenance row
  const provFile = readJsonOpt(c.at('resource_provenance', { version: a.version }));
  if (!provFile) fail('G91', `no provenance.json for ${a.version}: every source map needs an entry`);
  const provArr = Array.isArray(provFile) ? provFile : Object.entries(provFile.maps ?? provFile.entries ?? provFile).map(([file, e]) => ({ file, ...e }));
  const e = provArr.find((x) => (x.file ?? x.name) === path.basename(f));
  if (!e) fail('G91', `provenance.json has no entry for ${path.basename(f)}`);
  if (e.source !== 'Poly Haven') fail('G91', `${path.basename(f)} source is "${e.source}", not Poly Haven`);
  return { file: path.basename(f), id: e.id ?? null, source: e.source, author: e.author ?? null, licence: e.licence ?? e.license ?? null, url: e.url ?? null };
};
const meanHex = (file) => { // SOP 04 K3: base colour = linear mean of the albedo texels, back to sRGB hex
  const img = readImage(file, c, G), acc = [0, 0, 0]; let n = 0;
  for (let i = 0; i < img.rgba.length; i += 4) { for (let k = 0; k < 3; k++) acc[k] += lin1(img.rgba[i + k]); n++; }
  const srgb = (v) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
  return '#' + acc.map((v) => srgb(v / n).toString(16).padStart(2, '0')).join('').toUpperCase();
};
const [albFloor, albCeil] = [paramNum(params, 'look.s04.k02_albedo_range.n1', G), paramNum(params, 'look.s04.k02_albedo_range.n2', G)];
async function bakeFile(src, dest) { // --seamless: flatten the scan's low-frequency light and lift texels under the floor; prints the before/after numbers
  const img = readImage(src, c, G), before = tileStats(img, { floor: albFloor, ceil: albCeil }), out = bakeSeamless(img, { floor: albFloor, ceil: albCeil, radius: a.destripe ? 0 : 3 }), after = tileStats(out, { floor: albFloor, ceil: albCeil });
  fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, await encodePng(out.w, out.h, out.rgba));
  console.log(`BAKE ${path.basename(dest)} border-interior ${before.borderMinusInterior.toFixed(1)} -> ${after.borderMinusInterior.toFixed(1)} luma, in range ${before.inRangePct.toFixed(1)} -> ${after.inRangePct.toFixed(1)} %`);
}
const macroMap = (spec) => { // copy to resource_map mapkind macro; the material stores the canonical path
  const dest = c.at('resource_map', { version: a.version, material: a.material, mapkind: 'macro' });
  if (path.resolve(spec.file) !== path.resolve(dest)) { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(spec.file, dest); }
  return { file: path.basename(dest), path: path.relative(c.laneDir, dest).split(path.sep).join('/'), colorSpace: 'linear', role: 'macro', size: spec.size, metresPerTile: spec.metresPerTile, strength: spec.strength }; // role macro: world-scale grey, cannot pack into the UV-tiled ORM (G90)
};
const applyPlace = (decals, place) => {
  for (const id of Object.keys(place)) if (!decals.some((d) => d.id === id)) fail('G104', `--place names decal ${id}, which this material does not have`);
  return decals.map((d) => (place[d.id] ? { ...d, placement: place[d.id] } : d));
};
if (a.check) { // re-read a made material: the factory made it, layer floor, large-surface layers, one material id over the LODs
  const m = readJsonOpt(c.at('material_file', { material: a.material, version: a.version }));
  if (!m) fail(G, `no material file for ${a.material} ${a.version}`);
  if (m.made_by !== 'material-make') fail(G, `${a.material} was not made by the factory`);
  const n = (m.layers ?? []).length;
  if (n < minLayers || n > maxLayers) fail(G, `${a.material} has ${n} layers, needs ${minLayers} to ${maxLayers}`);
  if (m.surface?.large && n < largeLayers) fail(G, `${a.material} covers ${m.surface.area_m2} m2 and has ${n} layers, needs ${largeLayers}`);
  const l = m.lods ?? {};
  if (!(l.LOD0 === m.id && l.LOD1 === m.id && l.LOD2 === m.id)) fail('G106', `${a.material} LOD material ids differ`);
  if (!(m.three?.roughness >= roughMin)) fail(G, `${a.material} roughness is under ${roughMin}`);
  if ((m.decals ?? []).length > decalMax) fail('G104', `${a.material} has ${m.decals.length} decals, decalMax ${decalMax}`);
  const mac = m.maps?.macro;
  if (mac) {
    if (!m.maps.albedo) fail(G, `${a.material} has a macro map and no albedo map (Layout multiplies the albedo)`);
    if (!(mac.metresPerTile >= MACRO_M[0] && mac.metresPerTile <= MACRO_M[1])) fail(G, `${a.material} macro metresPerTile ${mac.metresPerTile} is outside ${MACRO_M[0]} to ${MACRO_M[1]}`);
    if (!(mac.strength >= 0 && mac.strength <= 1)) fail(G, `${a.material} macro strength ${mac.strength} is outside 0 to 1`);
    macroStats(path.join(c.laneDir, mac.path));
  }
  console.log(`PASS ${G} ${a.material} ${n} layers re-read`);
  process.exit(0);
}
const decalSpecs = (a.decals ? a.decals.split(',') : []).map((d) => { // id:kind:png[:opacity], parsed before any write
  const [id, kind, file, op] = d.split(':');
  if (!/^[a-z][a-z0-9_]{1,23}$/.test(id ?? '')) fail('G104', `decal id "${id}" is not a tree decal name`);
  if (!DECAL_KINDS.includes(kind)) fail('G104', `decal ${id} kind "${kind}" is not one of ${DECAL_KINDS.join('|')}`);
  if (!file || !fs.existsSync(file)) fail('G104', `decal ${id} map ${file} does not exist`);
  const b = fs.readFileSync(file);
  if (b.readUInt32BE(0) !== 0x89504e47 || ![4, 6].includes(b[25])) fail('G104', `decal ${id} map is not a PNG with alpha`);
  const opacity = op === undefined ? 1 : Number(op);
  if (!(opacity >= 0 && opacity <= 1)) fail('G104', `decal ${id} opacity ${op} is outside 0 to 1`);
  return { id, kind, file, opacity };
});
if (decalSpecs.length > decalMax) fail('G104', `${decalSpecs.length} decals, decalMax ${decalMax} (SOP 05 K7)`);
if (new Set(decalSpecs.map((d) => d.id)).size !== decalSpecs.length) fail('G104', 'two decals share one id');
const macro = macroSpec(), place = placeSpecs();
const writeDecal = (d) => {
  const dest = c.at('resource_decal', { version: a.version, material: a.material, decal: d.id });
  if (path.resolve(d.file) !== path.resolve(dest)) { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(d.file, dest); }
  return { id: d.id, kind: d.kind, map: { path: path.relative(c.laneDir, dest).split(path.sep).join('/'), colorSpace: 'srgb' }, opacity: d.opacity };
};
if (a.add) { // add a macro map, decals or placements to a factory-made material; every other field stays as the factory wrote it
  if (!macro && !decalSpecs.length && !Object.keys(place).length && !a.seamless && !a.albedo) fail(G, '--add needs --macro, --decals, --place, --albedo or --seamless');
  const file = c.at('material_file', { material: a.material, version: a.version });
  const m = readJsonOpt(file);
  if (!m) fail(G, `no material file for ${a.material} ${a.version}`);
  if (m.made_by !== 'material-make') fail(G, `${a.material} was not made by the factory`);
  if (macro && !m.maps?.albedo) fail(G, `${a.material} has no albedo map: a macro map multiplies the albedo`);
  const old = (m.decals ?? []).filter((o) => !(a['replace-decals'] && decalSpecs.some((d) => d.id === o.id)));
  for (const d of decalSpecs) if (old.some((o) => o.id === d.id)) fail('G104', `${a.material} already has a decal ${d.id}`);
  if (a.albedo) { // a re-derived albedo replaces the map; the colour still comes only from the map (SOP 04 K3)
    if (!m.maps?.albedo) fail(G, `${a.material} has no albedo map to replace`);
    if (!fs.existsSync(a.albedo)) fail(G, `albedo map ${a.albedo} does not exist`);
    const prov = provEntry(a.albedo);
    const dest = c.at('resource_map', { version: a.version, material: a.material, mapkind: 'albedo' });
    if (path.resolve(a.albedo) !== path.resolve(dest)) { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(a.albedo, dest); }
    m.maps.albedo = { ...m.maps.albedo, file: path.basename(dest), path: path.relative(c.laneDir, dest).split(path.sep).join('/') }; delete m.maps.albedo.baked;
    m.baseColor = meanHex(dest);
    m.provenance = { ...(m.provenance ?? { source: 'Poly Haven' }), maps: { ...(m.provenance?.maps ?? {}), albedo: prov } };
  }
  if (old.length + decalSpecs.length > decalMax) fail('G104', `${old.length + decalSpecs.length} decals, decalMax ${decalMax} (SOP 05 K7)`);
  const macroProv = macro ? provEntry(macro.file) : null;
  const decals = applyPlace([...old, ...decalSpecs.map(writeDecal)], place);
  if (macro) { m.maps.macro = macroMap(macro); m.provenance = { ...(m.provenance ?? { source: 'Poly Haven' }), maps: { ...(m.provenance?.maps ?? {}), macro: macroProv } }; }
  if (decals.length) m.decals = decals;
  if (a.seamless) {
    if (!m.maps?.albedo?.path) fail(G, `${a.material} has no albedo map to bake`);
    const af = path.join(c.laneDir, m.maps.albedo.path); await bakeFile(af, af); m.maps.albedo.baked = a.destripe ? 'seamless-destripe' : 'seamless'; m.baseColor = meanHex(af);
  }
  delete m.record;
  const bytes = JSON.stringify(m, null, 1) + '\n';
  m.record = unsignedRecord('material-make', a.version, sha256(`${a.material}|add|${a.albedo ? `albedo:${m.baseColor}|` : ''}${a.seamless ? (a.destripe ? 'destripe|' : 'seamless|') : ''}${macro ? `${macro.metresPerTile}|${macro.strength}` : ''}|${JSON.stringify(decals)}`), bytes);
  writeFileMk(file, JSON.stringify(m, null, 1) + '\n');
  toolCall('material-make', process.argv.slice(2));
  console.log(`PASS ${G} ${a.material} added${macro ? ` macro ${macro.metresPerTile} m x ${macro.strength}` : ''}${decalSpecs.length ? ` ${decalSpecs.length} decals` : ''}${Object.keys(place).length ? ` ${Object.keys(place).length} placements` : ''}, wrote ${file}`);
  process.exit(0);
}
const asset = loadAsset(a.glb, undefined, G);
const area = meshArea(asset);
const large = area > 1;
const layers = a.layers === undefined ? (large ? largeLayers : minLayers) : Number(a.layers);
if (!Number.isInteger(layers) || layers < minLayers) fail(G, `${layers} layers is under the floor of ${minLayers}`);
if (layers > maxLayers) fail(G, `${layers} layers is over the ceiling of ${maxLayers}`);
if (large && layers < largeLayers) fail(G, `surface of ${area.toFixed(1)} m2 needs ${largeLayers} layers (macro variation, detail map, triplanar or stochastic node), got ${layers}`);

const table = param(params, 'look.film.texture_scale_table', G).text;
const tileM = a['scale-m'] !== undefined ? Number(a['scale-m']) : Number((table.match(new RegExp(`${a.kind}\\s+(\\d+(?:\\.\\d+)?)`)) ?? [])[1]);
if (!(tileM > 0)) fail(G, `no texture scale for kind ${a.kind}; pass --scale-m`);
const ratioOk = (r) => r >= 0.8 && r <= 1.25;
if (a['scale-m'] !== undefined) {
  const ref = Number((table.match(new RegExp(`${a.kind}\\s+(\\d+(?:\\.\\d+)?)`)) ?? [])[1]);
  if (ref && !ratioOk(tileM / ref)) fail(G, `scale ${tileM} m is outside 0.8 to 1.25 of the table value ${ref} m for ${a.kind}`);
}
const rough = a.roughness === undefined ? Math.max(roughMin, 0.7) : Number(a.roughness);
if (!(rough >= roughMin && rough <= 1)) fail(G, `roughness ${rough} is outside ${roughMin} to 1`);
const lods = a.lods ? a.lods.split(',') : [a.material, a.material, a.material];
if (lods.length !== 3 || new Set(lods).size !== 1 || lods[0] !== a.material) fail(G, 'LOD0, LOD1 and LOD2 must carry this one material id');

const imageSize = (file) => { // longest side in px, read from the PNG or JPEG header
  if (!fs.existsSync(file)) fail(G, `map ${file} does not exist`);
  const b = fs.readFileSync(file);
  if (b.readUInt32BE(0) === 0x89504e47) return Math.max(b.readUInt32BE(16), b.readUInt32BE(20));
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return Math.max(b.readUInt16BE(i + 5), b.readUInt16BE(i + 7));
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return fail(G, `map ${file} is not a readable PNG or JPEG`);
};
const tex = (file, space) => file ? { file: path.basename(file), colorSpace: space, size: imageSize(file) } : null;
// a map the measures read is copied to its canonical resource_map path and the material stores that name (provenance keeps the Poly Haven name)
const mapTex = (file, space, mapkind) => {
  if (!file) return null;
  const size = imageSize(file);
  const dest = c.at('resource_map', { version: a.version, material: a.material, mapkind });
  if (path.resolve(file) !== path.resolve(dest)) { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(file, dest); }
  return { file: path.basename(dest), path: path.relative(c.laneDir, dest).split(path.sep).join('/'), colorSpace: space, size };
};
if (a.orm && a['roughness-map']) fail(G, '--orm and --roughness-map both fill the roughness slot; pass one');
const uvMode = a['uv-mode'] ?? 'triplanar';
if (!['triplanar', 'uv'].includes(uvMode)) fail(G, `--uv-mode must be triplanar or uv, got ${uvMode}`);
const aniso = a.anisotropy === undefined ? 8 : Number(a.anisotropy);
const anisoLo = paramNum(params, 'look.s04.k08_mipmaps_and_filtering.n1', G), anisoHi = paramNum(params, 'look.s04.k08_mipmaps_and_filtering.n2', G);
if (!(aniso >= anisoLo && aniso <= anisoHi)) fail(G, `anisotropy ${aniso} is outside ${anisoLo} to ${anisoHi} (SOP 04 K8)`);
const distance = a.distance ?? 'mid';
if (!['near', 'mid', 'far'].includes(distance)) fail(G, `--distance must be near, mid or far, got ${distance}`);
if (a.kind === 'metal' && !a['source-row'] && !a['source-photo']) fail('G82', `metal material ${a.material} needs --source-row or --source-photo (SOP 04 K3)`);
const givenMaps = [['albedo', a.albedo], ['normal', a.normal], ['roughness', a['roughness-map'] ?? a.orm], ['detail', a.detail], ['macro', a.macro]].filter(([, f]) => f);
const provMaps = {};
if (givenMaps.length) { // provenance is needed only for a map that is given
  const provFile = readJsonOpt(c.at('resource_provenance', { version: a.version }));
  if (!provFile) fail('G91', `no provenance.json for ${a.version}: every source map needs an entry`);
  const provList = Array.isArray(provFile) ? provFile : (provFile.maps ?? provFile.entries ?? Object.entries(provFile).map(([file, e]) => ({ file, ...e })));
  const provArr = Array.isArray(provList) ? provList : Object.entries(provList).map(([file, e]) => ({ file, ...e }));
  for (const [slot, f] of givenMaps) {
    const e = provArr.find((x) => (x.file ?? x.name) === path.basename(f));
    if (!e) fail('G91', `provenance.json has no entry for ${path.basename(f)}`);
    if (e.source !== 'Poly Haven') fail('G91', `${path.basename(f)} source is "${e.source}", not Poly Haven`);
    provMaps[slot] = { file: path.basename(f), id: e.id ?? null, source: e.source, author: e.author ?? null, licence: e.licence ?? e.license ?? null, url: e.url ?? null };
  }
}
const stack = [{ type: 'macro-variation', scale_m: tileM * 8 }, { type: 'detail-map', map: tex(a.detail ?? a.normal, 'linear'), scale_m: tileM / 4 }, { type: 'triplanar', blend: 4, uv_free: true }, { type: 'grime-mask', scale_m: tileM * 2, strength: 0.15 }].slice(0, layers);
const mat = {
  id: a.material, made_by: 'material-make', kind: a.kind, version: a.version,
  surface: { area_m2: Number(area.toFixed(3)), measured_on: asset.handoffHash, large },
  layers: stack, layer_count: stack.length,
  baseColor: meanHex(a.albedo), ramp: a.ramp ?? 'default', ink: a.ink === true,
  maps: Object.fromEntries(Object.entries({ macro: macro ? macroMap(macro) : null, albedo: mapTex(a.albedo, 'srgb', 'albedo'), normal: mapTex(a.normal, 'linear', 'normal'), roughness: a.orm ? { ...mapTex(a.orm, 'linear', 'roughness'), role: 'data', packed: true, channels: { r: 'occlusion', g: 'roughness', b: 'metallic' } } : mapTex(a['roughness-map'], 'linear', 'roughness') }).filter(([, v]) => v)),
  uv: { mode: uvMode, metresPerTile: tileM },
  tile_m: tileM, distance, mipmaps: true, anisotropy: aniso,
  source: a['source-row'] ? { database_row: a['source-row'] } : a['source-photo'] ? { photo: a['source-photo'] } : undefined,
  provenance: { source: 'Poly Haven', maps: provMaps },
  three: { type: 'MeshStandardMaterial', roughness: rough, metalness: a.kind === 'metal' ? 1 : 0, specularIntensity: specMax, dielectric_f0_max: f0Max },
  lods: { LOD0: lods[0], LOD1: lods[1], LOD2: lods[2] },
  decals: decalSpecs.length ? applyPlace(decalSpecs.map(writeDecal), place) : (Object.keys(place).length ? applyPlace([], place) : undefined),
};
const bytes = JSON.stringify(mat, null, 1) + '\n';
mat.record = unsignedRecord('material-make', a.version, sha256(`${a.material}|${asset.handoffHash}|${layers}|${tileM}|${rough}`), bytes);
const dest = c.at('material_file', { material: a.material, version: a.version });
writeFileMk(dest, JSON.stringify(mat, null, 1) + '\n');
toolCall('material-make', process.argv.slice(2));
console.log(`PASS ${G} ${a.material} ${area.toFixed(1)} m2 ${stack.length} layers, wrote ${dest}`);
