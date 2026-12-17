#!/usr/bin/env node
// Path templates of the look lane (AC-look G2, G37, G38). tree.json in the film is the single source.
// node paths.mjs resolve <film-root> <key> name=value ...   -> one path
// node paths.mjs parse   <film-root> <path>                 -> {side, key, vars} or an error
// any command takes --tree <rel> (tree.json relative to the film root; default production/look/tree.json)
// node paths.mjs lint    <film-root>                        -> every file under the film lane matching no template; exit 1 if any
// node paths.mjs strict  <film-root>                        -> FAIL G10 per open variable, bad version folder or file without a template (tree.template.json rules)
// node paths.mjs diff    <film-root> [--template <file>]    -> keys of the film tree missing from / extra to tree.template.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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

export const TEMPLATE_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'tree.template.json');
const OPEN_NAMES = new Set(['file', 'rest', 'name']);
const ENUM_NAMES = ['asset', 'shot', 'material'];
const isOpenPattern = (v) => typeof v === 'string' && /\[\^\/\]|\.\*|\.\+/.test(v);
const pathOf = (t) => (typeof t === 'string' ? t : t.path);
const externalKeys = (tree) => new Set(Array.isArray(tree.external) ? tree.external : Object.keys(tree.external?.templates ?? {}));

function allTemplates(tree) {
  return { ...tree.film.templates, ...tree.core.templates, ...(tree.external?.templates ?? {}) };
}

// every violation of the strict rules, as FAIL G10 lines
export function strict(filmRoot, treeRel = TREE_REL) {
  const tree = loadTree(filmRoot, treeRel);
  const ext = externalKeys(tree);
  const out = [];
  const closedUse = new Set();
  for (const side of ['film', 'core']) for (const [key, t] of Object.entries(tree[side].templates)) if (!ext.has(key)) for (const [, n] of pathOf(t).matchAll(/\{(\w+)\}/g)) closedUse.add(n);
  for (const side of ['film', 'core']) {
    for (const [key, t] of Object.entries(tree[side].templates)) {
      if (ext.has(key)) continue;
      for (const [, name] of pathOf(t).matchAll(/\{(\w+)\}/g)) {
        const pat = tree.variables[name];
        if (pat === undefined) out.push(`FAIL G10 ${key}: unknown variable {${name}}`);
        else if (OPEN_NAMES.has(name) || isOpenPattern(pat)) out.push(`FAIL G10 ${key}: open variable {${name}}`);
        else if (ENUM_NAMES.includes(name) && !Array.isArray(pat)) out.push(`FAIL G10 ${key}: variable {${name}} must be an enum list in this film`);
      }
    }
  }
  for (const key of ext) {
    for (const [, name] of pathOf(allTemplates(tree)[key] ?? '').matchAll(/\{(\w+)\}/g)) {
      const pat = tree.variables[name];
      if (closedUse.has(name)) continue;
      if (typeof pat !== 'string' || isOpenPattern(pat) || !/^\[a-z0-9\]/.test(pat)) out.push(`FAIL G10 ${key}: external variable {${name}} is not a bounded pattern`);
    }
  }
  // version folders: the segment where {version} sits must be v\d{3}; prefixes come from the templates
  const prefixes = new Set();
  for (const t of Object.values(tree.film.templates)) {
    const segs = pathOf(t).split('/');
    const i = segs.indexOf('{version}');
    if (i < 0) continue;
    const heads = segs.slice(0, i).map((x) => { const m = x.match(/^\{(\w+)\}$/); return m ? (Array.isArray(tree.variables[m[1]]) ? tree.variables[m[1]] : tree.variables[m[1]].replace(/^\(|\)$/g, '').split('|')) : [x]; });
    if (heads.every((h) => h.length)) for (const h of heads.reduce((acc, opts) => acc.flatMap((a) => opts.map((o) => [...a, o])), [[]])) prefixes.add(h.join('/'));
  }
  const siblings = new Set(); // literal folders that sit beside the version folders (review/sheets)
  for (const t of Object.values(tree.film.templates)) { const segs = pathOf(t).split('/'); for (const p of prefixes) { const n = p.split('/').length; if (segs.length > n + 1 && segs.slice(0, n).join('/') === p && !/^\{/.test(segs[n])) siblings.add(`${p}/${segs[n]}`); } }
  const versionRe = new RegExp(`^(?:${tree.variables.version})$`);
  const extDirs = [...ext].map((k) => pathOf(allTemplates(tree)[k]).replace(/\{.*$/, '').replace(/[^/]*$/, ''));
  const laneDir = path.join(filmRoot, tree.film.root);
  const walkAll = (dir, acc) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { if (SKIP.has(e.name)) continue; const full = path.join(dir, e.name); acc.push([path.relative(laneDir, full).split(path.sep).join('/'), e.isDirectory()]); if (e.isDirectory()) walkAll(full, acc); } return acc; };
  const badDirs = new Set();
  let files = 0;
  for (const [rel, isDir] of walkAll(laneDir, [])) {
    const segs = rel.split('/');
    const bad = [...prefixes].find((p) => { const n = p === '' ? 0 : p.split('/').length; return segs.length > n && segs.slice(0, n).join('/') === p && !versionRe.test(segs[n]) && !siblings.has(`${p}/${segs[n]}`); });
    if (bad !== undefined) {
      const n = bad === '' ? 0 : bad.split('/').length;
      const dir = segs.slice(0, n + 1).join('/');
      if (!badDirs.has(dir)) { badDirs.add(dir); out.push(`FAIL G10 ${dir}: version folder "${segs[n]}" is not ${tree.variables.version}`); }
      continue;
    }
    if (isDir) continue;
    files++;
    let hit = null;
    try { hit = parse(tree, `${tree.film.root}/${rel}`); } catch { /* no template */ }
    if (hit && hit.side === 'film') continue;
    const ed = extDirs.find((d) => d && rel.startsWith(d));
    out.push(ed ? `FAIL G10 ${rel}: external name does not match its pattern under ${ed}` : `FAIL G10 ${rel}: no template for this file`);
  }
  return { files, violations: out };
}

export function diff(filmRoot, treeRel = TREE_REL, templatePath = TEMPLATE_PATH) {
  const film = allTemplates(loadTree(filmRoot, treeRel));
  const canon = JSON.parse(fs.readFileSync(templatePath, 'utf8'));
  const want = new Set(Object.keys(allTemplates(canon)));
  const have = new Set(Object.keys(film));
  return { missing: [...want].filter((k) => !have.has(k)), extra: [...have].filter((k) => !want.has(k)) };
}

/** a film tree from the canonical template: enums are the film's own lists; the external templates sit in film.templates */
export function buildFilmTree(canon, enums) {
  const variables = { ...canon.variables, ...(canon.external?.variables ?? {}), ...enums };
  const flat = (side) => Object.fromEntries(Object.entries(side.templates).map(([k, t]) => [k, pathOf(t)]));
  const ext = Object.fromEntries(Object.entries(canon.external?.templates ?? {}).map(([k, t]) => [k, pathOf(t)]));
  return { about: canon.about, variables, film: { root: canon.film.root, templates: { ...flat(canon.film), ...ext } }, external: Object.keys(ext), core: { root: canon.core.root, templates: flat(canon.core) } };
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
  if (cmd === 'strict') {
    const { files, violations } = strict(filmRoot, treeRel);
    for (const v of violations) console.log(v);
    console.log(`STRICT ${files} files, ${violations.length} violations`);
    return violations.length ? 1 : 0;
  }
  if (cmd === 'diff') {
    const ti2 = rest.indexOf('--template');
    const { missing, extra } = diff(filmRoot, treeRel, ti2 >= 0 ? rest[ti2 + 1] : TEMPLATE_PATH);
    for (const k of missing) console.log(`MISSING ${k}`);
    for (const k of extra) console.log(`EXTRA ${k}`);
    console.log(`DIFF ${missing.length} missing, ${extra.length} extra`);
    return missing.length ? 1 : 0;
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
