#!/usr/bin/env node
// One path resolver of the layout lane (AC-layout G1, G14, G25, G27). The film's layout tree.json is the single source; the film root is LEMO_FILM or an argument.
// node paths.mjs resolve [--film <root>] [--tree <rel>] <key> name=value ...  -> one path
// node paths.mjs parse   [--film <root>] [--tree <rel>] <path>                -> {side, key, vars} or FAIL
// node paths.mjs deps    [--film <root>] [--tree <rel>] [--deps <rel>]        -> every path of deps.json exists, is not empty, stays inside the film and matches its sha256 pin; prints "scanned N"
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const TREE_REL = 'production/layout/tree.json';
export const DEPS_REL = 'production/layout/deps.json';

export function filmRootOf(arg) {
  const r = arg ?? process.env.LEMO_FILM;
  if (!r) throw new Error('no film root: pass --film or set LEMO_FILM');
  return path.resolve(r);
}

const tplPath = (t) => (typeof t === 'string' ? t : t.path);

export function normalizeTree(tree) {
  const out = { ...tree, variables: { ...tree.variables } };
  for (const side of ['film', 'core']) if (tree[side]) out[side] = { ...tree[side], templates: Object.fromEntries(Object.entries(tree[side].templates).map(([k, t]) => [k, tplPath(t)])) };
  return out;
}

export function loadTree(filmRoot, treeRel = TREE_REL) {
  return normalizeTree(JSON.parse(fs.readFileSync(path.join(filmRoot, treeRel ?? TREE_REL), 'utf8')));
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function varPattern(tree, name) {
  const v = tree.variables[name];
  if (v === undefined) throw new Error(`unknown var {${name}}`);
  return Array.isArray(v) ? v.map(esc).join('|') : v;
}

function templateOf(tree, key) {
  for (const side of ['film', 'core']) {
    const t = tree[side]?.templates[key];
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
    if (!m) return esc(part);
    names.push(m[1]);
    return `(${varPattern(tree, m[1]).replace(/\((?!\?)/g, '(?:')})`;
  }).join('');
  return { re: new RegExp(`^${body}$`), names };
}

export function parse(tree, p) {
  const rel = p.replace(/\\/g, '/').replace(/^\.\//, '');
  for (const side of ['film', 'core']) {
    if (!tree[side]) continue;
    const { root, templates } = tree[side];
    if (!rel.startsWith(`${root}/`)) continue;
    const inner = rel.slice(root.length + 1);
    for (const [key, template] of Object.entries(templates)) {
      let rx;
      try { rx = templateRegex(tree, template); } catch { continue; }
      const m = inner.match(rx.re);
      if (m) return { side, key, vars: Object.fromEntries(rx.names.map((n, i) => [n, m[i + 1]])) };
    }
  }
  throw new Error(`no template matches ${p}`);
}

// deps.json is { "pins": [{ role, path, sha256? }] } (the film's file), or { "<name>": "<path>" } / { "inputs": {...} } (path-only). Returns [{ name, path, sha256|null }].
export function readDeps(filmRoot, depsRel = DEPS_REL) {
  const d = JSON.parse(fs.readFileSync(path.join(filmRoot, depsRel), 'utf8'));
  if (Array.isArray(d.pins)) return { pins: d.pins.map((p) => ({ name: p.role ?? p.path, path: p.path, sha256: p.sha256 ?? null })) };
  return { pins: Object.entries(d.inputs ?? d).map(([name, rel]) => ({ name, path: rel, sha256: null })) };
}

// Every dep path must exist inside the film, be non-empty, and match its sha256 pin when it has one. Else FAIL G1.
export function checkDeps(filmRoot, depsRel = DEPS_REL) {
  const out = [];
  let pins;
  try { pins = readDeps(filmRoot, depsRel).pins; } catch (e) { return { scanned: 0, violations: [`cannot read ${depsRel}: ${e.message}`] }; }
  for (const { name, path: rel, sha256 } of pins) {
    if (typeof rel !== 'string') { out.push(`${name}: not a path string`); continue; }
    const abs = path.resolve(filmRoot, rel);
    if (path.isAbsolute(rel) || path.relative(filmRoot, abs).startsWith('..')) { out.push(`${name}: ${rel} leaves the film root`); continue; }
    let st;
    try { st = fs.statSync(abs); } catch { out.push(`${name}: ${rel} does not exist`); continue; }
    if (st.isFile() && st.size === 0) out.push(`${name}: ${rel} is zero bytes`);
    if (sha256 && st.isFile() && crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex') !== sha256) out.push(`${name}: ${rel} sha256 differs from the pin`);
    if (sha256 && !st.isFile()) out.push(`${name}: ${rel} has a sha256 pin but is not a file`);
  }
  return { scanned: pins.length, violations: out };
}

function main(argv) {
  const take = (k) => { const i = argv.indexOf(k); if (i < 0) return undefined; const v = argv[i + 1]; argv.splice(i, 2); return v; };
  if (argv.includes('--help')) { console.log('usage: node paths.mjs resolve|parse|deps [--film <root>] [--tree <rel>] ...; exit 0 pass, 1 FAIL G1 <reason>'); return 0; }
  const film = take('--film'), treeRel = take('--tree'), depsRel = take('--deps');
  const [cmd, ...rest] = argv;
  let filmRoot;
  try { filmRoot = filmRootOf(film); } catch (e) { console.error(`FAIL G1 ${e.message}`); return 1; }
  if (cmd === 'deps') {
    const { scanned, violations } = checkDeps(filmRoot, depsRel);
    if (scanned === 0 && !violations.length) violations.push('scanned 0 inputs');
    for (const v of violations) console.error(`FAIL G1 ${v}`);
    console.log(`scanned ${scanned}`);
    return violations.length ? 1 : 0;
  }
  let tree;
  try { tree = loadTree(filmRoot, treeRel); } catch (e) { console.error(`FAIL G1 ${e.message}`); return 1; }
  try {
    if (cmd === 'resolve') {
      const [key, ...pairs] = rest;
      console.log(resolve(tree, key, Object.fromEntries(pairs.map((s) => [s.slice(0, s.indexOf('=')), s.slice(s.indexOf('=') + 1)]))));
      return 0;
    }
    if (cmd === 'parse') { console.log(JSON.stringify(parse(tree, rest[0]))); return 0; }
  } catch (e) { console.error(`FAIL G1 ${e.message}`); return 1; }
  console.error(`FAIL G1 unknown command ${cmd}`);
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main(process.argv.slice(2)));
