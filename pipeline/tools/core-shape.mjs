#!/usr/bin/env node
// AC-11 G4 CORE-SHAPE. Core holds only what the runner reaches, with no film-only text, inside the size budget.
// usage: node tools/core-shape.mjs --oracle <oracle.json> [--root <core dir>] [--json] [--self-test]
// exit 0 = every assert passes, 1 = a finding, 2 = bad usage.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const P = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(path.join(HERE, 'core-shape.params.json'), 'utf8')))
  .filter(([k]) => k !== 'note').map(([k, v]) => [k, v.value]));

export function filmOf(oracleFile, oracle) {
  for (let d = path.dirname(path.resolve(oracleFile)); d !== path.dirname(d); d = path.dirname(d))
    if (fs.existsSync(path.join(d, oracle.lock.path))) return d;
  throw new Error('film root not found above the oracle (lock.path ' + oracle.lock.path + ')');
}

const isMedia = f => P.media_ext.includes(path.extname(f).slice(1).toLowerCase());
function walk(dir, skip, out = [], base = dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!skip.includes(e.name)) walk(p, skip, out, base); }
    else if (e.isFile() && !skip.includes(e.name)) out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

// Confusables: digits and Cyrillic/Greek look-alikes fold to the Latin letter they imitate.
const CONF = { '0': 'o', '1': 'l', '3': 'e', '4': 'a', '5': 's', '7': 't', 'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c',
  'у': 'y', 'х': 'x', 'і': 'i', 'ј': 'j', 'һ': 'h', 'ο': 'o', 'α': 'a', 'ε': 'e', 'ι': 'i', 'κ': 'k', 'ν': 'v', 'ρ': 'p' };
const fold = (s, conf) => [...s.normalize('NFKD').toLowerCase()].map(c => (conf && CONF[c]) || c).join('').replace(/[^a-z0-9]/g, '');
// tokens keep the in-name separators (- _ .) so "Some_Place-Name" stays one token; spaces and punctuation split.
// A token's parts split at - _ . and at camelCase; a term matches a run of whole parts, never the inside of a word.
const tokens = s => s.split(/[^\p{L}\p{N}_.\-]+/u).filter(Boolean);
const parts = tok => tok.replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2').split(/[\s_.\-]+/u).filter(Boolean);
function runs(tok) { const p = parts(tok), out = []; for (let i = 0; i < p.length; i++) for (let j = i + 1; j <= p.length; j++) out.push(p.slice(i, j).join('')); return out; }

function lev1(a, b) { // edit distance of a and b is at most 1
  if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

// exact match of a whole run for every term; edit distance 1 only for terms of P.term_fuzzy_min_len letters or more
function termHits(text, terms) {
  const hits = new Set();
  for (const tok of new Set(tokens(text))) for (const run of runs(tok)) for (const conf of [false, true]) {
    const t = fold(run, conf); if (!t) continue;
    for (const term of terms) {
      const want = conf ? fold(term, true) : term;
      if (t === want || (want.length >= P.term_fuzzy_min_len && t.length >= P.term_fuzzy_min_len && lev1(t, want))) hits.add(term);
    }
  }
  return hits;
}

const IGNORE = new RegExp(P.shingle_ignore_line);
const shingles = text => {
  const L = text.split('\n').map(l => l.trim()).filter(l => l && !IGNORE.test(l)), out = [];
  for (let i = 0; i + P.shingle_lines <= L.length; i++) {
    const s = L.slice(i, i + P.shingle_lines).join('\n');
    if (s.length >= P.shingle_min_chars) out.push([i + 1, crypto.createHash('sha1').update(s).digest('hex')]);
  }
  return out;
};

// A file is referenced by a path written anywhere in another reached file (an import, a spawned script, a schema's
// command), resolved against that file's folder and the repo root; a folder is referenced only by a quoted string that
// contains a "/" or is an argument of path.join/resolve, and then every file under it counts as reached.
function resolveRefs(root, rel, text, all) {
  const refs = new Set(), dir = path.posix.dirname(rel), set = new Set(all);
  const cands = s => [path.posix.normalize(path.posix.join(dir, s)), path.posix.normalize(s.replace(/^\/+/, ''))];
  // a python file's "import m" / "from m import" names the sibling m.py
  if (rel.endsWith('.py')) for (const m of text.matchAll(/^\s*(?:from\s+([A-Za-z_][A-Za-z0-9_]*)\s+import|import\s+([A-Za-z_][A-Za-z0-9_]*))/gm)) { const c = path.posix.join(dir, (m[1] || m[2]) + '.py'); if (set.has(c)) refs.add(c); }
  // a shell path "$M/build/x.py" or "${M}/x.py" names x relative to a folder variable: the variable is dropped, not read as a folder "M"
  for (const m of text.matchAll(/(\$\{?[A-Za-z_][A-Za-z0-9_]*\}?)?([A-Za-z0-9_.\-\/]*[A-Za-z0-9_\-]\.[A-Za-z0-9]+)/g)) for (const c of cands(m[2])) if (set.has(c)) refs.add(c);
  const dirs = [...text.matchAll(/(["'`])((?:\.{0,2}\/)?[A-Za-z0-9_.\-\/]+)\1/g)].map(m => m[2]).filter(s => s.includes('/'));
  for (const m of text.matchAll(/path(?:\.posix)?\.(?:join|resolve)\(([^)]*)\)/g)) for (const q of m[1].matchAll(/(["'`])([A-Za-z0-9_.\-\/]+)\1/g)) dirs.push(q[2]);
  // a folder must be named, not reached by dots alone ('..' from tools/lib is tools/, which would reach every tool)
  for (const s of dirs.filter(s => /[A-Za-z0-9_]/.test(s))) for (const c of cands(s.replace(/\/+$/, ''))) if (c && c !== '.' && !c.startsWith('..') && !set.has(c)) all.filter(f => f.startsWith(c + '/')).forEach(f => refs.add(f));
  return refs;
}

// What a reached file can make reachable: code follows every path it writes; a JSON file only the strings under the
// keys that name something run or read (P.ref_keys: commands, entries, patches); docs and patches follow nothing,
// so a ledger that names a planted file's path does not make that file reachable.
function refText(f, read) {
  if (P.code_ext.includes(path.extname(f).slice(1))) return read(f);
  if (!f.endsWith('.json')) return '';
  const out = [], walkJ = (v, on) => { if (typeof v === 'string') { if (on) out.push(JSON.stringify(v)); }
    else if (Array.isArray(v)) v.forEach(x => walkJ(x, on)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walkJ(x, on || P.ref_keys.includes(k)); };
  try { walkJ(JSON.parse(read(f)), false); } catch { return ''; }
  return out.join('\n');
}

function analyse(root, oracle, filmDir, budget = {}) {
  const all = walk(root, P.skip_dirs).sort(), text = all.filter(f => !isMedia(f));
  const read = f => fs.readFileSync(path.join(root, f), 'utf8');
  const findings = [];
  // reachability
  const reached = new Set();
  if (!all.includes(P.entry)) findings.push({ tag: 'SHAPE.A10-G2', kind: 'entry-missing', file: P.entry });
  else { const q = [P.entry]; while (q.length) { const f = q.pop(); if (reached.has(f)) continue; reached.add(f); const t = refText(f, read); if (t) for (const r of resolveRefs(root, f, t, all)) if (!reached.has(r)) q.push(r); } }
  for (const f of all) if (!reached.has(f)) findings.push({ tag: 'SHAPE.A10-G2', kind: 'unreachable', file: f });
  // unused exports
  const code = text.filter(f => /\.(m?js|cjs)$/.test(f)), src = Object.fromEntries(text.map(f => [f, read(f)]));
  for (const f of code) for (const m of src[f].matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/g))
    if (!text.some(g => g !== f && new RegExp(`\\b${m[1].replace('$', '\\$')}\\b`).test(src[g]))) findings.push({ tag: 'SHAPE.A10-G2', kind: 'unused-export', file: f, name: m[1] });
  // slop: backup or version copies, two tools differing only by a digit
  for (const f of all) if (/\.(pre|bak|orig|old)([-.]|$)|\.v\d+\.(md|json|mjs|js)$|~$/.test(path.posix.basename(f))) findings.push({ tag: 'SHAPE.A10-G2', kind: 'backup-copy', file: f });
  // digit twins: two tools whose names differ only by a digit AND that share a 3-line block (generations of one tool);
  // per-row files (G1.mjs .. G26.mjs) with their own bodies are not twins
  const twins = {}; for (const f of code) (twins[path.posix.dirname(f) + '/' + path.posix.basename(f).replace(/\d+/g, '#')] ||= []).push(f);
  for (const g of Object.values(twins)) if (g.length > 1) {
    const sh = Object.fromEntries(g.map(f => [f, new Set(shingles(read(f)).map(x => x[1]))]));
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++)
      if ([...sh[g[i]]].some(h => sh[g[j]].has(h))) findings.push({ tag: 'SHAPE.A10-G2', kind: 'digit-twins', file: g[i] + ' ' + g[j] });
  }
  // film terms in text and file names
  const terms = [...new Set(oracle.film_terms.map(t => fold(t, false)))];
  const exempt = f => P.exempt_terms.some(e => (e.endsWith('/') ? f.startsWith(e) : f === e));
  for (const f of all) {
    if (exempt(f)) continue; // film data and the fault ledger: listed in core-shape.params.json, open for Kai's signature
    const hits = termHits(f, terms);
    if (!isMedia(f)) for (const h of termHits(src[f], terms)) hits.add(h);
    for (const h of hits) findings.push({ tag: 'SHAPE.A10-G3', kind: 'film-term', file: f, term: h });
  }
  // film walk: shingles and the measured size base
  const film = filmDir ? walk(filmDir, P.film_exclude_dirs).filter(f => !isMedia(f)) : [];
  const filmSet = new Map(), filmAt = new Map(); let baseBytes = budget.base?.bytes ?? 0, baseLines = budget.base?.lines ?? 0;
  for (const f of film) {
    const st = fs.statSync(path.join(filmDir, f)); baseBytes += st.size;
    if (st.size > P.film_text_max_bytes) continue;
    const t = fs.readFileSync(path.join(filmDir, f), 'utf8'); baseLines += t.split('\n').length;
    for (const h of new Set(shingles(t).map(x => x[1]))) { filmSet.set(h, (filmSet.get(h) || 0) + 1); if (!filmAt.has(h)) filmAt.set(h, f); }
  }
  for (const f of text) if (!exempt(f)) for (const [ln, h] of shingles(src[f])) if (filmSet.get(h) <= P.shingle_max_film_files) { findings.push({ tag: 'SHAPE.shingle', kind: 'shared-shingle', file: f, line: ln, film_file: filmAt.get(h) }); break; }
  // size budget
  const thr = id => (oracle.thresholds.find(t => t.id === id) || {}).value;
  const pct = budget.pct ?? thr('SIZE'), baseFiles = budget.baseFiles ?? thr('SIZE_BASE_FILES');
  const size = { files: text.length, bytes: text.reduce((a, f) => a + Buffer.byteLength(src[f]), 0), lines: text.reduce((a, f) => a + src[f].split('\n').length, 0) };
  const cap = { files: Math.floor(baseFiles * pct / 100), bytes: Math.floor(baseBytes * pct / 100), lines: Math.floor(baseLines * pct / 100),
    source: budget.base ? `self-test stub base ${JSON.stringify(budget.base)} at ${pct} %` : `oracle SIZE ${pct} % of SIZE_BASE_FILES ${baseFiles}; bytes and lines: ${pct} % of the film's non-media text measured now (${film.length} files)` };
  // the budget is measured against a base: the film walked now, or the self-test's stub base
  for (const k of ['files', 'bytes', 'lines']) if ((filmDir || budget.base) && size[k] > cap[k]) findings.push({ tag: 'SHAPE.size', kind: 'over-budget', file: k, value: size[k], cap: cap[k] });
  return { root, files: all.length, reached: reached.size, film_files: film.length, size, cap, findings };
}

function report(r, asJson) {
  if (asJson) { console.log(JSON.stringify(r, null, 1)); return; }
  const by = t => r.findings.filter(f => f.tag === t);
  for (const t of ['SHAPE.A10-G2', 'SHAPE.A10-G3', 'SHAPE.shingle', 'SHAPE.size']) {
    const f = by(t); console.log(`${t} ${f.length ? 'FAIL' : 'PASS'} n=${r.files} findings=${f.length}`);
    for (const x of f.slice(0, 12)) console.log('   ', x.kind, x.file, x.name || x.term || x.line || (x.value != null ? `${x.value} > ${x.cap}` : ''));
    if (f.length > 12) console.log(`    ... ${f.length - 12} more`);
  }
  console.log(`size files ${r.size.files}/${r.cap.files} bytes ${r.size.bytes}/${r.cap.bytes} lines ${r.size.lines}/${r.cap.lines} (${r.cap.source})`);
}

function selfTest(root, oracle) { // plant one fault per assert in a temp copy; each must add a finding of its tag
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shape-'));
  fs.cpSync(root, tmp, { recursive: true, filter: s => !s.split(path.sep).includes('.git') });
  const base = analyse(tmp, oracle, null).findings.map(f => JSON.stringify(f));
  const t0 = oracle.film_terms.find(t => t.length >= P.term_fuzzy_min_len) || oracle.film_terms[0];
  const conf = t0.replace('e', 'е').replace('o', '0').replace(/^./, c => c.toUpperCase());
  const files = walk(tmp, P.skip_dirs).filter(f => !isMedia(f)).sort(), first = files[0];
  // plant folders come from the tree, never from literals here: a quoted folder in a path.join would reach that folder
  const entryDir = path.dirname(P.entry), codeDir = path.dirname(files.find(f => f.includes('/') && path.dirname(f) !== entryDir && /\.m?js$/.test(f)) || P.entry);
  const plants = [ // [tag, what, plant, expect]: expect 'caught' = a new finding of tag; 'clean' = no new finding at all
    ['ANY', 'no-op control: byte-identical rewrite of ' + first, () => fs.writeFileSync(path.join(tmp, first), fs.readFileSync(path.join(tmp, first))), 'clean'],
    // size (before the plants that add files):  a stub base the tree fits under (control) and one it just overruns; the oracle's own SIZE percent applies
    ['SHAPE.size', 'stub base the tree fits (control)', { stub: 'fits' }, 'clean'],
    ['SHAPE.size', 'over budget against a stub base', { stub: 'over' }, 'caught'],
    ['SHAPE.A10-G2', 'script reached as "$DIR/x.sh" from the entry, its "$DIR/x.py" and the sibling python module it imports (control)', () => {
      fs.appendFileSync(path.join(tmp, P.entry), '\n// sh "$D/x-run.sh"\n'); fs.writeFileSync(path.join(tmp, entryDir, 'x-run.sh'), 'python3 "$H/x-sub.py"\n'); fs.writeFileSync(path.join(tmp, entryDir, 'x-sub.py'), 'from x_mod import *\n'); fs.writeFileSync(path.join(tmp, entryDir, 'x_mod.py'), 'y = 2\n'); }, 'clean'],
    ['SHAPE.A10-G3', 'confusable rename of a film term', () => fs.writeFileSync(path.join(tmp, entryDir, `x-${conf}.json`), '{}\n'), 'caught'],
    ['SHAPE.A10-G2', 'backup copy', () => fs.writeFileSync(path.join(tmp, entryDir, 'core-shape.pre-x.mjs'), '//\n'), 'caught'],
    ['SHAPE.A10-G2', 'unreachable file beside reached code', () => fs.writeFileSync(path.join(tmp, codeDir, 'orphan-x.mjs'), 'export const x = 1;\n'), 'caught'],
  ];
  let caught = 0;
  const pct = (oracle.thresholds.find(t => t.id === 'SIZE') || {}).value, now = analyse(tmp, oracle, null).size;
  const stubBase = k => ({ fits: Object.fromEntries(Object.entries(now).map(([n, v]) => [n, Math.ceil(v * 100 / pct) + 1])),
    over: Object.fromEntries(Object.entries(now).map(([n, v]) => [n, Math.floor((v - 1) * 100 / pct)])) })[k];
  for (const [tag, what, plant, expect] of plants) {
    const stub = plant && plant.stub, budget = stub ? (() => { const b = stubBase(stub); return { pct, baseFiles: b.files, base: b }; })() : {};
    if (typeof plant === 'function') plant();
    const r = analyse(tmp, oracle, null, budget);
    const fresh = r.findings.filter(f => !base.includes(JSON.stringify(f)));
    const ok = expect === 'clean' ? fresh.length === 0 : fresh.some(f => f.tag === tag);
    console.log(`SELFTEST ${tag} ${what}: ${expect === 'clean' ? (ok ? 'CLEAN' : 'FALSE FINDING ' + JSON.stringify(fresh[0])) : ok ? 'CAUGHT' : 'MISSED'}`); if (ok) caught++;
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`SELFTEST caught ${caught} of ${plants.length}`); return caught === plants.length;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const oracleFile = arg('--oracle'); if (!oracleFile) { console.error('usage: core-shape.mjs --oracle <file> [--root dir] [--json] [--self-test]'); process.exit(2); }
  const oracle = JSON.parse(fs.readFileSync(oracleFile, 'utf8')), root = path.resolve(arg('--root', path.join(HERE, '..')));
  if (process.argv.includes('--self-test')) process.exit(selfTest(root, oracle) ? 0 : 1);
  const r = analyse(root, oracle, process.argv.includes('--no-film') ? null : filmOf(oracleFile, oracle));
  report(r, process.argv.includes('--json'));
  process.exit(r.findings.length ? 1 : 0);
}
