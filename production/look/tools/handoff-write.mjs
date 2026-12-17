#!/usr/bin/env node
// Writes handoff.json (tree key handoff_manifest) and sizes.json (tree key sizes) from the asset lane, read-only.
// handoff.json = { version, assets: { <id>: { glb_sha256, group, version } } }; the glb of each asset is the one tools/gate/_gate.mjs findGlb picks (latest passed, or latest when the asset has no status file).
// sizes.json = { classes: { <class>: { size_m: [..], tolerance_pct, source } } } from params look.film.size_table; size-classes.json = { assets: { <id>: <class> } } from name rules. Nothing is measured here.
// node handoff-write.mjs [--film <film-root>]    Exit 0 pass; exit 1 with `FAIL G11 <reason>`.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, context, fail, writeFileMk, sha256, loadParams, param } from './_lib.mjs';
import { findGlb, pget } from './gate/_gate.mjs';

const G = 'G11';
const USAGE = 'usage: node handoff-write.mjs [--film <film-root>]; the version is params handoff.version (no default, fails when absent). Writes handoff.json, and sizes.json by class from look.film.size_table, and size-classes.json (production/assets is read-only). Exit 0 pass, 1 FAIL G11 <reason>';
const a = parseArgs(process.argv.slice(2), { value: ['film'] }, G, USAGE);
const c = context(a, G);
const params = loadParams(c);
const hv = pget(params, 'handoff.version');
if (!/^v\d{3}$/.test(String(hv ?? ''))) fail(G, `params.json handoff.version is missing or not vNNN (${JSON.stringify(hv)}); the version comes from params, not from this tool`);
const base = path.join(c.filmRoot, 'production', 'assets');
const ls = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch { return []; } };
const ids = new Map();
for (const g of ls(path.join(base, 'models'))) for (const id of ls(path.join(base, 'models', g))) ids.set(id, g);
for (const id of ls(path.join(base, 'hero'))) ids.set(id, 'hero');
const assets = {}, classOf = {}, skipped = [];
// size class of an asset: name rules (taxi; car or vehicle group; building group = storeys). No rule, no class.
const sizeClass = (id, group) => (/taxi/.test(id) ? 'taxi' : group === 'vehicle' || /^car(-|$)/.test(id) ? 'car' : group === 'building' ? 'storey' : null);
const table = {}; // look.film.size_table: "taxi 4.6 x 1.8 x 1.5; car 4.5 x 1.8 x 1.45; storey 3.0; ..." (m, tolerance in the key's bound text)
for (const part of String(param(params, 'look.film.size_table', G).text).split(';')) {
  const m = part.trim().match(/^([a-z]+)\s+(.+)$/);
  const nums = m ? m[2].split(/\s*x\s*/).map(Number) : [];
  if (!m || !nums.length || !nums.every((v) => Number.isFinite(v) && v > 0)) fail(G, `look.film.size_table has an unreadable row "${part.trim()}"`);
  table[m[1]] = { size_m: nums, tolerance_pct: 5, source: 'look.film.size_table (estimate)' };
}
for (const [id, group] of [...ids].sort()) {
  const f = findGlb(c.filmRoot, id);
  if (!f) { skipped.push(id); continue; }
  const buf = fs.readFileSync(f);
  assets[id] = { glb_sha256: sha256(buf), group, version: path.basename(path.dirname(f)) };
  classOf[id] = sizeClass(id, group);
}
if (!Object.keys(assets).length) fail(G, 'no handoff glb found');
writeFileMk(c.at('handoff_manifest'), `${JSON.stringify({ version: hv, source: 'production/assets, latest passed version per asset', skipped_no_passed_version: skipped, assets }, null, 1)}\n`);
const classes = Object.fromEntries(Object.entries(classOf).filter(([, k]) => k));
for (const k of new Set(Object.values(classes))) if (!table[k]) fail(G, `look.film.size_table has no row for class ${k}`);
writeFileMk(c.at('sizes'), `${JSON.stringify({ classes: table, source: 'look.film.size_table (estimate)' }, null, 1)}\n`);
writeFileMk(c.at('size_classes'), `${JSON.stringify({ assets: classes, source: 'name rules of tools/handoff-write.mjs (taxi, car or vehicle group, building group = storey)' }, null, 1)}\n`);
console.log(`PASS ${G} handoff.json ${Object.keys(assets).length} assets (${skipped.length} with no passed version skipped), sizes.json ${Object.keys(table).length} classes, size-classes.json ${Object.keys(classes).length} classed assets`);
