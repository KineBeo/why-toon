#!/usr/bin/env node
// AC-11 G24 PYRAMID. Plant every ledger fault in a temp copy, run the checks cheapest layer first, and record
// the first layer that stops it (measured) against the layer the ledger declares.
// usage: node tools/pyramid.mjs --oracle <oracle.json> --ledger faults.json --out <dir> [--only F01,F02]
//        node tools/pyramid.mjs --oracle <oracle.json> --ledger faults.json --lint [--json]
// exit 0 = every fault caught at its declared layer and every metric green; 1 = red; 2 = bad usage.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validate, schemasFor } from './schema.mjs';
import { filmOf } from './core-shape.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), CORE = path.dirname(HERE);
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const REG = readJson(path.join(HERE, 'pyramid-rows.json'));
const ORDER = REG.layer_order.value, rank = l => ORDER.indexOf(l);
const JUDGE = 'agent judgment';

// ---------- ledger lint (static): schema, coverage, mutant files and sizes, residue ----------
const DECISIONS = 'review/decisions.json';
function sourceIds(oracle, filmDir) {
  const dec = readJson(path.join(filmDir, DECISIONS));
  const c = oracle.coverage;
  return [...new Set([...c.decisions, ...Object.keys(dec), ...c.ac_versions, ...c.previs_rounds])];
}
const thr = (oracle, id) => { const t = oracle.thresholds.find(x => x.id === id); if (!t) throw new Error('oracle threshold missing: ' + id); return t.value; };
function patchSize(text) { let minus = 0, plus = 0; for (const l of text.split('\n')) { if (l.startsWith('---') || l.startsWith('+++')) continue; if (l[0] === '-') minus++; if (l[0] === '+') plus++; } return Math.max(minus, plus); }

function lint(ledger, oracle, filmDir, coreDir) {
  const out = [];
  for (const s of schemasFor(coreDir, 'faults.json')) for (const e of validate(s.schema, ledger)) out.push({ tag: 'PYRAMID.A9-G25', kind: 'schema', at: e });
  // every decision the coverage counts must carry the owner's words (quote, quotes or per-row G* keys)
  const dec = readJson(path.join(filmDir, DECISIONS));
  for (const s of schemasFor(coreDir, DECISIONS)) for (const e of validate(s.schema, dec)) out.push({ tag: 'PYRAMID.A10-G13', kind: 'decision-without-words', at: e });
  const ids = new Set(ledger.faults.map(f => f.id));
  for (const id of sourceIds(oracle, filmDir)) {
    const c = ledger.coverage[id];
    if (!c) out.push({ tag: 'PYRAMID.A10-G13', kind: 'uncovered', id });
    else if (c.fault && !ids.has(c.fault)) out.push({ tag: 'PYRAMID.A10-G13', kind: 'unknown-fault', id, fault: c.fault });
  }
  const rows = new Set(REG.checks.map(c => c.row).filter(Boolean)), maxLines = thr(oracle, 'MUTANT_LINES');
  for (const f of ledger.faults) {
    if (!rows.has(f.check.row)) out.push({ tag: 'PYRAMID.A9-G25', kind: 'unknown-row', id: f.id, row: f.check.row });
    const m = f.mutant;
    if (m.patch) {
      const p = path.join(coreDir, m.patch);
      if (!fs.existsSync(p)) { out.push({ tag: 'PYRAMID.A9-G25', kind: 'patch-missing', id: f.id }); continue; }
      if (m.kind === 'plant' && patchSize(fs.readFileSync(p, 'utf8')) > maxLines) out.push({ tag: 'PYRAMID.mutant-size', kind: 'too-big', id: f.id });
    }
    if (m.kind === 'none' && f.declared !== JUDGE) out.push({ tag: 'PYRAMID.A9-G25', kind: 'no-mutant', id: f.id });
  }
  const residue = ledger.faults.filter(f => f.declared === JUDGE).length / ledger.faults.length * 100;
  if (residue > thr(oracle, 'RESIDUE')) out.push({ tag: 'PYRAMID.residue', kind: 'residue-over', value: +residue.toFixed(1) });
  return out;
}

// ---------- copies: core is copied whole; the film is a symlink overlay with real copies on the mutated path ----------
function overlayFilm(filmDir, rel) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pyr-film-'));
  const fill = (dst, src) => { for (const n of fs.readdirSync(src)) fs.symlinkSync(path.join(src, n), path.join(dst, n)); };
  fill(tmp, filmDir);
  const parts = rel.split('/'); let dst = tmp, src = filmDir;
  for (let i = 0; i < parts.length; i++) {
    const d = path.join(dst, parts[i]), s = path.join(src, parts[i]), last = i === parts.length - 1;
    if (fs.existsSync(d) || fs.lstatSync(d, { throwIfNoEntry: false })) fs.unlinkSync(d);
    if (last) { if (fs.existsSync(s)) fs.copyFileSync(s, d); }
    else { fs.mkdirSync(d); if (fs.existsSync(s)) fill(d, s); }
    dst = d; src = s;
  }
  return tmp;
}
function copyCore(coreDir) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pyr-core-'));
  fs.cpSync(coreDir, tmp, { recursive: true, filter: s => path.basename(s) !== '.git' && !s.split(path.sep).includes('node_modules') });
  return tmp;
}

// unified diff applier: hunks are matched by content (line numbers are hints), trailing newline differences ignored
function applyPatch(root, patchText) {
  const files = patchText.split(/^--- /m).slice(1);
  for (const block of files) {
    const lines = block.split('\n'), plusHdr = lines.find(l => l.startsWith('+++ '));
    const rel = plusHdr.slice(4).trim().replace(/^b\//, ''), file = path.join(root, rel);
    const isNew = lines[0].trim() === '/dev/null';
    const raw = isNew || !fs.existsSync(file) ? '' : fs.readFileSync(file, 'utf8'), eol = raw.endsWith('\n');
    let cur = raw === '' ? [] : (eol ? raw.slice(0, -1) : raw).split('\n');
    const hunks = block.split(/^@@[^\n]*@@\n?/m).slice(1);
    for (const h of hunks) {
      const hl = h.split('\n').filter(l => l.length && /^[ +\-]/.test(l) && !l.startsWith('+++') && !l.startsWith('---'));
      const old = hl.filter(l => l[0] !== '+').map(l => l.slice(1)), neu = hl.filter(l => l[0] !== '-').map(l => l.slice(1));
      let at = -1;
      for (let i = 0; i + old.length <= cur.length; i++) if (old.every((l, j) => cur[i + j] === l)) { at = i; break; }
      if (at < 0 && old.length) throw new Error(`patch does not apply to ${rel}`);
      cur = [...cur.slice(0, Math.max(at, 0)), ...neu, ...cur.slice(Math.max(at, 0) + old.length)];
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, cur.join('\n') + (eol || isNew ? '\n' : ''));
  }
}

// ---------- run one check on a (film, core, oracle) triple ----------
function runCheck(c, ctx, rel) {
  if (c.builtin === 'schema') {
    const schemas = rel ? schemasFor(ctx.core, rel.rel) : [];
    if (!schemas.length) return { state: 'SKIP' };
    const base = rel.root === 'core' ? ctx.core : ctx.film;
    let data; try { data = readJson(path.join(base, rel.rel)); } catch (e) { return { state: 'RAN', code: 1, findings: ['unparsable ' + rel.rel] }; }
    const findings = schemas.flatMap(s => validate(s.schema, data).map(e => s.name + ' ' + e));
    return { state: 'RAN', code: findings.length ? 1 : 0, findings };
  }
  if (!fs.existsSync(path.join(ctx.core, c.entry))) return { state: 'NOT_BUILT', why: 'entry ' + c.entry + ' missing' };
  const sub = s => s.replace('{CORE}', ctx.core).replace('{FILM}', ctx.film).replace('{ORACLE}', ctx.oracle).replace('{OUT}', ctx.out || os.tmpdir());
  const t0 = Date.now();
  const r = spawnSync(c.cmd[0], c.cmd.slice(1).map(sub), { encoding: 'utf8', maxBuffer: 64 << 20, timeout: REG.timeout_s.value[c.layer] * 1000,
    env: { ...process.env, FILM: ctx.film, E2E_FILM: ctx.film, E2E_CORE: ctx.core } });
  const ms = Date.now() - t0, stdout = r.stdout || '';
  if (r.error && r.error.code === 'ETIMEDOUT') return { state: 'RAN', code: 124, findings: ['TIMEOUT'], ms };
  if (r.status === 3 || /\bNOT_BUILT\b/.test(stdout)) return { state: 'NOT_BUILT', why: 'check reports NOT_BUILT', ms };
  let findings;
  if (c.json) { try { const j = JSON.parse(stdout); findings = (Array.isArray(j) ? j : j.findings || []).map(f => JSON.stringify(f)); } catch { findings = ['unparsable json output']; } }
  else findings = stdout.split('\n').filter(l => /\bFAIL\b/.test(l)).map(l => l.trim());
  return { state: 'RAN', code: r.status, findings, ms };
}
const differs = (b, m) => (b.code === 0) !== (m.code === 0) || m.findings.some(f => !b.findings.includes(f));

// ---------- the run ----------
function checksFor(fault) {
  const own = REG.checks.filter(c => c.row === fault.check.row && !c.self);
  const glob = REG.checks.filter(c => c.builtin || c.scope === 'all' || (c.scope === 'core' && fault.mutant.root === 'core'));
  return [...new Map([...glob, ...own].map(c => [c.id, c])).values()].sort((a, b) => rank(a.layer) - rank(b.layer));
}

function plantAndRun(fault, ctx0, baseline, patchText) {
  const m = fault.mutant, ctx = { ...ctx0 };
  const tmps = [];
  if (m.root === 'core') { ctx.core = copyCore(ctx0.core); tmps.push(ctx.core); }
  else { ctx.film = overlayFilm(ctx0.film, m.target); tmps.push(ctx.film); ctx.oracle = path.join(ctx.film, path.relative(ctx0.film, ctx0.oracle)); }
  try {
    applyPatch(m.root === 'core' ? ctx.core : ctx.film, patchText);
    const runs = [];
    for (const c of checksFor(fault)) {
      const r = runCheck(c, ctx, { root: m.root, rel: m.target });
      const b = baseline[c.id] || { code: 0, findings: [] };
      if (c.builtin && r.state === 'RAN') { const br = runCheck(c, ctx0, { root: m.root, rel: m.target }); Object.assign(b, br.state === 'RAN' ? br : { code: 0, findings: [] }); }
      const killed = r.state === 'RAN' && differs(b, r);
      runs.push({ check: c.id, layer: c.layer, state: r.state, killed, new_findings: killed ? r.findings.filter(f => !b.findings.includes(f)).slice(0, 5) : [], why: r.why, ms: r.ms });
      if (killed) return { runs, measured: c.layer, status: 'KILLED' };
    }
    const ownNotBuilt = runs.some(r => r.state === 'NOT_BUILT');
    return { runs, measured: null, status: ownNotBuilt ? 'NOT_BUILT' : 'SURVIVED' };
  } catch (e) { return { runs: [], measured: null, status: 'PATCH_ERROR', error: String(e.message || e) }; }
  finally { for (const t of tmps) fs.rmSync(t, { recursive: true, force: true }); }
}

// a mutant the check plants itself (a size overrun cannot be a 3-line patch): killed when the self-test reports every plant caught
function selfTest(fault, ctx) {
  const c = REG.checks.find(x => x.row === fault.check.row && !x.self && !x.builtin);
  if (!c || !fs.existsSync(path.join(ctx.core, c.entry))) return { status: 'NOT_BUILT', measured: null, runs: [] };
  const sub = s => s.replace('{CORE}', ctx.core).replace('{FILM}', ctx.film).replace('{ORACLE}', ctx.oracle);
  const r = spawnSync(fault.mutant.cmd[0], fault.mutant.cmd.slice(1).map(sub), { encoding: 'utf8', timeout: REG.timeout_s.value[c.layer] * 1000 });
  const m = /caught (\d+) of (\d+)/.exec(r.stdout || ''), ok = r.status === 0 && m && m[1] === m[2];
  return { status: ok ? 'KILLED' : 'SURVIVED', measured: ok ? c.layer : null, runs: [{ check: c.id + ' --self-test', layer: c.layer, state: 'RAN', killed: !!ok, new_findings: m ? [m[0]] : [] }] };
}

function main() {
  const oracleFile = arg('--oracle'), ledgerFile = arg('--ledger');
  if (!oracleFile || !ledgerFile) { console.error('usage: pyramid.mjs --oracle <file> --ledger <faults.json> (--out <dir> | --lint [--json])'); process.exit(2); }
  const oracle = readJson(oracleFile), ledger = readJson(ledgerFile), film = filmOf(oracleFile, oracle), coreDir = path.dirname(path.resolve(ledgerFile));
  if (process.argv.includes('--lint')) {
    const f = lint(ledger, oracle, film, coreDir);
    if (process.argv.includes('--json')) console.log(JSON.stringify({ findings: f }));
    else { console.log(`PYRAMID.lint ${f.length ? 'FAIL' : 'PASS'} n=${ledger.faults.length} findings=${f.length}`); for (const x of f) console.log('   ', JSON.stringify(x)); }
    process.exit(f.length ? 1 : 0);
  }
  const out = path.resolve(arg('--out') || '.'); fs.mkdirSync(out, { recursive: true });
  const only = arg('--only') ? new Set(arg('--only').split(',')) : null;
  const ctx = { film, core: coreDir, oracle: path.resolve(oracleFile), out };
  const t0 = Date.now(), log = s => process.stderr.write(s + '\n');
  // baseline of every built check on the unmutated tree
  const baseline = {};
  for (const c of REG.checks.filter(c => !c.builtin && !c.self)) { const r = runCheck(c, ctx, null); if (r.state === 'RAN') baseline[c.id] = r; log(`baseline ${c.id} ${r.state}${r.state === 'RAN' ? ' code ' + r.code + ' findings ' + r.findings.length : ''}`); }
  // no-op control: a byte-identical rewrite of one film file and the whole core copy; nothing may fail
  const control = (() => {
    const kills = [];
    for (const root of ['film', 'core']) {
      const target = root === 'film' ? path.relative(film, path.resolve(oracleFile)) : 'faults.json';
      const res = plantAndRun({ id: 'CONTROL-' + root, check: { row: '-' }, mutant: { root, target } }, ctx, baseline, `--- a/${target}\n+++ b/${target}\n`);
      kills.push(...res.runs.filter(r => r.killed).map(r => root + ':' + r.check));
    }
    return { false_kills: kills.length, which: kills };
  })();
  log(`control false kills ${control.false_kills}`);
  const results = [];
  for (const f of ledger.faults) {
    if (only && !only.has(f.id)) continue;
    const m = f.mutant; let r;
    if (m.kind === 'none') r = { status: 'JUDGMENT', measured: null, runs: [] };
    else if (m.kind === 'self-test') r = selfTest(f, ctx);
    else if (m.kind === 'pending') {
      const built = REG.checks.filter(c => c.row === f.check.row && !c.self && !c.builtin).some(c => fs.existsSync(path.join(coreDir, c.entry)));
      r = { status: built ? 'MUTANT_PENDING' : 'NOT_BUILT', measured: null, runs: [], plan: m.plan };
    } else r = plantAndRun(f, ctx, baseline, fs.readFileSync(path.join(coreDir, m.patch), 'utf8'));
    const rec = { id: f.id, class: f.class, row: f.check.row, tag: f.check.tag, declared: f.declared, caught_then: f.caught_then, mutant: m.kind, ...r };
    rec.match = r.measured != null ? r.measured === f.declared : null;
    results.push(rec); log(`${f.id} ${f.class} ${rec.status} measured=${rec.measured} declared=${f.declared}`);
  }
  // metrics
  const n = results.length, cnt = p => results.filter(p).length, pct = (a, b) => (b ? +(100 * a / b).toFixed(1) : null);
  const ids = sourceIds(oracle, film), covered = ids.filter(id => ledger.coverage[id]);
  const machine = results.filter(r => r.declared !== JUDGE), planted = results.filter(r => ['plant', 'revert-fix', 'self-test'].includes(r.mutant));
  const judged = results.filter(r => r.declared === JUDGE);
  const nowRank = r => (r.measured ? rank(r.measured) : null);
  const moved = results.filter(r => r.measured);
  const metrics = {
    classes: n,
    coverage: { ids: ids.length, covered: covered.length, pct: pct(covered.length, ids.length), to_fault: covered.filter(id => ledger.coverage[id].fault).length, residue: covered.filter(id => ledger.coverage[id].residue).length, uncovered: ids.filter(id => !ledger.coverage[id]) },
    M1_machine_stopped_below_judgment: { stopped: cnt(r => r.declared !== JUDGE && r.status === 'KILLED' && r.measured !== JUDGE), of: machine.length, pct: pct(cnt(r => r.declared !== JUDGE && r.status === 'KILLED'), machine.length) },
    M2_measured_equals_declared: { equal: cnt(r => r.match === true), measured: cnt(r => r.measured != null && r.declared !== JUDGE), drift: results.filter(r => r.match === false).map(r => `${r.id} ${r.declared} -> ${r.measured}`) },
    M3_layer_then_to_now: {
      per_fault: results.map(r => ({ id: r.id, then: r.caught_then, now: r.measured || r.status })),
      mean_rank_then: +(results.reduce((a, r) => a + rank(r.caught_then), 0) / n).toFixed(2),
      mean_rank_now_measured_only: moved.length ? +(moved.reduce((a, r) => a + nowRank(r), 0) / moved.length).toFixed(2) : null,
      mean_rank_then_same_faults: moved.length ? +(moved.reduce((a, r) => a + rank(r.caught_then), 0) / moved.length).toFixed(2) : null,
      rank_scale: ORDER,
    },
    M4_mutants_killed: { killed: cnt(r => r.status === 'KILLED'), planted: planted.length, revert_fix: cnt(r => r.mutant === 'revert-fix'), plant: cnt(r => r.mutant === 'plant'), self_test: cnt(r => r.mutant === 'self-test'), pending: cnt(r => r.mutant === 'pending'), survived: results.filter(r => r.status === 'SURVIVED').map(r => r.id), patch_errors: results.filter(r => r.status === 'PATCH_ERROR').map(r => r.id + ': ' + r.error) },
    M6_judgment_residue: { count: judged.length, pct: pct(judged.length, n), limit_pct: thr(oracle, 'RESIDUE'), ok: pct(judged.length, n) <= thr(oracle, 'RESIDUE'), reasons: ledger.faults.filter(f => f.declared === JUDGE).map(f => ({ id: f.id, class: f.class, why_not_lower: f.why_not_lower })) },
    control,
    status_counts: Object.fromEntries([...new Set(results.map(r => r.status))].map(s => [s, cnt(r => r.status === s)])),
    by_declared_layer: Object.fromEntries(ORDER.map(l => [l, cnt(r => r.declared === l)])),
    by_row: Object.fromEntries([...new Set(results.map(r => r.row))].map(g => [g, cnt(r => r.row === g)])),
    seconds: Math.round((Date.now() - t0) / 1000),
  };
  const green = metrics.coverage.pct === 100 && control.false_kills === 0 && metrics.M4_mutants_killed.killed === planted.length && metrics.M2_measured_equals_declared.drift.length === 0 && metrics.M6_judgment_residue.ok && !results.some(r => ['NOT_BUILT', 'SURVIVED', 'PATCH_ERROR', 'MUTANT_PENDING'].includes(r.status));
  const doc = { tool: 'pyramid.mjs', date: new Date().toISOString(), oracle: path.resolve(oracleFile), ledger: path.resolve(ledgerFile), verdict: green ? 'PASS' : 'FAIL', metrics, results };
  fs.writeFileSync(path.join(out, 'pyramid.json'), JSON.stringify(doc, null, 1) + '\n');
  console.log(`PYRAMID.A10-G13 ${metrics.coverage.pct === 100 ? 'PASS' : 'FAIL'} n=${ids.length} coverage ${metrics.coverage.covered}/${ids.length}`);
  console.log(`PYRAMID.A9-G25 ${metrics.M4_mutants_killed.killed === planted.length ? 'PASS' : 'FAIL'} n=${planted.length} killed ${metrics.M4_mutants_killed.killed}; ${JSON.stringify(metrics.status_counts)}`);
  console.log(`PYRAMID.layer ${metrics.M2_measured_equals_declared.drift.length ? 'FAIL' : 'PASS'} n=${metrics.M2_measured_equals_declared.measured} measured = declared ${metrics.M2_measured_equals_declared.equal}`);
  console.log(`PYRAMID.control ${control.false_kills ? 'FAIL' : 'PASS'} n=2 false kills ${control.false_kills}`);
  console.log(`PYRAMID.residue ${metrics.M6_judgment_residue.ok ? 'PASS' : 'FAIL'} n=${n} judgment ${metrics.M6_judgment_residue.count} (${metrics.M6_judgment_residue.pct} %)`);
  console.log(`${doc.verdict} -> ${path.join(out, 'pyramid.json')}`);
  process.exit(green ? 0 : 1);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) main();
