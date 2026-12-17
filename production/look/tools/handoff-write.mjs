#!/usr/bin/env node
// Writes handoff.json (tree key handoff_manifest) and sizes.json (tree key sizes) from the asset lane, read-only.
// handoff.json = { version, assets: { <id>: { glb_sha256, group, version } } }; the glb of each asset is the one tools/gate/_gate.mjs findGlb picks (latest passed, or latest when the asset has no status file).
// sizes.json = { assets: { <id>: { size_m: [a, b, c], source } } } with the world bounding box of that glb (sorted longest first, as gate scale-check compares). source says it is measured from the glb: the asset lane's own size table was not found, so the row is an estimate until the asset lane publishes one.
// node handoff-write.mjs [--film <film-root>] [--version h001]   Exit 0 pass; exit 1 with `FAIL G11 <reason>`.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, context, fail, writeFileMk, sha256 } from './_lib.mjs';
import { findGlb, nodeMatrix } from './gate/_gate.mjs';

const G = 'G11';
const USAGE = 'usage: node handoff-write.mjs [--film <film-root>] [--version h001]; writes handoff.json and sizes.json from production/assets (read-only). Exit 0 pass, 1 FAIL G11 <reason>';
const a = parseArgs(process.argv.slice(2), { value: ['film', 'version'] }, G, USAGE);
const c = context(a, G);
const base = path.join(c.filmRoot, 'production', 'assets');
// world bounding box from the POSITION accessor min/max of every mesh node (JSON chunk only: no buffer is decoded, so a glb the loader cannot open still gets a row)
const mul = (a, b) => { const o = new Array(16).fill(0); for (let k = 0; k < 4; k++) for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) o[k * 4 + r] += a[q * 4 + r] * b[k * 4 + q]; return o; };
function bboxOf(buf) {
  const len = buf.readUInt32LE(12), j = JSON.parse(buf.slice(20, 20 + len).toString('utf8'));
  const nodes = j.nodes ?? [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const roots = j.scenes?.[j.scene ?? 0]?.nodes ?? nodes.map((_, i) => i).filter((i) => !nodes.some((n) => (n.children ?? []).includes(i)));
  const visit = (i, par) => {
    const n = nodes[i], m = mul(par, nodeMatrix(n));
    if (n.mesh !== undefined) for (const pr of j.meshes[n.mesh].primitives) {
      const acc = j.accessors[pr.attributes.POSITION];
      if (!acc?.min || !acc?.max) continue;
      for (const x of [0, 1]) for (const y of [0, 1]) for (const z of [0, 1]) {
        const p = [(x ? acc.max : acc.min)[0], (y ? acc.max : acc.min)[1], (z ? acc.max : acc.min)[2]];
        for (let r = 0; r < 3; r++) { const v = m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]; lo[r] = Math.min(lo[r], v); hi[r] = Math.max(hi[r], v); }
      }
    }
    for (const ch of n.children ?? []) visit(ch, m);
  };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const r of roots) visit(r, I);
  return Number.isFinite(lo[0]) ? hi.map((h, i) => h - lo[i]) : null;
}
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
  const IDENT_NOTE = 'accessor min/max'; const bb = bboxOf(buf);
  if (bb) sizes[id] = { size_m: [...bb].sort((x, y) => y - x).map((v) => Number(v.toFixed(3))), source: `measured from ${path.relative(c.filmRoot, f)} via POSITION accessor min/max (estimate: asset lane publishes no size table)` };
}
if (!Object.keys(assets).length) fail(G, 'no handoff glb found');
writeFileMk(c.at('handoff_manifest'), `${JSON.stringify({ version: a.version ?? 'h001', source: 'production/assets, latest passed version per asset', skipped_no_passed_version: skipped, assets }, null, 1)}\n`);
writeFileMk(c.at('sizes'), `${JSON.stringify({ assets: sizes }, null, 1)}\n`);
console.log(`PASS ${G} handoff.json ${Object.keys(assets).length} assets (${skipped.length} with no passed version skipped), sizes.json ${Object.keys(sizes).length} rows`);
