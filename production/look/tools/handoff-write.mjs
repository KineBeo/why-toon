#!/usr/bin/env node
// Writes handoff.json (tree key handoff_manifest) and sizes.json (tree key sizes) from the asset lane, read-only.
// handoff.json = { version, assets: { <id>: { glb_sha256, group, version } } }; the glb of each asset is the one tools/gate/_gate.mjs findGlb picks (latest passed, or latest when the asset has no status file).
// sizes.json = { assets: { <id>: { size_m: [a, b, c], source } } }: rows only where the asset lane's meta.json of the handoff version gives size_m_w_l_h, size_m or dimensions_m. Nothing is measured from the glb here.
// node handoff-write.mjs [--film <film-root>]    Exit 0 pass; exit 1 with `FAIL G11 <reason>`.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, context, fail, writeFileMk, sha256, loadParams } from './_lib.mjs';
import { findGlb, pget } from './gate/_gate.mjs';

const G = 'G11';
const USAGE = 'usage: node handoff-write.mjs [--film <film-root>]; the version is params handoff.version (no default, fails when absent). Writes handoff.json, and sizes.json rows only from the asset lane meta.json dimensions (production/assets is read-only). Exit 0 pass, 1 FAIL G11 <reason>';
const a = parseArgs(process.argv.slice(2), { value: ['film'] }, G, USAGE);
const c = context(a, G);
const hv = pget(loadParams(c), 'handoff.version');
if (!/^v\d{3}$/.test(String(hv ?? ''))) fail(G, `params.json handoff.version is missing or not vNNN (${JSON.stringify(hv)}); the version comes from params, not from this tool`);
const base = path.join(c.filmRoot, 'production', 'assets');
const ls = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch { return []; } };
const ids = new Map();
for (const g of ls(path.join(base, 'models'))) for (const id of ls(path.join(base, 'models', g))) ids.set(id, g);
for (const id of ls(path.join(base, 'hero'))) ids.set(id, 'hero');
const assets = {}, sizes = {}, skipped = [];
for (const [id, group] of [...ids].sort()) {
  const f = findGlb(c.filmRoot, id);
  if (!f) { skipped.push(id); continue; }
  const buf = fs.readFileSync(f);
  assets[id] = { glb_sha256: sha256(buf), group, version: path.basename(path.dirname(f)) };
  const meta = (() => { try { return JSON.parse(fs.readFileSync(path.join(path.dirname(f), 'meta.json'), 'utf8')); } catch { return null; } })();
  const dim = meta?.size_m_w_l_h ?? meta?.size_m ?? meta?.dimensions_m;
  if (Array.isArray(dim) && dim.length === 3 && dim.every((v) => Number.isFinite(Number(v)) && Number(v) > 0)) sizes[id] = { size_m: dim.map(Number).sort((x, y) => y - x), source: `asset lane ${path.relative(c.filmRoot, path.join(path.dirname(f), 'meta.json'))}` };
}
if (!Object.keys(assets).length) fail(G, 'no handoff glb found');
writeFileMk(c.at('handoff_manifest'), `${JSON.stringify({ version: hv, source: 'production/assets, latest passed version per asset', skipped_no_passed_version: skipped, assets }, null, 1)}\n`);
if (Object.keys(sizes).length) writeFileMk(c.at('sizes'), `${JSON.stringify({ assets: sizes }, null, 1)}\n`);
console.log(`PASS ${G} handoff.json ${Object.keys(assets).length} assets (${skipped.length} with no passed version skipped), sizes.json ${Object.keys(sizes).length} rows from the asset lane (${Object.keys(assets).length - Object.keys(sizes).length} assets have no asset-lane size)`);
