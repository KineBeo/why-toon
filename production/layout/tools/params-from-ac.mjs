#!/usr/bin/env node
// G31 G47 G66 ... (EXIT gates, G2 for the key table): params.json is written from the lane-keys table of AC-layout.md, never by hand. Tier 2, static.
// Same table, same 167 keys and same bytes as the film's Python stand-in; a value `unset` stays null and its open id comes from the AC Open lines.
// node params-from-ac.mjs <AC.md> <params.json> --write|--check
// node params-from-ac.mjs <AC.md> --expect <key prefix> [--got N]   prints "expected N, got M"; N = keys under the prefix that hold a value
import fs from 'node:fs';
import { fail } from './_lib.mjs';

const G = 'G2';
const MADE = 'acceptance-criteria/AC-layout.md lane-keys table by tools/params-from-ac.py; never hand-edit; value null = unset, FAILs its gate closed';

// A number keeps its Python spelling (1.0, 1e-09) so the bytes equal the stand-in's.
class Num { constructor(n, isInt) { this.n = n; this.isInt = isInt; } }
function pyFloat(x) {
  if (!Number.isFinite(x)) return String(x);
  const [m, e] = x.toExponential().split('e');
  const exp = Number(e), neg = m.startsWith('-'), digits = m.replace('-', '').replace('.', '');
  let s;
  if (exp >= -4 && exp < 16) {
    if (exp >= 0) { const int = digits.padEnd(exp + 1, '0'); s = `${int.slice(0, exp + 1)}.${int.slice(exp + 1) || '0'}`; } else s = `0.${'0'.repeat(-exp - 1)}${digits}`;
  } else s = `${digits[0]}${digits.length > 1 ? `.${digits.slice(1)}` : ''}e${exp < 0 ? '-' : '+'}${String(Math.abs(exp)).padStart(2, '0')}`;
  return (neg ? '-' : '') + s;
}
export function parseValue(cell) {
  const c = cell.trim();
  if (c === 'unset') return null;
  if (/^-?\d+$/.test(c)) return new Num(Number(c), true);
  if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(c)) return new Num(Number(c), false);
  return c;
}
function dump(v, ind = '') {
  if (v === null) return 'null';
  if (v instanceof Num) return v.isInt ? String(v.n) : pyFloat(v.n);
  if (typeof v === 'string') return JSON.stringify(v);
  const next = `${ind} `;
  const body = Object.entries(v).map(([k, x]) => `${next}${JSON.stringify(k)}: ${dump(x, next)}`);
  return body.length ? `{\n${body.join(',\n')}\n${ind}}` : '{}';
}
const plain = (v) => (v instanceof Num ? v.n : v);

export function keysFromAc(text) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith('| Key | Value | Unit | Bound | Source |'));
  if (start < 0) fail(G, 'key table header not found');
  const opens = {};
  for (const l of lines) {
    const m = l.match(/^- Open (S\d\d\.Q\d+)/);
    if (m) for (const k of l.matchAll(/`([a-z_][a-z_.0-9]*)`/g)) (opens[k[1]] ??= []).push(m[1]);
  }
  const out = {};
  for (const l of lines.slice(start + 2)) {
    if (!l.startsWith('|')) break;
    const cells = l.trim().replace(/^\||\|$/g, '').split('|').map((x) => x.trim());
    if (cells.length !== 5) fail(G, `row with ${cells.length} cells: ${l.slice(0, 60)}`);
    const key = cells[0].replace(/^`|`$/g, '');
    const e = { value: parseValue(cells[1]), unit: cells[2], bound: cells[3], source: cells[4] };
    if (e.value === null) e.open = (opens[key] ?? []).join(', ') || (cells[4].includes('Open item') ? 'Kai (Open item)' : 'measured by G28');
    out[key] = e;
  }
  return out;
}

const text = (keys) => `${dump({ made_from: MADE, keys })}\n`;
const argv = process.argv.slice(2);
if (argv.includes('--help')) { console.log('usage: node params-from-ac.mjs <AC.md> <params.json> --write|--check | <AC.md> --expect <prefix> [--got N]; exit 0 pass, 1 FAIL G2 <reason>'); process.exit(0); }
const take = (k) => { const i = argv.indexOf(k); if (i < 0) return undefined; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const expect = take('--expect'), got = take('--got');
const write = argv.includes('--write'), check = argv.includes('--check');
const [acPath, paramsPath] = argv.filter((x) => !x.startsWith('--'));
if (!acPath || (expect === undefined && (!paramsPath || write === check))) fail(G, 'usage: params-from-ac.mjs <AC.md> <params.json> --write|--check, or <AC.md> --expect <prefix> [--got N]');
if (!fs.existsSync(acPath)) fail(G, `AC file missing: ${acPath}`);
const keys = keysFromAc(fs.readFileSync(acPath, 'utf8'));
const n = Object.keys(keys).length;
if (!n) fail(G, 'the AC holds 0 keys');
const noSource = Object.entries(keys).filter(([, v]) => !v.source).map(([k]) => k);
if (noSource.length) fail(G, `keys without source: ${noSource.join(', ')}`);
if (expect !== undefined) {
  const N = Object.entries(keys).filter(([k, v]) => k.startsWith(expect) && v.value !== null).length;
  if (!N) fail(G, `expected 0 keys under ${expect}: an empty set FAILs`);
  console.log(`expected ${N}${got !== undefined ? `, got ${got}` : ''}`);
  if (got !== undefined && Number(got) !== N) fail(G, `expected ${N}, got ${got}`);
  process.exit(0);
}
if (check) {
  if (!fs.existsSync(paramsPath)) fail(G, `params file missing: ${paramsPath}`);
  const have = JSON.parse(fs.readFileSync(paramsPath, 'utf8')).keys ?? {};
  const bad = [];
  for (const [k, v] of Object.entries(keys)) {
    if (!(k in have)) bad.push(`missing ${k}`);
    else if (JSON.stringify([plain(v.value), v.unit, v.bound, v.source, v.open ?? null]) !== JSON.stringify([have[k].value, have[k].unit, have[k].bound, have[k].source, have[k].open ?? null])) bad.push(`${k} differs from the AC`);
  }
  for (const k of Object.keys(have)) if (!(k in keys)) bad.push(`extra ${k} not in the AC`);
  if (bad.length) { for (const b of bad.slice(0, 40)) console.error(`MISMATCH ${b}`); fail(G, `${bad.length} params keys differ from the AC`); }
  console.log(`PASS G2 ${n} keys equal the AC`);
  process.exit(0);
}
fs.writeFileSync(paramsPath, text(keys));
console.log(`WROTE ${paramsPath}: ${n} keys`);
