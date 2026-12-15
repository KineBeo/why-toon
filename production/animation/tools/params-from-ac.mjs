#!/usr/bin/env node
// Extracts the `lane` block of params.json from the AC "Lane keys" table (rows `lane.*`), so params equal the AC.
// node params-from-ac.mjs <AC.md> <params.json> --write   write/replace the lane block, keep other blocks
// node params-from-ac.mjs <AC.md> <params.json> --check   diff params.json against the AC; exit 1 on any mismatch
import fs from 'node:fs';

const NUM = String.raw`-?\d+(?:\.\d+)?(?:e-?\d+)?`;

export function parseValue(cell) {
  const q = cell.match(/^"([^"]*)"/);
  if (q) return q[1];
  const range = cell.match(new RegExp(`^(${NUM}) to (${NUM})`));
  if (range) return [Number(range[1]), Number(range[2])];
  const n = cell.match(new RegExp(`^(${NUM})`));
  if (n) return Number(n[1]);
  throw new Error(`no value in "${cell}"`);
}

export function laneFromAc(text) {
  const lane = {};
  for (const line of text.split('\n')) {
    const m = line.match(/^\| `lane\.([a-z0-9_]+)` \| (.*?) \| (.*?) \| (.*?) \|$/);
    if (!m) continue;
    const [, key, cell, source, sop] = m;
    lane[key] = { value: parseValue(cell), value_text: cell, source, sop_name: sop };
  }
  return lane;
}

const [acPath, paramsPath, mode] = process.argv.slice(2);
if (!acPath || !paramsPath) { console.error('usage: node params-from-ac.mjs <AC.md> <params.json> --write|--check'); process.exit(2); }
const lane = laneFromAc(fs.readFileSync(acPath, 'utf8'));
if (mode === '--write') {
  const params = fs.existsSync(paramsPath) ? JSON.parse(fs.readFileSync(paramsPath, 'utf8')) : {};
  params.lane = lane;
  fs.writeFileSync(paramsPath, `${JSON.stringify(params, null, 1)}\n`);
  console.log(`PARAMS wrote ${Object.keys(lane).length} lane keys to ${paramsPath}`);
  process.exit(0);
}
const have = JSON.parse(fs.readFileSync(paramsPath, 'utf8')).lane ?? {};
const bad = [];
for (const [k, v] of Object.entries(lane)) {
  if (!(k in have)) bad.push(`missing lane.${k}`);
  else if (JSON.stringify(have[k].value) !== JSON.stringify(v.value) || have[k].source !== v.source) bad.push(`lane.${k}: params ${JSON.stringify(have[k].value)} / ${have[k].source} vs AC ${JSON.stringify(v.value)} / ${v.source}`);
}
for (const k of Object.keys(have)) if (!(k in lane)) bad.push(`extra lane.${k} not in the AC`);
for (const b of bad) console.log(`MISMATCH ${b}`);
console.log(`PARAMS DIFF ${Object.keys(lane).length} AC lane keys, ${Object.keys(have).length} in params, ${bad.length} mismatches`);
process.exit(bad.length ? 1 : 0);
