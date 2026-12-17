// Shared scanner of the source lints (G222 G223 G224 G228 G233 to G238). Not a gate itself.
// lex(src) blanks comments and regex literals and moves string text aside, keeping every offset, so a rule never reads a comment as code.
// run(cfg) walks production/look of the core worktree and of the film (minus tests/fixtures/, qc/, lint/), applies cfg rules, prints HIT lines, exits 0 or 1.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, context, fail, toolCall } from '../tools/_lib.mjs';

const REGEX_PREV = new Set(['', '(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^']);

export function lex(src) {
  const out = []; const strs = [];
  const n = src.length;
  const blank = (s) => s.replace(/[^\n]/g, ' ');
  let nl = 0, nlAt = 0; // running line counter
  const lineOf = (k) => { for (; nlAt < k; nlAt++) if (src[nlAt] === '\n') nl++; return nl + 1; };
  // code(i, inTemplate): lex code from i; when inTemplate, stop at the unmatched } that closes a ${ ; returns the index of that }
  function code(i, inTemplate) {
    let prev = '', depth = 0;
    while (i < n) {
      const c = src[i], d = src[i + 1];
      if (inTemplate) { if (c === '{') depth++; else if (c === '}') { if (depth === 0) return i; depth--; } }
      if (c === '/' && d === '/') { let j = src.indexOf('\n', i); if (j < 0) j = n; out.push(blank(src.slice(i, j))); i = j; continue; }
      if (c === '/' && d === '*') { let j = src.indexOf('*/', i + 2); j = j < 0 ? n : j + 2; out.push(blank(src.slice(i, j))); i = j; continue; }
      if (c === '"' || c === "'") {
        let j = i + 1;
        while (j < n && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++; }
        strs.push({ text: src.slice(i + 1, j), line: lineOf(i) });
        out.push(c + blank(src.slice(i + 1, j)) + c); i = j + 1; prev = c; continue;
      }
      if (c === '`') { i = template(i); prev = c; continue; }
      if (c === '/' && (REGEX_PREV.has(prev) || /\b(return|typeof|case)\s*$/.test(out.join('').slice(-8)))) {
        let j = i + 1, cls = false;
        while (j < n && src[j] !== '\n' && (cls || src[j] !== '/')) { if (src[j] === '\\') j++; else if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; j++; }
        if (src[j] === '/') { j++; while (/[a-z]/i.test(src[j] ?? '')) j++; out.push(blank(src.slice(i, j))); i = j; prev = ')'; continue; }
      }
      out.push(c);
      if (!/\s/.test(c)) prev = c;
      i++;
    }
    return i;
  }
  // template(i): src[i] is the opening backtick; literal parts become strings, ${ ... } is lexed as code (nested templates included); returns the index after the closing backtick
  function template(i) {
    out.push('`'); let j = i + 1, start = j;
    const flush = (end) => { strs.push({ text: src.slice(start, end), line: lineOf(start) }); out.push(blank(src.slice(start, end))); };
    while (j < n && src[j] !== '`') {
      if (src[j] === '\\') { j += 2; continue; }
      if (src[j] === '$' && src[j + 1] === '{') { flush(j); out.push('${'); j = code(j + 2, true); out.push('}'); j++; start = j; continue; }
      j++;
    }
    flush(Math.min(j, n)); out.push('`');
    return j + 1;
  }
  code(0, false);
  return { code: out.join(''), strs };
}

const SKIP_DIRS = new Set(['.git', 'node_modules', 'qc', 'polyhaven', 'textures', 'fixtures', 'lint', 'sop', 'tester-scratch', 'review', 'frames', 'masks']);
function walk(dir, exts, acc) {
  let ents = [];
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return acc; }
  for (const e of ents) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(f, exts, acc); } else if (exts.includes(path.extname(e.name))) acc.push(f);
  }
  return acc;
}

export function run(cfg) {
  const G = cfg.gate;
  const usage = `usage: node lint/${cfg.name}.mjs [--film <film-root>] [--core <core look dir>] [--files <f1,f2,...>]
${cfg.about}
Scans production/look/**/*.{${cfg.exts.map((e) => e.slice(1)).join(',')}} of the core worktree and of the film (not tests/fixtures/, qc/, lint/); --files scans only those files.
Prints one HIT <file>:<line> <rule> per finding. Exit 0 and "PASS ${G} ..." on 0 hits; exit 1 and "FAIL ${G} <n> hits" otherwise.`;
  const a = parseArgs(process.argv.slice(2), { value: ['film', 'core', 'files'] }, G, usage);
  const here = path.dirname(fileURLToPath(import.meta.url));
  const core = path.resolve(a.core ?? path.join(here, '..'));
  const roots = [core];
  let filmRoot = null;
  if (a.film || !a.files) {
    try { const c = context(a, G); filmRoot = c.filmRoot; roots.push(c.laneDir); } catch { /* context() already exits 1 with the reason */ }
  }
  const files = a.files ? a.files.split(',').map((f) => path.resolve(f)) : [...new Set(roots.flatMap((r) => walk(r, cfg.exts, [])))];
  let hits = 0;
  for (const f of files) {
    const rel = roots.map((r) => path.relative(r, f)).sort((x, y) => x.length - y.length)[0].split(path.sep).join('/');
    if ((cfg.allow ?? []).includes(rel)) continue;
    if (cfg.skipFile?.(rel)) continue;
    let src; try { src = fs.readFileSync(f, 'utf8'); } catch { continue; }
    const push = (line, rule) => { hits++; console.log(`HIT ${path.relative(filmRoot ?? core, f)}:${line} ${rule}`); };
    if (f.endsWith('.json')) {
      let obj; try { obj = JSON.parse(src); } catch { continue; }
      cfg.json?.(rel, obj, push);
    } else {
      const { code, strs } = lex(src);
      const lines = src.split('\n');
      const lineAt = (idx) => code.slice(0, idx).split('\n').length;
      cfg.code?.(rel, { code, strs, lines, lineAt, src }, push);
    }
  }
  toolCall(cfg.name, process.argv.slice(2));
  if (hits) fail(G, `${hits} hits in ${files.length} files`);
  console.log(`PASS ${G} ${files.length} files scanned, 0 hits`);
}

// every match of re in code, reported with its line
export function eachMatch(code, re, lineAt, fn) {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
  for (let m; (m = g.exec(code));) fn(m, lineAt(m.index));
}
export function walkJson(v, fn, keyPath = []) {
  if (Array.isArray(v)) v.forEach((x, i) => walkJson(x, fn, [...keyPath, i]));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { fn(k, x, [...keyPath, k], v); walkJson(x, fn, [...keyPath, k]); }
}
