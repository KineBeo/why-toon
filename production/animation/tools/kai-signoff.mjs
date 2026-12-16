#!/usr/bin/env node
// G5 kai-signoff, G47 acting-eye. Reads the sign-off file (SIGNOFFS env or ~/lemo-signoffs/<film>.jsonl), never writes it. Entry hash = sha256 of JSON with sorted keys, compact, without the sha256 field.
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
const canon = (o) => JSON.stringify(Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]])));
export const entryHash = (e) => { const { sha256, ...r } = e; return shaStr(canon(r)); };
if (!ex(SIG)) out(false, `waiting for Kai: no sign-off file ${path.basename(SIG)}`);
const entries = jsonl(SIG);
if (!entries.length) out(false, 'waiting for Kai: sign-off file has 0 entries');
const S = ex(SESS) ? J(SESS) : {};
const badEntry = (e, i) => {
  for (const k of ['quote', 'date', 'time', 'sha256', 'by']) if (!String(e[k] || '').trim()) return `entry ${i + 1} lacks ${k}`;
  if (!/^orchestrator/.test(e.by)) return `entry ${i + 1} written by "${e.by}", not the orchestrator`;
  if (e.by_session && S[e.by_session] !== 'orchestrator') return `entry ${i + 1} session ${e.by_session} is ${S[e.by_session] || 'unknown'}`;
  if (entryHash(e) !== e.sha256) return `entry ${i + 1} sha256 does not recompute`;
  return null;
};
const stFile = path.join(path.dirname(take), 'status.json');
const st = ex(stFile) ? J(stFile) : null;
if (word === 'kai-signoff') {
  for (let i = 0; i < entries.length; i++) { const b = badEntry(entries[i], i); if (b) out(false, `${b}; ${entries.length} entries`); }
  if (!st) out(false, `status.json missing, so no hash in it to equal the file entry (${entries.length} entries valid)`);
  const mine = entries.filter((e) => e.version === version || (e.film && !e.shot));
  const hashes = new Set(st.signoffs || []);
  const miss = entries.find((e) => hashes.size && !hashes.has(e.sha256) && e.version === version);
  if (!hashes.size) out(false, 'status.json lists 0 sign-off hashes');
  const stale = [...hashes].find((h) => !entries.some((e) => e.sha256 === h));
  if (stale || miss) out(false, `status.json hash ${(stale || miss.sha256).slice(0, 12)} has no equal file entry`);
  out(true, `${entries.length} entries all orchestrator-written and recompute; ${hashes.size} status hashes equal file entries`);
}
if (word === 'acting-eye') {
  const e = entries.find((x) => (x.gate === 'acting-eye' || x.what === 'acting-eye') && x.shot === shot && x.character === character && x.version === version);
  if (!e) out(false, `waiting for Kai: no acting-eye entry for ${shot}/${character}/${version} in ${path.basename(SIG)}`);
  const b = badEntry(e, entries.indexOf(e)); if (b) out(false, b);
  const sc = e.scores; if (!sc || typeof sc !== 'object' || !Object.keys(sc).length) out(false, 'entry has no scores per axis');
  const bad = Object.entries(sc).find(([, v]) => typeof v !== 'number');
  if (bad) out(false, `axis ${bad[0]} has no numeric score`);
  out(true, `Kai scored ${Object.keys(sc).length} axes of ${shot}/${character}/${version}`);
}
closed(`unknown gate word ${word}`);
