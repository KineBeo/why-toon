#!/usr/bin/env node
// G215 (G85 G106 G87): the only way to create a material. Surfaces over 1 m2 get macro variation, a detail map and a triplanar or stochastic node.
// Faults made impossible: PLAIN-WALL (a big surface with fewer than 2 layers), a texture with the wrong colour space tag.
import path from 'node:path';
import { parseArgs, context, loadParams, param, paramNum, fail, sha256, writeFileMk, unsignedRecord, toolCall } from './_lib.mjs';
import { loadAsset, meshArea } from './look-load.mjs';

const G = 'G215';
const USAGE = `usage: node material-make.mjs [--film <film-root>] --material <id> --kind asphalt|concrete|brick|plaster|metal|other --version v001 --glb <handoff.glb>
       --albedo <file> [--normal <file>] [--roughness-map <file>] [--detail <file>] [--scale-m <m per tile>] [--layers 2..4] [--roughness 0.8] [--lods LOD0,LOD1,LOD2 material ids, all equal]
The surface area is measured on the handoff mesh (--glb), never read from a manifest field.
Over 1 m2: macro variation, detail map and triplanar node are all written (look.film.large_surface_layers = 3). Fewer than look.film.large_surface_min_layers layers: refused.
Writes resource-pack/<version>/materials/<material>.json. Exit 0 on pass; exit 1 with "FAIL G215 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'material', 'kind', 'version', 'glb', 'albedo', 'normal', 'roughness-map', 'detail', 'scale-m', 'layers', 'roughness', 'lods'] }, G, USAGE);
for (const k of ['material', 'kind', 'version', 'glb', 'albedo']) if (!a[k]) fail(G, `needs --${k}`);
const c = context(a, G);
const params = loadParams(c);
const minLayers = paramNum(params, 'look.film.large_surface_min_layers', G);
const largeLayers = paramNum(params, 'look.film.large_surface_layers', G);
const maxLayers = paramNum(params, 'look.s04.k07_detail_and_macro_layers.n2', G);
const roughMin = paramNum(params, 'look.film.rough_min', G);
const specMax = paramNum(params, 'look.pyr.specular_scale_max', G);
const f0Max = paramNum(params, 'look.pyr.dielectric_f0_max', G);

const asset = loadAsset(a.glb);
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

const tex = (file, space) => file ? { file: path.basename(file), colorSpace: space } : null;
const stack = [{ type: 'macro-variation', scale_m: tileM * 8 }, { type: 'detail-map', map: tex(a.detail ?? a.normal, 'linear'), scale_m: tileM / 4 }, { type: 'triplanar', blend: 4, uv_free: true }].slice(0, layers);
const mat = {
  id: a.material, made_by: 'material-make', kind: a.kind, version: a.version,
  surface: { area_m2: Number(area.toFixed(3)), measured_on: asset.handoffHash, large },
  layers: stack, layer_count: stack.length,
  maps: { albedo: tex(a.albedo, 'srgb'), normal: tex(a.normal, 'linear'), roughness: tex(a['roughness-map'], 'linear') },
  tile_m: tileM,
  three: { type: 'MeshStandardMaterial', roughness: rough, metalness: a.kind === 'metal' ? 1 : 0, specularIntensity: specMax, dielectric_f0_max: f0Max },
  lods: { LOD0: lods[0], LOD1: lods[1], LOD2: lods[2] },
};
const bytes = JSON.stringify(mat, null, 1) + '\n';
mat.record = unsignedRecord('material-make', a.version, sha256(`${a.material}|${asset.handoffHash}|${layers}|${tileM}|${rough}`), bytes);
const dest = c.at('material_file', { material: a.material, version: a.version });
writeFileMk(dest, JSON.stringify(mat, null, 1) + '\n');
toolCall('material-make', process.argv.slice(2));
console.log(`PASS ${G} ${a.material} ${area.toFixed(1)} m2 ${stack.length} layers, wrote ${dest}`);
