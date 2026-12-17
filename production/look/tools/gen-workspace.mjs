#!/usr/bin/env node
// Writes production/look/workspace.json from tree.json (AC-look {TREE}, G38).
// node gen-workspace.mjs <film-root>           write
// --tree <rel>: tree.json relative to the film root (default production/look/tree.json); workspace.json goes next to it
// node gen-workspace.mjs <film-root> --check   compare byte for byte; exit 1 if different
import fs from 'node:fs';
import path from 'node:path';
import { loadTree } from './paths.mjs';

const GLOB = { version: 'v[0-9][0-9][0-9]', date: '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]', rest: '**' };

export function generate(tree, treeRel = 'production/look/tree.json') {
  const side = (s) => Object.values(tree[s].templates).map((t) => `${tree[s].root}/${t.replace(/\{(\w+)\}/g, (_, n) => GLOB[n] ?? '*')}`);
  const out = { made_from: `${treeRel} by tools/gen-workspace.mjs; never hand-edit`, film: side('film'), core: side('core') };
  return `${JSON.stringify(out, null, 1)}\n`;
}

let args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) { console.log('usage: node gen-workspace.mjs <film-root> [--tree <rel>] [--check]  (tree default production/look/tree.json; workspace.json written next to it); exit 0 pass, 1 FAIL G10 <reason>'); process.exit(0); }
const ti = args.indexOf('--tree');
const treeRel = ti >= 0 ? args[ti + 1] : 'production/look/tree.json';
if (ti >= 0) args = args.filter((_, i) => i !== ti && i !== ti + 1);
const [filmRoot, flag] = args;
if (!filmRoot || !treeRel) { console.log('FAIL G10 usage: node gen-workspace.mjs <film-root> [--tree <rel>] [--check]'); process.exit(1); }
const target = path.join(filmRoot, path.dirname(treeRel), 'workspace.json');
const text = generate(loadTree(filmRoot, treeRel), treeRel);
if (flag === '--check') {
  const have = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
  const equal = have === text;
  console.log(`WORKSPACE ${equal ? 'equal' : have === null ? 'missing' : 'differs'}: ${target}`);
  if (!equal) console.log('FAIL G10 workspace.json is not what tree.json generates');
  process.exit(equal ? 0 : 1);
}
fs.writeFileSync(target, text);
console.log(`WORKSPACE written: ${target}`);
