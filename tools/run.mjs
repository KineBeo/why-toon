#!/usr/bin/env node
// The one runner of AC-11.
//   node tools/run.mjs <topic> --proxy|--ladder|--final [--report] [--film DIR] [--out DIR]   run the chain of schemas/steps.json
//   node tools/run.mjs check <row> --stage <proxy|ladder|final> [--topic T] [--film DIR] [--out RUN_DIR]   run one row (G1..G26 or its key)
//   node tools/run.mjs --self-test [--out DIR]          G2: planted skip, empty artifact, wrong input hash, old artifact, order
//   node tools/run.mjs report <RUN_DIR> [--topic T]     rewrite andon.json and andon.md from a finished run
// Default film: --film, else $FILM, else the folder above this repo. Default out: <film>/e2e-out/<stage>-<time>. More: README.md.
// Row tools the checks call: tools/core-shape.mjs (G4), tools/pyramid.mjs on faults.json (G24), post/labels.py (G16).
import fs from 'node:fs';
import path from 'node:path';
import { REPO, parseArgs, makeCtx, findRow, ROWS, readJSON, writeJSON, nowISO, sha256, sh, filmDir } from './lib/core.mjs';
import { runChain, verdict } from './lib/chain.mjs';
import { writeAndon } from './lib/andon.mjs';
import { checkInputs } from './lib/inputs.mjs';

const args = parseArgs(process.argv.slice(2));
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-');
const stageOf = a => (a.final ? 'final' : a.ladder ? 'ladder' : a.proxy ? 'proxy' : a.stage || 'proxy');

async function runRow(ctx, id) {
  const row = findRow(id), t0 = nowISO();
  let r;
  try { r = await (await import(path.join(REPO, 'tools/checks', row.id + '.mjs'))).run(ctx); }
  catch (e) { r = { row: row.id, name: row.name, status: 'FAIL', ran: false, measured: 'check crashed', limit: '', samples: { n: 0, expected: null }, asserts: [{ tag: `${row.name}.CRASH`, status: 'FAIL', measured: String(e && e.message || e).slice(0, 300), limit: 'check runs' }], evidence: [], note: String(e && e.stack || e).slice(0, 800) }; }
  Object.assign(r, { stage: ctx.stage, started: t0, ended: nowISO() });
  writeJSON(path.join(ctx.out, 'checks', row.id + '.json'), r);
  console.log(`ROW ${r.row} ${r.name} ${r.status} n=${r.samples?.n}/${r.samples?.expected}`);
  for (const a of r.asserts) console.log(`  [${a.status}] ${a.tag}: ${a.measured} (limit ${a.limit})`);
  if (r.note) console.log(`  note: ${r.note}`);
  return r;
}

const fill = (s, m) => s.replace(/\{([A-Z_]+(?::[a-z]+)?)\}/g, (_, k) => { if (!(k in m)) throw new Error(`no value for {${k}}`); return m[k]; });

async function chain(topic) {
  const stage = stageOf(args), film = filmDir(args.film);
  const out = path.resolve(args.out || path.join(film, 'e2e-out', `${stage}-${stamp()}`));
  fs.mkdirSync(out, { recursive: true });
  const ctx = makeCtx({ film, topic, stage, out });
  const steps = ctx.steps.map(s => ({ ...s, artifact: path.join(out, s.artifact), stepDir: path.join(out, s.id) }));
  const rowsOf = id => ROWS().filter(r => r.step === id).map(r => r.id);
  writeJSON(path.join(out, 'run.json'), { topic: ctx.topic.topic, stage, film, repo: REPO, commit: sh('git', ['-C', REPO, 'rev-parse', 'HEAD']).stdout.trim(), started: nowISO(), argv: process.argv.slice(2) });
  console.log(`RUN ${ctx.topic.topic} stage ${stage} → ${out}`);
  const exec = async step => {
    fs.mkdirSync(step.stepDir, { recursive: true });
    const run = step.run[stage] || step.run;
    if (run.kind === 'rows') {
      const res = []; for (const id of rowsOf(step.id)) res.push(await runRow(ctx, id));
      writeJSON(step.artifact, { step: step.id, rows: res.map(r => ({ row: r.row, status: r.status, ran: r.ran })) });
      const bad = step.freeze ? checkInputs(ctx).filter(i => !i.ok) : [];
      if (bad.length) return { ok: false, note: `refused: ${bad.length} oracle input(s) bad: ${bad.map(i => `${i.path} (${i.bad.join('; ')})`).join(', ').slice(0, 400)}` };
      return { ok: true, note: res.map(r => `${r.row} ${r.status}`).join(', ') };
    }
    if (run.kind === 'copy-locked') {
      const rel = ctx.topic[run.from.replace(/^topic\./, '')], src = ctx.P(rel);
      const locked = (readJSON(ctx.P(ctx.topic.lock)).files || {})[rel];
      if (!locked) return { ok: false, note: `refused: ${rel} has no entry in the lock ${ctx.topic.lock}` };
      fs.copyFileSync(src, step.artifact);
      const got = sha256(step.artifact);
      if (locked !== got) { fs.rmSync(step.artifact, { force: true }); return { ok: false, note: `refused: copied picture sha256 ${got.slice(0, 12)} differs from the lock ${locked.slice(0, 12)}` }; }
      return { ok: true, note: `locked picture ${rel} (sha256 equals the lock)` };
    }
    if (run.kind === 'cmd') {
      const m = { REPO, FILM: film, TOPIC_FILE: ctx.topicFile, STEP_DIR: step.stepDir, CACHE: path.join(path.dirname(out), 'cache'), POST_STAGE: (step.stage_map || {})[stage] || stage };
      for (const s of steps) m['ART:' + s.id] = s.artifact;
      if (run.needs_file && !fs.existsSync(fill(run.needs_file, m))) return { ok: false, note: `${step.owner.toUpperCase()} ABSENT: ${fill(run.needs_file, m)} not found (contract in schemas/steps.json)` };
      const cmd = run.cmd.map(x => fill(x, m)), log = path.join(step.stepDir, 'step.log');
      console.log(`  $ ${cmd.join(' ')}`);
      const r = sh(cmd[0], cmd.slice(1), { cwd: film, timeout: 4 * 3600e3 });
      fs.writeFileSync(log, `$ ${cmd.join(' ')}\n${r.stdout}${r.stderr}`);
      const missing = (step.also || []).filter(a => !fs.existsSync(path.join(out, a)) || fs.statSync(path.join(out, a)).size === 0);
      if (r.code) return { ok: false, note: `exit ${r.code}, log ${log}` };
      if (missing.length) return { ok: false, note: `contract outputs missing: ${missing.join(', ')}` };
      return { ok: true, note: `log ${log}` };
    }
    return { ok: false, note: `unknown run kind ${run.kind}` };
  };
  const state = await runChain({ steps, out, exec });
  const run = readJSON(path.join(out, 'run.json')); run.ended = nowISO(); writeJSON(path.join(out, 'run.json'), run);
  const andon = args.report ? writeAndon(ctx) : null;
  if (andon) console.log(`ANDON ${andon.ranLine}: ${andon.counts}\n  ${path.join(out, 'andon.md')}`);
  const v = verdict(state, ROWS().map(r => r.id), id => { const f = path.join(out, 'checks', id + '.json'); return fs.existsSync(f) ? readJSON(f) : null; });
  console.log(`EXIT ${v.code}${v.why.length ? ': ' + v.why.join(', ') : ''}`);
  return v.code;
}

async function main() {
  const [cmd, a1] = args._;
  if (args.help || (!cmd && !args['self-test'])) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 8).map(l => l.replace(/^\/\/ ?/, '')).join('\n')); return 2; }
  if (args['self-test']) {
    const film = filmDir(args.film), out = path.resolve(args.out || path.join(film, 'e2e-out', `self-test-${stamp()}`));
    const r = await runRow(makeCtx({ film, topic: args.topic, stage: 'proxy', out }), 'G2');
    return r.status === 'PASS' ? 0 : 1;
  }
  if (cmd === 'check') {
    const stage = stageOf(args), film = filmDir(args.film), out = path.resolve(args.out || path.join(film, 'e2e-out', `check-${stamp()}`));
    const r = await runRow(makeCtx({ film, topic: args.topic, stage, out }), a1);
    return r.status === 'PASS' || r.status === 'WARN' ? 0 : 1;
  }
  if (cmd === 'report') {
    const out = path.resolve(a1), run = readJSON(path.join(out, 'run.json'));
    const a = writeAndon(makeCtx({ film: run.film, topic: args.topic || run.topic, stage: run.stage, out }));
    console.log(`ANDON ${a.ranLine}: ${a.counts}`); return 0;
  }
  return chain(cmd);
}

process.exitCode = await main().catch(e => { console.error(`run.mjs: ${e.message}`); return 2; });
