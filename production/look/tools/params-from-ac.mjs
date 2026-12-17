#!/usr/bin/env node
// Extracts the `look` block of params.json from the AC key tables: rows `| `look.<key>` | value | unit | bound | binds | source |` (6 cells), so params equal the AC.
// node params-from-ac.mjs <AC.md> <params.json> --write   write/replace the look block, keep other blocks
// node params-from-ac.mjs <AC.md> <params.json> --check   diff params.json against the AC; exit 1 on any mismatch
// Exit 0 pass; exit 1 with one line `FAIL G2 <reason>` (also when the AC holds 0 keys).
import fs from 'node:fs';

const NUM = String.raw`-?\d+(?:\.\d+)?(?:e-?\d+)?`;
const fail = (why) => { console.log(`FAIL G2 ${why}`); process.exit(1); };

export function parseValue(cell) {
  const q = cell.match(/^"([^"]*)"/);
  if (q) return q[1];
  const range = cell.match(new RegExp(`^(${NUM}) to (${NUM})`));
  if (range) return [Number(range[1]), Number(range[2])];
  const n = cell.match(new RegExp(`^(${NUM})`));
  if (n) return Number(n[1]);
  return cell;
}

export function lookFromAc(text) {
  const look = {};
  for (const line of text.split('\n')) {
    const m = line.match(/^\| `look\.([a-z0-9_.]+)` \| ([^|]*) \| ([^|]*) \| ([^|]*) \| ([^|]*) \| ([^|]*) \|\s*$/);
    if (!m) continue;
    const [, key, cell, unit, bound, binds, source] = m.map((x, i) => (i ? x.trim() : x));
    look[key] = { value: parseValue(cell), value_text: cell, unit, bound, binds, source };
  }
  return look;
}

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) { console.log('usage: node params-from-ac.mjs <AC.md> <params.json> --write|--check; exit 0 pass, 1 FAIL G2 <reason>'); process.exit(0); }
const [acPath, paramsPath, mode] = args;
if (!acPath || !paramsPath || !['--write', '--check'].includes(mode)) fail('usage: node params-from-ac.mjs <AC.md> <params.json> --write|--check');
if (!fs.existsSync(acPath)) fail(`AC file missing: ${acPath}`);
const look = lookFromAc(fs.readFileSync(acPath, 'utf8'));
const n = Object.keys(look).length;
if (n === 0) fail('0 look keys found in the AC (rows of 6 cells: key, value, unit, bound, binds, source)');
if (mode === '--write') {
  const params = fs.existsSync(paramsPath) ? JSON.parse(fs.readFileSync(paramsPath, 'utf8')) : {};
  params.look = look;
  fs.writeFileSync(paramsPath, `${JSON.stringify(params, null, 1)}\n`);
  console.log(`PARAMS wrote ${n} look keys to ${paramsPath}`);
  process.exit(0);
}
if (!fs.existsSync(paramsPath)) fail(`params file missing: ${paramsPath}`);
const have = JSON.parse(fs.readFileSync(paramsPath, 'utf8')).look ?? {};
const bad = [];
for (const [k, v] of Object.entries(look)) {
  if (!(k in have)) bad.push(`missing look.${k}`);
  else if (JSON.stringify(have[k].value) !== JSON.stringify(v.value) || have[k].source !== v.source || have[k].unit !== v.unit || have[k].bound !== v.bound || have[k].value_text !== v.value_text || have[k].binds !== v.binds) bad.push(`look.${k}: params ${JSON.stringify(have[k].value)} / ${have[k].source} vs AC ${JSON.stringify(v.value)} / ${v.source}`);
}
for (const k of Object.keys(have)) if (!(k in look)) bad.push(`extra look.${k} not in the AC`);
for (const b of bad) console.log(`MISMATCH ${b}`);
console.log(`PARAMS DIFF ${n} AC look keys, ${Object.keys(have).length} in params, ${bad.length} mismatches`);
if (bad.length) fail(`${bad.length} params keys differ from the AC`);
process.exit(0);
