#!/usr/bin/env node
// Path templates of the look lane (AC-look G2, G37, G38). tree.json in the film is the single source.
// node paths.mjs resolve <film-root> <key> name=value ...   -> one path
// node paths.mjs parse   <film-root> <path>                 -> {side, key, vars} or an error
// any command takes --tree <rel> (tree.json relative to the film root; default production/look/tree.json)
// node paths.mjs lint    <film-root>                        -> every file under the film lane matching no template; exit 1 if any
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const TREE_REL = 'production/look/tree.json';
const SKIP = new Set(['.git', '.DS_Store']);

export function loadTree(filmRoot, treeRel = TREE_REL) {
  return JSON.parse(fs.readFileSync(path.join(filmRoot, treeRel), 'utf8'));
}

function varPattern(tree, name) {
  const v = tree.variables[name];
  if (v === undefined) throw new Error(`unknown var {${name}}`);
  return Array.isArray(v) ? v.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') : v;
}

function templateOf(tree, key) {
  for (const side of ['film', 'core']) {
    const t = tree[side].templates[key];
    if (t !== undefined) return { side, root: tree[side].root, template: t };
  }
  throw new Error(`unknown template key ${key}`);
}

export function resolve(tree, key, vars) {
  const { root, template } = templateOf(tree, key);
  const rel = template.replace(/\{(\w+)\}/g, (_, name) => {
    const value = vars[name];
    if (value === undefined || value === '') throw new Error(`template ${key} needs {${name}}`);
    if (!new RegExp(`^(?:${varPattern(tree, name)})$`).test(value)) throw new Error(`{${name}} = ${value} does not match ${varPattern(tree, name)}`);
    return value;
  });
  return `${root}/${rel}`;
}

function templateRegex(tree, template) {
  const names = [];
  const body = template.split(/(\{\w+\})/).map((part) => {
    const m = part.match(/^\{(\w+)\}$/);
    if (!m) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    names.push(m[1]);
    return `(${varPattern(tree, m[1]).replace(/\((?!\?)/g, '(?:')})`;
  }).join('');
  return { re: new RegExp(`^${body}$`), names };
}

export function parse(tree, p) {
  const rel = p.replace(/\\/g, '/').replace(/^\.\//, '');
  for (const side of ['film', 'core']) {
    const { root, templates } = tree[side];
    const idx = rel.indexOf(`${root}/`);
    if (idx !== 0 && !(idx > 0 && rel[idx - 1] === '/')) continue;
    const inner = rel.slice(idx + root.length + 1);
    for (const [key, template] of Object.entries(templates)) {
      const { re, names } = templateRegex(tree, template);
      const m = inner.match(re);
      if (m) return { side, key, vars: Object.fromEntries(names.map((n, i) => [n, m[i + 1]])) };
    }
  }
  throw new Error(`no template matches ${p}`);
}

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === '.git') continue; // the lane's own history is not lane content
    if (SKIP.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

export function lint(filmRoot, treeRel = TREE_REL) {
  const tree = loadTree(filmRoot, treeRel);
  const laneDir = path.join(filmRoot, tree.film.root);
  const files = walk(laneDir, []).map((f) => path.relative(filmRoot, f).split(path.sep).join('/'));
  const unmatched = files.filter((f) => {
    try { return parse(tree, f).side !== 'film'; } catch { return true; }
  });
  return { files: files.length, unmatched };
}

function main(argv) {
  if (argv.includes('--help') || argv.includes('-h')) { console.log('usage: node paths.mjs resolve|parse|lint <film-root> [--tree <rel>] ...  (tree default production/look/tree.json); exit 0 pass, 1 FAIL G10 <reason>'); return 0; }
  const ti = argv.indexOf('--tree');
  let treeRel = TREE_REL;
  if (ti >= 0) { treeRel = argv[ti + 1]; argv = argv.filter((_, i) => i !== ti && i !== ti + 1); if (!treeRel) { console.log('FAIL G10 --tree needs a path'); return 1; } }
  const [cmd, filmRoot, ...rest] = argv;
  if (!cmd || !filmRoot) { console.log('FAIL G10 usage: node paths.mjs resolve|parse|lint <film-root> ...'); return 1; }
  let tree;
  try { tree = loadTree(filmRoot, treeRel); } catch (e) { console.log(`FAIL G10 ${e.message}`); return 1; }
  if (cmd === 'resolve') {
    const [key, ...pairs] = rest;
    const vars = Object.fromEntries(pairs.map((s) => [s.slice(0, s.indexOf('=')), s.slice(s.indexOf('=') + 1)]));
    try { console.log(resolve(tree, key, vars)); return 0; } catch (e) { console.log(`FAIL G10 ${e.message}`); return 1; }
  }
  if (cmd === 'parse') {
    try { console.log(JSON.stringify(parse(tree, rest[0]))); return 0; } catch (e) { console.log(`FAIL G10 ${e.message}`); return 1; }
  }
  if (cmd === 'lint') {
    const { files, unmatched } = lint(filmRoot, treeRel);
    for (const f of unmatched) console.log(`UNMATCHED ${f}`);
    if (unmatched.length) console.log(`FAIL G10 ${unmatched.length} files match no template`);
    console.log(`LINT ${files} files, ${unmatched.length} unmatched`);
    return unmatched.length ? 1 : 0;
  }
  console.log(`FAIL G10 unknown command ${cmd}`);
  return 1;
}

// imported (process.argv[1] unset under node -e or a REPL, or another script): never run main; run directly: main's usage error for a missing argument
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main(process.argv.slice(2)));
