#!/usr/bin/env node
// G27: every path in deps.json and every repo path literal the runner reads exists, and each pinned file has the sha256 of its pin. Tier 2, static.
// Prints "checked N"; N = 0 is a FAIL. The allowed finding count is params key layout.t2.path_exists.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, context, fail, readJson, paramNum, sha256, walkFiles } from '../tools/_lib.mjs';

const G = 'G27';
const USAGE = `usage: node path-exists.mjs [--film <root>] [--tree <rel>] [--deps <rel>] [--runner <rel dir>]
Reads deps.json (pins array or inputs object) and the runner folder (tree key runner_v001 by default).
Exit 0 and "PASS G27 checked N" on pass; exit 1 and "FAIL G27 <path> <why>" on a missing, empty or changed file.`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'tree', 'deps', 'runner'] }, G, USAGE);
const c = context(a, G);
const params = readJson(c.at('params'), G, 'params.json');
const allowed = paramNum(params, 'layout.t2.path_exists', G);
const deps = readJson(a.deps ? path.join(c.filmRoot, a.deps) : c.at('deps'), G, 'deps.json');
const bad = [];
let checked = 0;
const inside = (rel) => { const abs = path.resolve(c.filmRoot, rel); return !path.isAbsolute(rel) && !path.relative(c.filmRoot, abs).startsWith('..') ? abs : null; };
const pins = Array.isArray(deps.pins) ? deps.pins : Object.entries(deps.inputs ?? {}).map(([role, p]) => ({ role, path: p }));
for (const p of pins) {
  checked++;
  const abs = typeof p.path === 'string' ? inside(p.path) : null;
  if (!abs) { bad.push(`${p.role ?? p.path} path is missing or leaves the film`); continue; }
  if (!fs.existsSync(abs)) { bad.push(`${p.path} does not exist`); continue; }
  if (!fs.statSync(abs).isFile()) continue;
  if (p.sha256 === undefined || p.sha256 === null) { bad.push(`${p.path} has no sha256 in deps.json`); continue; }
  if (sha256(fs.readFileSync(abs)) !== p.sha256) bad.push(`${p.path} sha256 differs from deps.json`);
}
const runnerDir = a.runner ? path.join(c.filmRoot, a.runner) : c.at('runner_v001', { rest: 'x' }).replace(/\/x$/, '');
const LIT = /['"`]((?:production|preprod)\/[A-Za-z0-9_./-]+\.(?:glb|json|js|mjs|png|jpg|jpeg|mp3|wav|md))['"`]/g;
if (fs.existsSync(runnerDir)) {
  for (const f of walkFiles(runnerDir).filter((x) => /\.(js|mjs|sh|py|html)$/.test(x))) {
    const seen = new Set();
    for (const m of fs.readFileSync(path.join(runnerDir, f), 'utf8').matchAll(LIT)) {
      if (seen.has(m[1])) continue;
      seen.add(m[1]); checked++;
      if (!fs.existsSync(path.join(c.filmRoot, m[1]))) bad.push(`runner ${f} reads ${m[1]}, which does not exist`);
    }
  }
} else bad.push(`runner folder ${path.relative(c.filmRoot, runnerDir)} does not exist`);
console.log(`checked ${checked}`);
if (!checked) fail(G, 'checked 0 paths');
if (bad.length > allowed) {
  for (const b of bad.slice(0, 40)) console.error(`FAIL ${G} ${b}`);
  fail(G, `${bad.length} findings, ${allowed} allowed${bad.length > 40 ? ' (first 40 shown)' : ''}`);
}
console.log(`PASS ${G} checked ${checked}, ${bad.length} findings`);
