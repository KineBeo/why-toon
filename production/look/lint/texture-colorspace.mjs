#!/usr/bin/env node
// G64 G129: a colour space tag on every texture slot of every material file. Colour maps (albedo, base colour, diffuse, emissive) are srgb; data maps
// (normal, roughness, metalness, ao, height, displacement, curvature, wear, grime, mask, opacity) are linear. 100 % of both (look.s03.k02_texture_colorspace.n1, n2).
// A hero material tags its albedo as { albedo: { colorSpace } }. A material with no map fails nothing; a map with no tag or the wrong tag fails.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, context, loadParams, paramNum, fail, toolCall, readJsonOpt } from '../tools/_lib.mjs';

const G = 'G64';
const USAGE = `usage: node lint/texture-colorspace.mjs [--film <film-root>] --version v001 (--material <id> | --all)
Reads resource-pack/<version>/materials/<id>.json. Exit 0 and "PASS G64 ..." on pass; exit 1 and "FAIL G64 <reason>" on refusal. G129 is the same rule at step 06.`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'version', 'material'], bool: ['all'] }, G, USAGE);
if (!a.version || (!a.material && !a.all)) fail(G, 'needs --version and --material or --all');
const c = context(a, G);
const params = loadParams(c);
const needColour = paramNum(params, 'look.s03.k02_texture_colorspace.n1', G), needData = paramNum(params, 'look.s03.k02_texture_colorspace.n2', G);
const COLOUR = /^(albedo|basecolor|base_color|diffuse|emissive|color|colour)$/i;
const DATA = /^(normal|roughness|metalness|metallic|ao|occlusion|height|displacement|curvature|wear|grime|mask|opacity|alpha|specular|detail)/i;

// the folder comes from a real material id of the tree enum (a placeholder id is refused by the strict tree)
const anyId = a.material ?? [].concat(c.tree.variables?.material ?? [])[0];
if (typeof anyId !== 'string' || !anyId || anyId.startsWith('ENUM')) fail(G, 'the film tree lists no material id');
const dir = path.dirname(c.at('material_file', { material: anyId, version: a.version }));
const ids = a.all ? (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')) : []) : [a.material];
if (!ids.length) fail(G, `no material file under ${dir}`);
let colour = [0, 0], data = [0, 0];
const bad = [];
for (const id of ids) {
  const m = readJsonOpt(c.at('material_file', { material: id, version: a.version }));
  if (!m) fail(G, `no material file for ${id}`);
  const slots = [];
  for (const [k, v] of Object.entries(m.maps ?? {})) if (v) slots.push([k, v]);
  if (m.albedo && typeof m.albedo === 'object' && 'colorSpace' in m.albedo) slots.push(['albedo', m.albedo]);
  for (const l of m.layers ?? []) if (l && typeof l === 'object' && l.map) slots.push([`layer:${l.type ?? '?'}`, l.map]);
  for (const [k, v] of slots) {
    const tag = (v.colorSpace ?? v.colourSpace ?? v.space ?? '').toString().toLowerCase();
    const name = k.replace(/^layer:/, '');
    const isColour = COLOUR.test(k), isData = DATA.test(k) || k.startsWith('layer:');
    if (!isColour && !isData) { bad.push(`${id}.${k} is neither a known colour nor a data map`); continue; }
    const want = isColour ? 'srgb' : 'linear';
    const bucket = isColour ? colour : data;
    bucket[1]++;
    if (tag === want) bucket[0]++; else bad.push(`${id}.${name} tagged "${tag || 'none'}", needs ${want}`);
  }
}
toolCall('texture-colorspace', process.argv.slice(2));
const pc = colour[1] ? (100 * colour[0]) / colour[1] : 100, pd = data[1] ? (100 * data[0]) / data[1] : 100;
if (pc < needColour || pd < needData) fail(G, `colour maps ${pc.toFixed(0)} % sRGB (needs ${needColour} %), data maps ${pd.toFixed(0)} % linear (needs ${needData} %): ${bad.slice(0, 3).join('; ')}`);
console.log(`PASS ${G} ${ids.length} materials, ${colour[1]} colour maps sRGB, ${data[1]} data maps linear`);
