#!/usr/bin/env node
// G3 logs: every gate result used for approval is a tester log whose sha256 sits in status.json (acting/<s>/<c>/<step>/status.json: {qc_logs:{<rel log path>: sha256}}).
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
const stFile = path.join(path.dirname(take), 'status.json');
if (!ex(stFile)) out(false, `status.json missing at acting/${shot}/${character}/${step}/status.json, so 0 approvals have a hashed tester log`);
const st = J(stFile); const S = sessions();
const used = st.qc_logs || {}; const keys = Object.keys(used);
if (!keys.length) out(false, 'status.json lists 0 tester logs');
for (const k of keys) {
  const p = path.join(lane, k);
  if (!ex(p)) out(false, `log ${k} listed in status.json does not exist`);
  if (sha(p) !== used[k]) out(false, `log ${k} sha256 differs from status.json`);
  for (const e of jsonl(p)) { const role = S[e.writer_session]; if (role !== 'tester') out(false, `log ${k} written by ${e.writer_session} (${role || 'unknown'}), not a tester session`); }
}
const approvals = (st.approvals || []);
const bad = approvals.find((a) => !keys.includes(a.log));
if (bad) out(false, `approval ${bad.gate || '?'} reads ${bad.log}, not a hashed tester log`);
out(true, `${keys.length} tester logs, sha256 equal to status.json, ${approvals.length} approvals all read them`);
