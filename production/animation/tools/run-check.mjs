#!/usr/bin/env node
// G2 input-hash, G8 process (AC-animation v5). Tester logs: lane/qc/<date>-<run>-<gate>/log, JSONL, one entry per gate run: {writer_session, role, parent_role, gate, shot, character, step, version, input_sha256, result_line, killed, timed_out}.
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
import { loadTree, parse } from './paths.mjs';
const logs = () => qcLogs().flatMap((p) => jsonl(p).map((e) => ({ ...e, _log: path.relative(lane, p) }))).filter(sameTake);
if (word === 'input-hash') {
  const tree = J(path.join(lane, 'tree.json'));
  const rel = path.relative(film, path.join(take, 'curves.json'));
  const p = parse(tree, rel);
  if (!p || p.error || !String(p.key).startsWith('acting_')) closed(`input ${rel} matches no published acting template`);
  if (rel.split('/').includes('work')) out(false, `input is under work: ${rel}`);
  const meta = J(path.join(take, 'meta.json')); const bad = [];
  for (const f of meta.files || []) { const fp = path.join(take, f.file); if (!ex(fp)) bad.push(`${f.file} missing`); else if (sha(fp) !== f.sha256) bad.push(`${f.file} sha256 differs from meta`); }
  if (!(meta.files || []).length) bad.push('meta lists 0 files');
  if (bad.length) out(false, `input not as published: ${bad[0]}`);
  const inHash = ex(path.join(take, 'curves.json')) ? sha(path.join(take, 'curves.json')) : closed('curves.json missing');
  const L = logs();
  if (!L.length) out(false, `0 tester logs record input sha256 for ${shot}/${character}/${step}/${version}; published input ${inHash.slice(0, 12)} ok`);
  const off = L.find((e) => e.input_sha256 !== inHash);
  if (off) out(false, `log ${off._log} input_sha256 ${String(off.input_sha256).slice(0, 12)} != take ${inHash.slice(0, 12)}`);
  out(true, `published path ok, ${meta.files.length} meta hashes equal, ${L.length} logs record input ${inHash.slice(0, 12)}`);
}
if (word === 'process') {
  const S = sessions(); const L = logs();
  if (!L.length) out(false, `0 check-process logs for ${shot}/${character}/${step}/${version}`);
  for (const e of L) {
    const role = S[e.writer_session];
    if (role !== 'tester') out(false, `log ${e._log}: session ${e.writer_session} is ${role || 'unknown'}, not tester`);
    if (S[e.parent_session] === 'builder' || e.parent_role === 'builder') out(false, `log ${e._log}: process parent is a builder`);
    if (e.killed || e.timed_out) out(false, `log ${e._log}: check process ${e.gate} killed or timed out`);
    if (!/^RESULT (PASS|FAIL)/.test(String(e.result_line || ''))) out(false, `log ${e._log}: ${e.gate} ended without a RESULT line`);
  }
  out(true, `${L.length} check processes, all started by tester sessions, all ended with RESULT`);
}
closed(`unknown gate word ${word}`);
