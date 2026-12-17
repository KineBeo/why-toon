#!/usr/bin/env node
// G246: wear and grime masks against the baked curvature and ambient-occlusion maps of one material.
// Pearson correlation of the wear mask with the curvature map >= look.pyr.wear_curv_corr_min, and of the grime mask with the inverted AO map >= look.pyr.grime_ao_corr_min.
// A material with no wear mask and no grime mask is skipped (exit 0, "SKIP"). A mask with no matching baked map fails. Maps are the files named in the material json
// maps.wear, maps.curvature, maps.grime, maps.ao ({ file }) under resource-pack/<version>/textures/. Grey PNG, same size (a different size is resampled to the smaller map).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs, context, loadParams, paramNum, fail, toolCall, readJsonOpt } from '../_lib.mjs';

const G = 'G246';
const USAGE = `usage: node measure/wear-grime.mjs [--film <film-root>] --version v001 (--material <id> | --all)
Exit 0 and "PASS G246 ..." on pass or "SKIP G246 ..." when a material has no wear and no grime mask; exit 1 and "FAIL G246 <reason>" on refusal.`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'version', 'material'], bool: ['all'] }, G, USAGE);
if (!a.version || (!a.material && !a.all)) fail(G, 'needs --version and --material or --all');
const c = context(a, G);
const params = loadParams(c);
const wMin = paramNum(params, 'look.pyr.wear_curv_corr_min', G), gMin = paramNum(params, 'look.pyr.grime_ao_corr_min', G);
const dir = path.dirname(c.at('material_file', { material: 'x', version: a.version }));
const ids = a.all ? (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')) : []) : [a.material];
if (!ids.length) fail(G, `no material file under ${dir}`);

const PY = `
import sys, json
import numpy as np
from PIL import Image
cfg = json.load(sys.stdin)
def load(p):
    return np.asarray(Image.open(p).convert('L'), dtype=np.float64)
def pearson(x, y):
    h = min(x.shape[0], y.shape[0]); w = min(x.shape[1], y.shape[1])
    x = x[:h, :w].ravel(); y = y[:h, :w].ravel()
    if x.std() < 1e-9 or y.std() < 1e-9: return 0.0
    return float(np.corrcoef(x, y)[0, 1])
out = {}
for k, (m, ref, inv) in cfg.items():
    r = load(ref)
    if inv: r = 255.0 - r
    out[k] = pearson(load(m), r)
print(json.dumps(out))
`;

const results = [];
let skipped = 0;
for (const id of ids) {
  const m = readJsonOpt(c.at('material_file', { material: id, version: a.version }));
  if (!m) fail(G, `no material file for ${id}`);
  const maps = m.maps ?? {};
  const file = (k) => (maps[k]?.file ? c.at('resource_map', { version: a.version, material: id, mapkind: k }) : null);
  const jobs = {};
  if (maps.wear) { if (!file('curvature')) fail(G, `${id} has a wear mask and no baked curvature map`); jobs.wear = [file('wear'), file('curvature'), false]; }
  if (maps.grime) { if (!file('ao')) fail(G, `${id} has a grime mask and no baked ambient-occlusion map`); jobs.grime = [file('grime'), file('ao'), true]; }
  if (!Object.keys(jobs).length) { skipped++; continue; }
  for (const [k, [mm, rr]] of Object.entries(jobs)) for (const f of [mm, rr]) if (!f || !fs.existsSync(f)) fail(G, `${id} map file ${f ? path.relative(c.filmRoot, f) : '(none)'} for ${k} does not exist`);
  const r = spawnSync('python3', ['-I', '-c', PY], { input: JSON.stringify(jobs), encoding: 'utf8' });
  if (r.status !== 0) fail(G, `correlation script failed for ${id}: ${r.stderr.trim().split('\n').pop()}`);
  const got = JSON.parse(r.stdout);
  if (got.wear !== undefined && got.wear < wMin) fail(G, `${id} wear to curvature correlation ${got.wear.toFixed(3)} is under ${wMin}`);
  if (got.grime !== undefined && got.grime < gMin) fail(G, `${id} grime to inverted AO correlation ${got.grime.toFixed(3)} is under ${gMin}`);
  results.push(`${id} wear ${got.wear?.toFixed(2) ?? '-'} grime ${got.grime?.toFixed(2) ?? '-'}`);
}
toolCall('wear-grime', process.argv.slice(2));
if (!results.length) { console.log(`SKIP ${G} ${skipped} materials with no wear and no grime mask`); process.exit(0); }
console.log(`PASS ${G} ${results.join('; ')}${skipped ? `; ${skipped} skipped` : ''}`);
