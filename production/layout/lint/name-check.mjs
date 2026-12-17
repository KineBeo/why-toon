#!/usr/bin/env node
// G13: every word of a file or folder name is an English word (lint/words-en.txt) or listed in the film's name-allow.json. Tier 2, static.
// Splits on - _ . and camel case; digits and one-letter parts are skipped; a plural, -ed and -ing form counts when its stem is a word.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, context, fail, readJson } from '../tools/_lib.mjs';

const G = 'G13';
const USAGE = `usage: node name-check.mjs [--film <root>] [--tree <rel>] [--root <dir>]...  (default: core layout folder and the film lane folder)
Open folders (acceptance-criteria, qc, frames, the v001 runner) and tests of a runner are not named by us and are skipped.
Exit 0 and "PASS G13 scanned N" on pass; exit 1 and "FAIL G13 <name> <word>" on a name with a word outside the dictionary and the allow list.`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'tree', 'root'] }, G, USAGE);
const c = context(a, G);
const here = path.dirname(fileURLToPath(import.meta.url));
const words = new Set(fs.readFileSync(path.join(here, 'words-en.txt'), 'utf8').split('\n').filter(Boolean));
const allow = new Set(Object.keys(readJson(c.at('name_allow'), G, 'name-allow.json')));
const coreLayout = path.dirname(here);
const roots = a.root ? [path.resolve(a.root)] : [coreLayout, c.laneDir];
const SKIP = new Set(['node_modules', '.git', 'acceptance-criteria', 'qc', 'frames', 'v001']);
const known = (w) => words.has(w) || allow.has(w) || [[/s$/, ''], [/es$/, ''], [/ed$/, ''], [/ed$/, 'e'], [/ing$/, ''], [/ing$/, 'e'], [/ies$/, 'y']].some(([re, r]) => re.test(w) && (words.has(w.replace(re, r)) || allow.has(w.replace(re, r))));
const parts = (name) => name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).map((p) => p.replace(/[0-9]+/g, '')).filter((p) => p.length > 1);
const names = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (SKIP.has(e.name) || e.name.startsWith('.')) continue; names.push(e.name); if (e.isDirectory()) walk(path.join(d, e.name)); } };
for (const r of roots) if (fs.existsSync(r)) walk(r);
const bad = [];
for (const n of new Set(names)) for (const w of parts(n)) if (!known(w)) bad.push(`${n} ${w}`);
console.log(`scanned ${new Set(names).size}`);
if (!names.length) fail(G, 'scanned 0 names');
if (bad.length) {
  for (const b of bad.slice(0, 40)) console.error(`FAIL ${G} ${b} is not an English word and is not in name-allow.json`);
  fail(G, `${bad.length} name parts outside the dictionary and the allow list`);
}
console.log(`PASS ${G} scanned ${new Set(names).size} names, 0 outside the dictionary`);
