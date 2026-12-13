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
// tokens keep the in-name separators (- _ .) so "Some_Place-Name" stays one token; spaces and punctuation split
const tokens = s => s.split(/[^\p{L}\p{N}_.\-]+/u).filter(Boolean);

function approxContains(text, pat, k) { // Sellers: min edit distance of pat to any substring of text <= k
  const m = pat.length; let col = Array.from({ length: m + 1 }, (_, i) => i);
  for (let j = 0; j < text.length; j++) {
    const nxt = [0];
    for (let i = 1; i <= m; i++) nxt[i] = Math.min(col[i] + 1, nxt[i - 1] + 1, col[i - 1] + (pat[i - 1] === text[j] ? 0 : 1));
    if (nxt[m] <= k) return true; col = nxt;
  }
  return col[m] <= k;
}

function termHits(text, terms) {
  const hits = new Set();
  for (const tok of tokens(text)) for (const conf of [false, true]) {
    const t = fold(tok, conf); if (!t) continue;
    for (const term of terms) if (term.length < P.term_fuzzy_min_len ? (conf ? false : t.includes(term)) : approxContains(t, term, 1)) hits.add(term);
  }
  return hits;
}

const shingles = text => {
  const L = text.split('\n').map(l => l.trim()).filter(Boolean), out = [];
  for (let i = 0; i + P.shingle_lines <= L.length; i++) {
    const s = L.slice(i, i + P.shingle_lines).join('\n');
    if (s.length >= P.shingle_min_chars) out.push([i + 1, crypto.createHash('sha1').update(s).digest('hex')]);
  }
  return out;
};

function resolveRefs(root, rel, text, all) {
  const refs = new Set(), dir = path.posix.dirname(rel), set = new Set(all);
  const strs = [...text.matchAll(/(["'`])((?:\.{0,2}\/)?[A-Za-z0-9_.\-\/]+)\1/g)].map(m => m[2]);
  for (const s of strs) for (const cand of [path.posix.normalize(path.posix.join(dir, s)), path.posix.normalize(s)]) {
    if (set.has(cand)) refs.add(cand);
    else if (cand && cand !== '.' && all.some(f => f.startsWith(cand + '/'))) all.filter(f => f.startsWith(cand + '/')).forEach(f => refs.add(f));
  }
  return refs;
}

function analyse(root, oracle, filmDir, budget = {}) {
  const all = walk(root, P.skip_dirs).sort(), text = all.filter(f => !isMedia(f));
  const read = f => fs.readFileSync(path.join(root, f), 'utf8');
  const findings = [];
  // reachability
  const reached = new Set();
  if (!all.includes(P.entry)) findings.push({ tag: 'SHAPE.A10-G2', kind: 'entry-missing', file: P.entry });
  else { const q = [P.entry]; while (q.length) { const f = q.pop(); if (reached.has(f)) continue; reached.add(f); if (!isMedia(f)) for (const r of resolveRefs(root, f, read(f), all)) if (!reached.has(r)) q.push(r); } }
  for (const f of all) if (!reached.has(f)) findings.push({ tag: 'SHAPE.A10-G2', kind: 'unreachable', file: f });
  // unused exports
  const code = text.filter(f => /\.(m?js|cjs)$/.test(f)), src = Object.fromEntries(text.map(f => [f, read(f)]));
  for (const f of code) for (const m of src[f].matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/g))
    if (!text.some(g => g !== f && new RegExp(`\\b${m[1].replace('$', '\\$')}\\b`).test(src[g]))) findings.push({ tag: 'SHAPE.A10-G2', kind: 'unused-export', file: f, name: m[1] });
  // slop: backup or version copies, two tools differing only by a digit
  for (const f of all) if (/\.(pre|bak|orig|old)([-.]|$)|\.v\d+\.(md|json|mjs|js)$|~$/.test(path.posix.basename(f))) findings.push({ tag: 'SHAPE.A10-G2', kind: 'backup-copy', file: f });
  const twins = {}; for (const f of code) (twins[path.posix.dirname(f) + '/' + path.posix.basename(f).replace(/\d+/g, '#')] ||= []).push(f);
  for (const g of Object.values(twins)) if (g.length > 1) findings.push({ tag: 'SHAPE.A10-G2', kind: 'digit-twins', file: g.join(' ') });
  // film terms in text and file names
  const terms = [...new Set(oracle.film_terms.map(t => fold(t, false)))];
  const exempt = f => P.exempt_terms.some(e => (e.endsWith('/') ? f.startsWith(e) : f === e));
  for (const f of all) {
    const hits = termHits(f, terms);
    if (!exempt(f) && !isMedia(f)) for (const h of termHits(src[f], terms)) hits.add(h);
    for (const h of hits) findings.push({ tag: 'SHAPE.A10-G3', kind: 'film-term', file: f, term: h });
  }
  // film walk: shingles and the measured size base
  const film = filmDir ? walk(filmDir, P.film_exclude_dirs).filter(f => !isMedia(f)) : [];
  const filmSet = new Map(); let baseBytes = 0, baseLines = 0;
  for (const f of film) {
    const st = fs.statSync(path.join(filmDir, f)); baseBytes += st.size;
    if (st.size > P.film_text_max_bytes) continue;
    const t = fs.readFileSync(path.join(filmDir, f), 'utf8'); baseLines += t.split('\n').length;
    for (const h of new Set(shingles(t).map(x => x[1]))) filmSet.set(h, (filmSet.get(h) || 0) + 1);
  }
  for (const f of text) if (!exempt(f)) for (const [ln, h] of shingles(src[f])) if (filmSet.get(h) <= P.shingle_max_film_files) { findings.push({ tag: 'SHAPE.shingle', kind: 'shared-shingle', file: f, line: ln }); break; }
  // size budget
  const thr = id => (oracle.thresholds.find(t => t.id === id) || {}).value;
  const pct = budget.pct ?? thr('SIZE'), baseFiles = budget.baseFiles ?? thr('SIZE_BASE_FILES');
  const size = { files: text.length, bytes: text.reduce((a, f) => a + Buffer.byteLength(src[f]), 0), lines: text.reduce((a, f) => a + src[f].split('\n').length, 0) };
  const cap = { files: Math.floor(baseFiles * pct / 100), bytes: Math.floor(baseBytes * pct / 100), lines: Math.floor(baseLines * pct / 100),
    source: `oracle SIZE ${pct} % of SIZE_BASE_FILES ${baseFiles}; bytes and lines: ${pct} % of the film's non-media text measured now (${film.length} files)` };
  for (const k of ['files', 'bytes', 'lines']) if (filmDir && size[k] > cap[k]) findings.push({ tag: 'SHAPE.size', kind: 'over-budget', file: k, value: size[k], cap: cap[k] });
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
  const plants = [
    ['SHAPE.A10-G3', 'confusable rename of a film term', () => fs.writeFileSync(path.join(tmp, 'tools', `x-${conf}.json`), '{}\n')],
    ['SHAPE.A10-G2', 'backup copy', () => fs.writeFileSync(path.join(tmp, 'tools', 'core-shape.pre-x.mjs'), '//\n')],
    ['SHAPE.size', 'over budget', null],
  ];
  let caught = 0;
  for (const [tag, what, plant] of plants) {
    if (plant) plant();
    const r = analyse(tmp, oracle, null, plant ? {} : { pct: 0, baseFiles: 0 });
    const extra = plant ? r.findings.filter(f => f.tag === tag && !base.includes(JSON.stringify(f))) : (r.size.files > 0 ? [1] : []);
    console.log(`SELFTEST ${tag} ${what}: ${extra.length ? 'CAUGHT' : 'MISSED'}`); if (extra.length) caught++;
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
