#!/usr/bin/env node
// G10 tree-keys: every template key a tool, render script, lint or formal check passes to the paths resolver must exist in tree.template.json.
// Fault made impossible: a tool resolves a key the template dropped, and fails only when the film runs it.
// node lint/tree-keys.mjs [--root <look dir>] [--template <tree.template.json>]   -> PASS G10 ... or FAIL G10 <file>:<line> key <k> not in tree.template.json (exit 1)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const root = path.resolve(opt('--root', path.join(HERE, '..')));
const templatePath = path.resolve(opt('--template', path.join(HERE, '..', 'tree.template.json')));
const DIRS = ['tools', 'render', 'lint', 'formal'];

const canon = JSON.parse(fs.readFileSync(templatePath, 'utf8'));
const known = new Set([...Object.keys(canon.film.templates), ...Object.keys(canon.core.templates), ...Object.keys(canon.external?.templates ?? {})]);

// call shapes of the resolver: c.at('key'), need(c, 'key'), resolve(tree, 'key'), resolveTemplate(tree, 'key'),
// and the entry-exit step table helpers f('key'), d('key'), perShot('key'), { type: 'A', key: 'key' }
const GENERAL = [/\bat\(\s*(['"`])(\w+)\1/g, /\bneed\(\s*\w+(?:\.\w+)*\s*,\s*(['"`])(\w+)\1/g, /\bresolve(?:Template)?\(\s*\w+\s*,\s*(['"`])(\w+)\1/g];
const STEP_TABLE = [/(?<![\w.])(?:f|d|perShot)\(\s*(['"`])(\w+)\1/g, /\btype:\s*'[A-Za-z]'\s*,\s*key:\s*(['"`])(\w+)\1/g];

const files = (dir, out = []) => {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) files(p, out);
    else if (/\.(mjs|js)$/.test(e.name)) out.push(p);
  }
  return out;
};

const bad = [];
let keys = 0, scanned = 0;
for (const d of DIRS) for (const f of files(path.join(root, d))) {
  if (path.resolve(f) === fileURLToPath(import.meta.url)) continue;
  scanned++;
  const src = fs.readFileSync(f, 'utf8');
  const rules = /perShot\s*=/.test(src) ? [...GENERAL, ...STEP_TABLE] : GENERAL;
  src.split('\n').forEach((line, i) => {
    if (/^\s*(\/\/|\*)/.test(line)) return;
    for (const re of rules) for (const m of line.matchAll(re)) {
      keys++;
      if (!known.has(m[2])) bad.push(`FAIL G10 ${path.relative(root, f)}:${i + 1} key ${m[2]} not in tree.template.json`);
    }
  });
}
if (bad.length) { console.log(bad.join('\n')); process.exit(1); }
console.log(`PASS G10 tree-keys: ${keys} key uses in ${scanned} files, 0 not in tree.template.json`);
