#!/usr/bin/env node
// G14 G15 G17 G32 G38 ... (entry gates): deps.json pins an explicit version and sha256 for every input; nothing is "latest"; the file matches its hash; the lane status of the version is legal. Tier 2, static.
// Adapted from the animation turnover check. The allowed finding count is params key layout.s00.k03_deps_pinned.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, context, fail, readJson, paramNum, sha256 } from './_lib.mjs';
import { verdict } from './_t2.mjs';

const USAGE = `usage: node deps-pin.mjs [--film <root>] [--tree <rel>] --gate G14 --version v001 [--need-status wip|review|approved]
Pins come from deps.json ("pins" array: role, path, sha256, optional approval_ref). --need-status makes the lane status of --version equal that state.
Exit 0 and "PASS G<n> ..." on pass; exit 1 and "FAIL G<n> <finding>" on a null or changed hash, a latest or work path, a missing approval file or a wrong status.`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'tree', 'gate', 'version', 'need-status'] }, 'G14', USAGE);
const G = a.gate ?? 'G14';
if (!/^G\d+$/.test(G)) fail('G14', `--gate ${G} is not a gate id`);
if (!a.version) fail(G, 'needs --version');
const c = context(a, G);
const allowed = paramNum(readJson(c.at('params'), G, 'params.json'), 'layout.s00.k03_deps_pinned', G);
const deps = readJson(c.at('deps'), G, 'deps.json');
const pins = deps.pins;
if (!Array.isArray(pins)) fail(G, 'deps.json has no "pins" array');
const bad = [];
for (const p of pins) {
  const at = p.role ?? p.path;
  if (/latest/i.test(JSON.stringify(p)) || /(^|\/)work\//.test(p.path ?? '')) { bad.push(`${at} is on latest or a work path`); continue; }
  if (!p.path) { bad.push(`${at} has no path`); continue; }
  if (!p.sha256) { bad.push(`${at} has no sha256 (${p.status ?? 'unpinned'})`); continue; }
  const abs = path.resolve(c.filmRoot, p.path);
  if (!fs.existsSync(abs)) { bad.push(`${at} file ${p.path} is missing`); continue; }
  if (sha256(fs.readFileSync(abs)) !== p.sha256) bad.push(`${at} sha256 changed (${p.path})`);
  if (p.approval_ref && !fs.existsSync(path.join(c.filmRoot, p.approval_ref))) bad.push(`${at} approval file ${p.approval_ref} is missing`);
}
const status = readJson(c.at('status'), G, 'status.json');
const STATES = ['wip', 'review', 'approved', 'stale'];
if (!STATES.includes(status[a.version])) bad.push(`status.json has no legal state for ${a.version}`);
else if (a['need-status'] && status[a.version] !== a['need-status']) bad.push(`${a.version} is ${status[a.version]}, wants ${a['need-status']}`);
verdict(G, pins.length, bad, allowed, `${a.version} deps pins`);
