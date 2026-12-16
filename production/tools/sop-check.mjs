#!/usr/bin/env node
// sop-check.mjs <sop-dir> | --lane <name> [--root <repo>] [--fetch] [--out report.json]
// A lane that has not migrated yet (no "## Reframe terms" in README and no "- Reframe term:" line) prints WARN MISSING and exits 0.
// Coverage: every term in the README "## Reframe terms" list must appear in some step's "- Reframe term:" line,
// and every step file (NN-*.md) must have at least one such line. Exit 1 on any miss.
// --fetch: open every "- Source: [..](url) "quote"" and check the quote is on the page (whitespace and case folded).
import fs from 'fs'; import path from 'path';
const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const lane = opt('--lane'), root = opt('--root') || path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const dir = lane ? path.join(root, 'production', lane, 'sop') : args.find((a, i) => !a.startsWith('--') && !['--lane', '--root', '--out'].includes(args[i - 1])), fetchOn = args.includes('--fetch');
const out = opt('--out');
if (!dir) { console.error('usage: sop-check.mjs <sop-dir> [--fetch] [--out file]'); process.exit(2); }
const readme = path.join(dir, 'README.md');
if (!fs.existsSync(readme)) { console.log(`SOP-CHECK FAIL no README.md in ${dir}`); process.exit(1); }
const norm = s => s.toLowerCase().replace(/[\u2018\u2019\u201c\u201d"'`*_]/g, '').replace(/\s+/g, ' ').replace(/ ([,.;:!?)])/g, '$1').replace(/\( /g, '(').trim();
const R = fs.readFileSync(readme, 'utf8'), m = R.match(/^## Reframe terms[^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
const terms = (m ? m[1] : '').split('\n').map(l => l.replace(/^[-*]\s*/, '').trim()).filter(Boolean).map(norm);
const steps = fs.readdirSync(dir).filter(f => /^\d\d-.*\.md$/.test(f)).sort();
if (!steps.length) { console.log('SOP-CHECK FAIL no step files'); process.exit(1); }
const covered = new Set(), noTerm = [], sources = [];
for (const f of steps) {
  const t = fs.readFileSync(path.join(dir, f), 'utf8'); let n = 0;
  for (const l of t.matchAll(/^\s*- Reframe term:\s*(.+)$/gm)) { n++; l[1].split(/[;,]/).map(norm).filter(Boolean).forEach(x => covered.add(x)); }
  if (!n) noTerm.push(f);
  for (const s of t.matchAll(/^\s*- Source:(?!\s*house rule)\s*(.*?)\]\((https?:(?:[^()\s]|\([^()\s]*\))+)\)(.*)$/gm)) { const q = s[3].match(/["“](.+?)["”](?=[\s.;,)]|$)/); sources.push({ step: f, url: s[2], quote: q ? q[1] : null }); }
}
const missing = terms.filter(x => !covered.has(x));

const rep = { steps: steps.length, terms: terms.length, missing, steps_without_term: noTerm, sources: sources.length };
if (fetchOn) {
  const byUrl = new Map(); for (const s of sources) (byUrl.get(s.url) || byUrl.set(s.url, []).get(s.url)).push(s);
  const bad = [];
  for (const [url, list] of byUrl) {
    let page = null;
    try { const r = await fetch(url, { headers: { 'user-agent': 'sop-check' }, signal: AbortSignal.timeout(20000) }); page = r.ok ? norm((await r.text()).replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ')) : null; } catch { page = null; }
    for (const s of list) if (!s.quote || !page || !page.includes(norm(s.quote).replace(/[.…]+$/, ''))) bad.push({ ...s, why: !s.quote ? 'no quote on the line' : page ? 'quote not found' : 'page not opened' });
  }
  rep.sources_bad = bad;
}
if (out) fs.writeFileSync(out, JSON.stringify(rep, null, 1));
const fx = fetchOn ? `, sources ${sources.length}, not confirmed ${rep.sources_bad.length}` : '';
if (!m && !covered.size) { console.log(`SOP-CHECK WARN MISSING ${steps.length} steps: no "## Reframe terms" in README, no "- Reframe term:" lines (lane not migrated)${fx}`); process.exit(0); }
if (!m) { console.log('SOP-CHECK FAIL README has no "## Reframe terms" section'); process.exit(1); }
const fail = missing.length || noTerm.length;
console.log(`SOP-CHECK ${fail ? 'FAIL' : 'PASS'} ${steps.length} steps, ${terms.length} reframe terms, missing ${missing.length}${missing.length ? ' [' + missing.slice(0, 12).join('; ') + ']' : ''}, steps without term ${noTerm.length}${noTerm.length ? ' [' + noTerm.join(', ') + ']' : ''}${fx}`);
process.exit(fail ? 1 : 0);
