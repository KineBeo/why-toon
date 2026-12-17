#!/usr/bin/env node
// G45 G60 G81 G102 G120 G136 G150 G162 G166 G173 G181: builds the Kai review sheet at review size 480x854 (1 to 1), one record per shot with its keyword id,
// and a sidecar .sha256 that Kai's sign-off binds to. Pixels are composed by python3 + PIL (library .venv); node refuses every bad input before any file is written.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs, context, fail, sha256, writeFileMk, readJson, toolCall } from './_lib.mjs';

const G = 'G45';
const SIZE = [480, 854];
const USAGE = `usage: node sheet.mjs [--film <root>] [--tree <rel>] --version v001 --step 01 --records <records.json>
       node sheet.mjs [--film <root>] [--tree <rel>] --version v001 --step 01 --check
records.json = [{ "shot": "S1", "keyword": "K7", "frame": "frame.png" }, ...]: one entry per shot of the tree enum {shot}, every png exactly 480x854.
Writes tree key review_sheet {step} {version} and its .sha256. Exit 1 with "FAIL G45 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'tree', 'version', 'step', 'records'], bool: ['check'] }, G, USAGE);
if (!a.version || !a.step) fail(G, 'needs --version and --step');
const c = context(a, G);
const out = c.at('review_sheet', { step: a.step, version: a.version });
if (a.check) {
  if (!fs.existsSync(out)) fail(G, `missing sheet ${out}`);
  if (!fs.existsSync(`${out}.sha256`)) fail(G, `${out} has no sha256 sidecar`);
  if (fs.readFileSync(`${out}.sha256`, 'utf8').split(/\s+/)[0] !== sha256(fs.readFileSync(out))) fail(G, `${out} changed after its hash was written`);
  console.log('scanned 1');
  console.log(`PASS ${G} sheet re-read`);
  process.exit(0);
}
if (!a.records) fail(G, 'needs --records');
const recs = readJson(a.records, G, 'records.json');
const shots = c.tree.variables.shot;
if (!Array.isArray(shots) || !shots.length) fail(G, 'tree.json variables.shot is not an enum list of shots');
if (!Array.isArray(recs) || !recs.length) fail(G, 'records.json has no entries');
const pngSize = (f) => {
  const b = fs.readFileSync(f);
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47) fail(G, `${f} is not a png`);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};
for (const r of recs) {
  if (!r.keyword || !/^K\d+$/.test(r.keyword)) fail(G, `record of ${r.shot} has no keyword id (K<n>)`);
  if (!shots.includes(r.shot)) fail(G, `record names shot ${r.shot}, not in ${shots.join(',')}`);
  if (!r.frame || !fs.existsSync(r.frame)) fail(G, `missing frame ${r.frame}`);
  const [w, h] = pngSize(r.frame);
  if (w !== SIZE[0] || h !== SIZE[1]) fail(G, `${r.frame} is ${w}x${h}, the review size is ${SIZE[0]}x${SIZE[1]} (no scale factor)`);
}
const missing = shots.filter((s) => !recs.some((r) => r.shot === s));
if (missing.length) fail(G, `shots without a record: ${missing.join(',')}`);

const PY = `
import sys, json, os
from PIL import Image, ImageDraw
cfg = json.load(sys.stdin)
w, h = cfg['size']; M, LAB, HEAD, COLS = 8, 16, 28, 5
rows = (len(cfg['recs']) + COLS - 1) // COLS
W, H = M + COLS * (w + M), HEAD + rows * (h + LAB + M) + M
sheet = Image.new('RGB', (W, H), (24, 24, 28)); d = ImageDraw.Draw(sheet)
d.text((M, 8), 'layout ' + cfg['version'] + ' step ' + cfg['step'], fill=(235, 235, 235))
for i, r in enumerate(cfg['recs']):
    x, y = M + (i % COLS) * (w + M), HEAD + (i // COLS) * (h + LAB + M)
    d.text((x, y), r['shot'] + ' ' + r['keyword'], fill=(200, 200, 120))
    sheet.paste(Image.open(r['frame']).convert('RGB'), (x, y + LAB))
os.makedirs(os.path.dirname(cfg['out']), exist_ok=True)
sheet.save(cfg['out'], 'PNG')
`;
const findPy = () => {
  const cands = [process.env.LEMO_LIB && path.join(process.env.LEMO_LIB, '.venv/bin/python3')];
  for (let d = path.resolve(c.filmRoot); d !== path.dirname(d); d = path.dirname(d)) cands.push(path.join(d, '.venv/bin/python3'));
  return cands.find((p) => p && fs.existsSync(p));
};
const py = findPy();
if (!py) fail(G, 'no library python with PIL (.venv/bin/python3); run the library setup first');
const order = (r) => shots.indexOf(r.shot);
const cfg = { recs: [...recs].sort((x, y) => order(x) - order(y)), size: SIZE, version: a.version, step: a.step, out };
const r = spawnSync(py, ['-I', '-c', PY], { input: JSON.stringify(cfg), encoding: 'utf8' });
if (r.status !== 0) fail(G, `sheet compose failed: ${(r.stderr || '').trim().split('\n').pop()}`);
const h = sha256(fs.readFileSync(out));
writeFileMk(`${out}.sha256`, `${h}  ${path.basename(out)}\n`);
toolCall('sheet', process.argv.slice(2));
console.log(`scanned ${recs.length}`);
console.log(`PASS ${G} wrote ${out} sha256=${h}`);
