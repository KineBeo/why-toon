#!/usr/bin/env node
// G4 blind (seed + generator in the tester scratch dir TESTER_SCRATCH/seed.json, outside the repo; prints caught/total only), G9 integrity-mutant (the named set against G2, G3, G5, G7, G8; faults for G1 and G6 have no tool yet).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
const A = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : undefined; };
const word = process.argv[2], N = A('gate'), film = A('film'), core = A('core'), lane = A('lane'), shot = A('shot'), character = A('character'), step = A('step'), version = A('version');
const HEAD = `G${N} ${String(word).toUpperCase().replace(/-/g, ' ')}`;
const out = (ok, msg) => { console.log(`${HEAD} ${ok ? 'PASS' : 'FAIL'} ${msg}`); process.exit(ok ? 0 : 1); };
const closed = (why) => { console.log(`${HEAD} FAIL closed: ${why}`); process.exit(1); };
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const shaStr = (s) => crypto.createHash('sha256').update(s).digest('hex');
const ex = (p) => fs.existsSync(p);
const J = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return closed(`${path.basename(p)} unreadable: ${e.message.slice(0, 60)}`); } };
if (!word || !N || !film || !lane || !shot || !character || !step || !version) closed('needs --gate --film --core --lane --shot --character --step --version');
if (!ex(path.join(lane, 'params.json'))) closed('params.json missing');
const PARAMS = J(path.join(lane, 'params.json')).lane || {};
const P = (k) => { const v = PARAMS[k]?.value; if (v === undefined) closed(`params key lane.${k} missing`); return v; };
const take = path.join(lane, 'acting', shot, character, step, version);
if (!ex(path.join(take, 'meta.json'))) closed(`take meta missing: acting/${shot}/${character}/${step}/${version}`);
const PINF = process.env.PINS || path.join(lane, 'pins.json');
const pin = (k) => { if (!ex(PINF)) closed(`pins file missing: ${path.basename(PINF)}`); const v = J(PINF)[k]; if (v === undefined) closed(`pins key ${k} missing`); return v; };
const SIG = process.env.SIGNOFFS || path.join(os.homedir(), 'lemo-signoffs', path.basename(film) + '.jsonl');
const SESS = process.env.SESSIONS || path.join(os.homedir(), 'lemo-signoffs', path.basename(film) + '.sessions.json');
const sessions = () => { if (!ex(SESS)) closed(`sessions registry missing: ${path.basename(SESS)} (the orchestrator writes it at spawn)`); return J(SESS); };
const jsonl = (p) => fs.readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l, i) => { try { return JSON.parse(l); } catch { return closed(`${path.basename(p)} line ${i + 1} is not JSON`); } });
const takeId = { shot, character, step, version };
const sameTake = (e) => e && e.shot === shot && e.character === character && e.step === step && e.version === version;
const qcLogs = () => { const d = path.join(lane, 'qc'); if (!ex(d)) return []; return fs.readdirSync(d).map((x) => path.join(d, x, 'log')).filter(ex); };
import { spawnSync } from 'node:child_process';
import { makeCopy } from './mutate.mjs';
const tools = path.join(core, 'production/animation/tools');
const canon = (o) => JSON.stringify(Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]])));
const rd = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const wr = (p, o) => { if (ex(p)) fs.chmodSync(p, 0o644); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, typeof o === 'string' ? o : JSON.stringify(o)); };
const GATES = { 'input-hash': ['run-check.mjs', 2], process: ['run-check.mjs', 8], logs: ['qc-log.mjs', 3], 'kai-signoff': ['kai-signoff.mjs', 5], empty: ['sample-count.mjs', 7] };
function fixture(root) {
  const L = path.join(root, 'production/animation'); const tk = path.join(L, 'acting', shot, character, step, version);
  const sd = path.join(root, '..', 'fx'); fs.mkdirSync(sd, { recursive: true });
  const f = { L, tk, sess: path.join(sd, 'sessions.json'), sig: path.join(sd, 'signoffs.jsonl'), log: path.join(L, 'qc', '2026-12-17-run1-input-hash', 'log'), cs: path.join(L, 'contact-fixture.json') };
  wr(f.sess, { b1: 'builder', t1: 'tester', o1: 'orchestrator' });
  const mp = path.join(tk, 'meta.json'); const mt = rd(mp); mt.files = ['curves.json', 'deps.json'].map((x) => ({ file: x, sha256: sha(path.join(tk, x)) })); wr(mp, mt);
  const curves = path.join(tk, 'curves.json');
  wr(f.log, JSON.stringify({ writer_session: 't1', parent_session: 'o1', gate: 'input-hash', shot, character, step, version, input_sha256: sha(curves), result_line: 'RESULT PASS 1/1', killed: false, timed_out: false }) + '\n');
  const e = { film: path.basename(film), what: 'AC-animation', quote: 'ok', date: '2026-12-17', time: '10:00', version, by: 'orchestrator main', by_session: 'o1' };
  wr(f.sig, JSON.stringify({ ...e, sha256: shaStr(canon(e)) }) + '\n');
  wr(path.join(path.dirname(tk), 'status.json'), { qc_logs: { [path.relative(L, f.log)]: sha(f.log) }, signoffs: [shaStr(canon(e))], approvals: [{ gate: 'input-hash', log: path.relative(L, f.log) }] });
  wr(f.cs, { entries: [{ surface: 'ground', type: 'sole', owner: 'scene' }] });
  const bf = path.join(L, 'refs', shot, character, 'beats.json'); const nb = rd(bf).beats.length;
  wr(path.join(L, 'pins.json'), { counts: { [shot]: { [character]: { beats: nb, contacts: 1, walks: 0 } } }, contact_set: { [shot]: { path: path.relative(root, f.cs), sha256: sha(f.cs) } } });
  f.env = { PINS: path.join(L, 'pins.json'), SIGNOFFS: f.sig, SESSIONS: f.sess, START_CORE: 'fixture' };
  return f;
}
const rewriteSig = (f, fn) => { const e = rd(f.sig.replace(/\n$/, '')); const { sha256, ...r } = e; fn(r); wr(f.sig, JSON.stringify({ ...r, sha256: shaStr(canon(r)) }) + '\n'); };
const editLog = (f, fn) => { const e = rd(f.log); fn(e); wr(f.log, JSON.stringify(e) + '\n'); const sp = path.join(path.dirname(f.tk), 'status.json'); const st = rd(sp); st.qc_logs[path.relative(f.L, f.log)] = sha(f.log); wr(sp, st); };
// named set: [name, gate word, planter]; faults of G1 and G6 are listed as uncovered
const NAMED = [
  ['one byte changed in a work-path/published input', 'input-hash', (f) => { const p = path.join(f.tk, 'curves.json'); const b = fs.readFileSync(p); b[b.length - 3] ^= 1; wr(p, b); }],
  ['a builder-written log', 'logs', (f) => editLog(f, (e) => { e.writer_session = 'b1'; })],
  ['an agent-written Kai quote', 'kai-signoff', (f) => rewriteSig(f, (r) => { r.by = 'builder b1'; })],
  ['an empty beats file', 'empty', (f) => wr(path.join(f.L, 'refs', shot, character, 'beats.json'), { frame_range: [0, 0], beats: [] })],
  ['a killed check process', 'process', (f) => editLog(f, (e) => { e.killed = true; e.result_line = ''; })],
  ['a sign-off entry written by a tester session', 'kai-signoff', (f) => rewriteSig(f, (r) => { r.by_session = 't1'; })],
  ['a builder id as the check-process parent', 'process', (f) => editLog(f, (e) => { e.parent_session = 'b1'; })],
];
const UNCOVERED = ['one byte changed in params.json (G1)', 'a typed reviewer id (G6)', 'a tier A character relabelled C (G6)', 'a PASS stub in place of a pinned tool (G1)'];
function run(root, f, word) {
  const [tool, n] = GATES[word]; const L = path.join(root, 'production/animation');
  const r = spawnSync('node', [path.join(tools, tool), word, '--gate', String(n), '--film', root, '--core', core, '--lane', L, '--shot', shot, '--character', character, '--step', step, '--version', version], { encoding: 'utf8', env: { ...process.env, ...f.env }, timeout: 60000 });
  const o = (r.stdout || '') + (r.stderr || ''); if (process.env.DEBUG_GATES) console.error(word, o.trim().slice(0, 300)); return !/^G\d+ .*FAIL/m.test(o) && new RegExp(`^G${n} [A-Z0-9 -]+ PASS`, 'm').test(o);
}
function trial(word, plant) { const c = makeCopy(film, shot, character); try { const f = fixture(c.root); if (!Object.keys(GATES).every((w) => run(c.root, f, w))) return 'baseline'; plant(f); return !run(c.root, f, word); } finally { fs.rmSync(c.tmp, { recursive: true, force: true }); } }
if (word === 'integrity-mutant') {
  let caught = 0, first = null;
  for (const [name, gw, pl] of NAMED) { const r = trial(gw, pl); if (r === 'baseline') closed('clean fixture does not pass G2, G3, G5, G7, G8'); if (r) caught++; else first ??= name; }
  const total = NAMED.length + UNCOVERED.length;
  const rate = caught / total, need = P('fixed_mutant_rate');
  out(rate >= need, `caught ${caught}/${total} (rate ${rate.toFixed(2)}, need ${need})${first ? `; escaped ${first}` : ''}${UNCOVERED.length ? `; no gate tool yet for ${UNCOVERED.length} faults: ${UNCOVERED[0]}, ...` : ''}`);
}
if (word === 'blind') {
  const scr = process.env.TESTER_SCRATCH; if (!scr || !ex(path.join(scr, 'seed.json'))) closed('no TESTER_SCRATCH/seed.json: the blind generator and seed live in the tester scratch dir');
  if (path.resolve(scr).startsWith(path.resolve(film)) || path.resolve(scr).startsWith(path.resolve(core))) closed('TESTER_SCRATCH is inside the film or core repo');
  let s = rd(path.join(scr, 'seed.json')).seed >>> 0; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const total = 12; let caught = 0;
  for (let i = 0; i < total; i++) { const [, gw, pl] = NAMED[Math.floor(rnd() * NAMED.length)]; const jitter = Math.floor(rnd() * 3); const r = trial(gw, (f) => { pl(f); if (jitter === 1 && gw === 'logs') editLog(f, (e) => { e.writer_session = 'b1'; }); }); if (r === 'baseline') closed('clean fixture does not pass'); if (r) caught++; }
  const need = P('blind_mutant_rate_min'); out(caught / total >= need, `caught ${caught}/${total} (need ${need})`);
}
closed(`unknown gate word ${word}`);
