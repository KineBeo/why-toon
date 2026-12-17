#!/usr/bin/env node
// G12 G22: every published asset version is immutable. `snap` hashes every file under production/assets/, `check` fails on any changed, added or removed file.
// Fault made impossible: STALE-BASELINE and SHAPE-IN-LOOK (a step editing another step's published output).
// node asset-immutable.mjs snap  [--film <film-root>]   writes the manifest (tree.json key qc_asset_manifest)
// node asset-immutable.mjs check [--film <film-root>]   recomputes it and compares
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, fail, sha256, context, writeFileMk, toolCall } from './_lib.mjs';

const G = 'G12';
const USAGE = `usage: node asset-immutable.mjs (snap | check) [--film <film-root>]
snap: writes a sha256 manifest of every file inside the published vNNN folders under production/assets/ to the Look qc folder (tree.json key qc_asset_manifest).
check: recomputes the manifest; one changed, added or removed file prints "FAIL G12 asset lane file changed: <path>" and exits 1.
Exit 0 on pass.`;

const SKIP = new Set(['.DS_Store', '.git']);

const VDIR = /^v\d+$/;
const UNPUBLISHED = new Set(['work', 'clay']);

// Hashes only published version folders (any path segment vNNN); work/ and clay/ are other sessions' scratch and are never entered outside a vNNN folder.
function walk(dir, rel, out, inV, vcount, links, vroot, vroots) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      const v = VDIR.test(e.name);
      if (!inV && !v && UNPUBLISHED.has(e.name)) continue;
      if (v && !inV) vcount.n++;
      if (v && !inV) vroots.add(r);
      walk(p, r, out, inV || v, vcount, links, inV ? vroot : v ? r : null, vroots);
    } else if (e.isSymbolicLink()) { if (inV) links.push(r); }
    else if (e.isFile() && inV) { out[r] = sha256(fs.readFileSync(p)); }
  }
  return out;
}

function main() {
  const a = parseArgs(process.argv.slice(2), { value: ['film'] }, G, USAGE);
  const mode = a._[0];
  if (mode !== 'snap' && mode !== 'check') fail(G, `needs snap or check\n${USAGE}`);
  const c = context(a, G);
  const root = path.join(c.filmRoot, 'production', 'assets');
  if (!fs.existsSync(root)) fail(G, `no asset lane at ${root}`);
  const manifest = c.at('qc_asset_manifest');
  const vcount = { n: 0 }, links = [], vroots = new Set();
  const now = walk(root, '', {}, false, vcount, links, null, vroots);
  if (links.length) fail(G, `symlink in published version: ${links[0]}`);
  if (mode === 'snap') {
    writeFileMk(manifest, JSON.stringify({ root: 'production/assets', versions: [...vroots].sort(), files: now }, null, 1) + '\n');
    toolCall('asset-immutable', process.argv.slice(2));
    console.log(`PASS ${G} snapped ${Object.keys(now).length} files in ${vcount.n} published version folders`);
    return;
  }
  if (!fs.existsSync(manifest)) fail(G, `no snapshot at ${manifest}: run snap first`);
  let before, oldV;
  try { const m = JSON.parse(fs.readFileSync(manifest, 'utf8')); before = m.files; oldV = new Set(m.versions ?? []); } catch (e) { fail(G, `cannot read ${manifest}: ${e.message}`); }
  const newV = [...vroots].filter((v) => !oldV.has(v)).sort();
  const inNewV = (k) => newV.some((v) => k.startsWith(v + '/'));
  for (const v of newV) console.log(`NOTE new published version: ${v}`);
  const bad = [...new Set([...Object.keys(before), ...Object.keys(now)])].filter((k) => before[k] !== now[k] && !(before[k] === undefined && inNewV(k))).sort();
  if (bad.length) fail(G, `asset lane file changed: ${bad[0]}${bad.length > 1 ? ` (+${bad.length - 1} more: ${bad.slice(1, 6).join(', ')})` : ''}`);
  toolCall('asset-immutable', process.argv.slice(2));
  console.log(`PASS ${G} ${Object.keys(now).length} files in ${vcount.n} published version folders unchanged`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
