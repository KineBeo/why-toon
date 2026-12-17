#!/usr/bin/env node
// G26 (and G1 first stop): lint of lane code for parent imports, absolute home paths and cross-lane strings. Tier 2, static.
// Hits print as file:line; "scanned N" is printed and N = 0 is a FAIL. The allowed hit count is params key layout.t2.no_parent_import.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, context, fail, readJson, paramNum } from '../tools/_lib.mjs';

const G = 'G26';
const USAGE = `usage: node lint-paths.mjs [--film <root>] [--tree <rel>] [--root <dir>]...  (default: core layout folder and the film lane folder)
Refuses code that imports or reads from two or more levels up, uses an absolute home path, the dir-name global, the home-dir call, the working-dir call, a path join with .. parts, or names another lane.
Exit 0 and "PASS G26 scanned N" on pass; exit 1 and "FAIL G26 <file>:<line> <why>" on a hit.`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'tree', 'root'] }, G, USAGE);
const c = context(a, G);
const coreLayout = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const roots = a.root ? [path.resolve(a.root)] : [coreLayout, c.laneDir];
const CODE = /\.(mjs|js|sh|py)$/;
const SKIP = new Set(['node_modules', '.git', 'tests', 'sop', 'acceptance-criteria', 'qc', 'frames']);
const other = (n) => `production/${n}`;
const RULES = [
  [/['"`](\.\.\/){2,}/, 'import or read from two or more levels up'],
  [/['"`]\/(Users|home)\//, 'absolute home path'],
  [/['"`]~\//, 'home path with a tilde'],
  [new RegExp('__dir' + 'name'), 'dir-name global'],
  [new RegExp('home' + 'dir\\b'), 'home-dir call'],
  [new RegExp('process\\.' + 'cwd'), 'working-dir call'],
  [/path\.(join|resolve)\([^)]*['"]\.\.['"]/, 'path join with .. parts'],
  [new RegExp(`${other('anim' + 'ation')}|${other('lo' + 'ok')}`), 'names another lane'],
];

const files = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (SKIP.has(e.name)) continue; const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (CODE.test(e.name)) files.push(f); } };
for (const r of roots) if (fs.existsSync(r)) walk(r);
const hits = [];
for (const f of files) fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => { for (const [re, why] of RULES) if (re.test(line)) hits.push(`${f}:${i + 1} ${why}`); });
const allowed = fs.existsSync(c.at('params')) ? paramNum(readJson(c.at('params'), G, 'params.json'), 'layout.t2.no_parent_import', G) : fail(G, 'params.json missing');
console.log(`scanned ${files.length}`);
if (!files.length) fail(G, 'scanned 0 files');
if (hits.length > allowed) {
  for (const h of hits.slice(0, 40)) console.error(`FAIL ${G} ${h}`);
  fail(G, `${hits.length} hits, ${allowed} allowed${hits.length > 40 ? ' (first 40 shown)' : ''}`);
}
console.log(`PASS ${G} scanned ${files.length}, ${hits.length} hits`);
