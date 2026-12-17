#!/usr/bin/env node
// G12: writes workspace.json from the lane tree.json and checks the files of the lane against it. Tier 2, static.
// Look's generator is not imported: it lives in the look lane (the G26 lint refuses a lane that names another) and it runs on import; this is the same glob rule as a function.
// workspace.json = every template of the film and core side as a glob (version -> v[0-9][0-9][0-9], date -> digits, other variables -> * or **).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs, context, fail } from './_lib.mjs';

const G = 'G12';
const USAGE = `usage: node gen-workspace.mjs [--film <root>] [--tree <rel>] [--check] [--files]
(no flag) writes workspace.json next to tree.json. --check compares it byte for byte with what tree.json generates.
--files also checks the files of the lane folder: each file must match a workspace glob, 0 empty folders, 0 backup or copy names.
Exit 0 and "PASS G12 ..." on pass; exit 1 and "FAIL G12 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'tree'], bool: ['check', 'files'] }, G, USAGE);
const c = context(a, G);
const GLOB = { version: 'v[0-9][0-9][0-9]', date: '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]', rest: '**' };
const treeRel = a.tree ?? 'production/layout/tree.json';
export const side = (tree, s) => Object.values(tree[s].templates).map((t) => `${tree[s].root}/${t.replace(/\{(\w+)\}/g, (_, n) => GLOB[n] ?? '*')}`);
export const generate = (tree, rel) => `${JSON.stringify({ made_from: `${rel} by tools/gen-workspace.mjs; never hand-edit`, film: side(tree, 'film'), core: side(tree, 'core') }, null, 1)}\n`;
const target = c.at('workspace');
const text = generate(c.tree, treeRel.replace(/^production\/layout\//, '').replace(/^/, 'production/layout/'));
if (!a.check && !a.files) {
  fs.writeFileSync(target, text);
  console.log(`PASS ${G} workspace.json written: ${target}`);
  process.exit(0);
}
const have = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
if (have !== text) fail(G, `workspace.json ${have === null ? 'is missing' : 'differs from what tree.json generates'}`);
if (a.files) {
  const ws = JSON.parse(have);
  const re = (g) => new RegExp(`^${g.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*')}$`);
  const globs = ws.film.map(re);
  const lane = path.relative(c.filmRoot, c.laneDir);
  const listed = spawnSync('git', ['-C', c.filmRoot, 'ls-files', '--cached', '--others', '--exclude-standard', '--', lane], { encoding: 'utf8' });
  if (listed.status !== 0) fail(G, `git ls-files failed: ${listed.stderr.trim()}`);
  const files = listed.stdout.split('\n').filter(Boolean);
  const bad = files.filter((f) => !globs.some((g) => g.test(f))).map((f) => `${f} is outside the workspace globs`);
  for (const f of files) if (/(^|\/)(\.DS_Store|[^/]*~|[^/]*\.(bak|tmp|orig)|[^/]*\bcopy\b[^/]*)$/i.test(f)) bad.push(`${f} has a backup or copy name`);
  const empties = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (fs.readdirSync(path.join(d, e.name)).length ? empties(path.join(d, e.name)) : [path.join(d, e.name)]) : []));
  for (const e of empties(c.laneDir)) bad.push(`${path.relative(c.filmRoot, e)} is an empty folder`);
  console.log(`checked ${files.length}`);
  if (!files.length) fail(G, 'checked 0 files');
  if (bad.length) { for (const b of bad.slice(0, 40)) console.error(`FAIL ${G} ${b}`); fail(G, `${bad.length} findings`); }
  console.log(`PASS ${G} workspace.json equal, ${files.length} lane files inside the globs`);
} else console.log(`PASS ${G} workspace.json equals what tree.json generates`);
