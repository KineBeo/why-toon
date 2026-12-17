#!/usr/bin/env node
// G5 (G202 G231): the only writer of status.json. It reads the one move table formal/status-moves.json (the file the proof reads too), refuses any move
// outside it, and refuses approved without a matching sign-off entry in the tester's read-only copy. Every write goes first to the tester-owned
// append-only channel, then to status.json, whose history lines carry the sha256 of the line before (hash chain).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, context, loadParams, param, fail, sha256, writeFileMk, toolCall, readJson, readJsonOpt } from './_lib.mjs';

const G = 'G231';
const USAGE = `usage: node status-write.mjs [--film <film-root>] --version v001 --check   (replay status.json history)
       node status-write.mjs [--film <film-root>] --version v001 --to wip|review|approved|stale|superseded [--signoff <message id>] [--step 01] [--under-test]
Moves from formal/status-moves.json only (7 moves; stale to stale writes nothing). approved needs --signoff: the entry of the read-only sign-off copy
(pins.json signoffs_copy) with the same version, Kai's verbatim quote, and the sha256 of the sheet in review/sheets/. approvedBy is look.film.director_id.
Channel: env LOOK_STATUS_CHANNEL, else qc/status-history.log. Exit 0 on pass; exit 1 with "FAIL G231 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'version', 'to', 'signoff', 'step'], bool: ['under-test', 'check'] }, G, USAGE);
if (!a.version || (!a.to && !a.check)) fail(G, 'needs --version and --to');
if (!/^v\d{3}$/.test(a.version)) fail(G, `version ${a.version} is not vNNN`);
const here = path.dirname(fileURLToPath(import.meta.url));
const movesFile = path.join(here, '..', 'formal', 'status-moves.json');
if (!fs.existsSync(movesFile)) fail(G, `move table ${movesFile} does not exist`);
const mj = readJson(movesFile, G, 'move table');
const moves = (mj.moves ?? mj).map((m) => (Array.isArray(m) ? m : [m.from, m.to]).join('>'));
const c = context(a, G);
const params = loadParams(c);
const statusPath = c.at('status');
if (a.check) { // replay the history of status.json against the move table and the hash chain
  const st = readJsonOpt(statusPath);
  if (!st) { console.log(`PASS ${G} no status.json yet, nothing to replay`); process.exit(0); }
  let prev = '0'.repeat(64); const cur = {};
  for (const [i, h] of (st.history ?? []).entries()) {
    if (h.prev_sha256 !== prev) fail(G, `history line ${i} breaks the hash chain`);
    prev = sha256(JSON.stringify(h));
    const from = cur[h.version] ?? null;
    const isFirst = from === null; // a version's first line starts from wip: only wip itself, or a move wip to X, is allowed
    if (isFirst ? !(h.to === 'wip' || moves.includes(`wip>${h.to}`)) : !moves.includes(`${from}>${h.to}`)) fail(G, `history line ${i}: move ${from ?? 'wip'} to ${h.to} is not in the move table`);
    if (h.to === 'approved' && !h.signoff_hash) fail('G5', `history line ${i}: approved with no sign-off hash`);
    cur[h.version] = h.to;
  }
  for (const [v, s] of Object.entries(st.versions ?? {})) {
    if (cur[v] !== s.status) fail(G, `${v} status ${s.status} differs from its history (${cur[v]})`);
    if (s.status === 'approved' && !s.signoffHash) fail('G5', `${v} is approved with no sign-off hash`);
  }
  console.log(`PASS ${G} ${(st.history ?? []).length} history lines replayed`);
  process.exit(0);
}
const status = fs.existsSync(statusPath) ? readJson(statusPath, G, 'status.json') : { versions: {}, history: [] };
const from = status.versions?.[a.version]?.status ?? 'wip';
const isNew = !status.versions?.[a.version];

if (from === 'stale' && a.to === 'stale') { console.log(`PASS ${G} ${a.version} already stale, nothing written`); process.exit(0); }
if (!(isNew && a.to === 'wip') && !moves.includes(`${from}>${a.to}`)) fail(G, `move ${from} to ${a.to} is not in the move table`);

let signoffHash = null, approvedBy = status.versions?.[a.version]?.approvedBy ?? null;
if (a.to === 'approved') {
  if (!a.signoff) fail('G5', 'approved needs --signoff <message id> of an entry in the sign-off copy');
  const pins = readJson(c.at('pins'), G, 'pins.json');
  const copyRaw = pins.signoffs_copy ?? pins.signoffs;
  const copy = copyRaw && path.resolve(c.filmRoot, copyRaw); // relative paths are against the film root, never the cwd
  if (!copy || !fs.existsSync(copy)) fail('G5', 'pins.json has no readable signoffs_copy');
  const j = readJson(copy, G, 'sign-off copy');
  const e = (Array.isArray(j) ? j : j.entries ?? []).find((x) => String(x.message_id) === a.signoff && x.version === a.version);
  if (!e) fail('G5', `no sign-off entry for message ${a.signoff} and ${a.version}`);
  if (!e.quote || !e.at) fail('G5', 'entry has no verbatim quote or date and time');
  if (e.writer_role && e.writer_role !== 'orchestrator') fail('G5', `entry written by ${e.writer_role}, only the orchestrator appends`);
  const director = param(params, 'look.film.director_id', 'G202').text.match(/^[A-Za-z]+/)?.[0];
  if (e.approver && director && e.approver !== director) fail('G202', `approver ${e.approver} is not the director ${director}`);
  const sheet = c.at('review_step_sheet', { step: a.step ?? '10', version: a.version });
  if (!fs.existsSync(sheet)) fail('G5', `no frame sheet at ${sheet}`);
  if (sha256(fs.readFileSync(sheet)) !== e.sheet_sha256) fail('G5', 'the signed sheet hash differs from the sheet in review/sheets/');
  signoffHash = sha256(JSON.stringify(e));
  approvedBy = director ?? 'Kai';
}

const prev = status.history.length ? sha256(JSON.stringify(status.history[status.history.length - 1])) : '0'.repeat(64);
const line = { prev_sha256: prev, at: new Date().toISOString(), version: a.version, from: isNew ? null : from, to: a.to, ...(signoffHash ? { signoff_hash: signoffHash } : {}) };
const channel = process.env.LOOK_STATUS_CHANNEL ?? c.at('qc_status_history');
fs.mkdirSync(path.dirname(channel), { recursive: true });
fs.appendFileSync(channel, JSON.stringify(line) + '\n');
status.history.push(line);
status.versions ??= {};
status.versions[a.version] = { status: a.to, ...(approvedBy ? { approvedBy } : {}), ...(signoffHash ? { signoffHash } : {}), underTest: Boolean(a['under-test']) }; // schema: approvedBy and signoffHash are strings, never null
writeFileMk(statusPath, JSON.stringify(status, null, 1) + '\n');
toolCall('status-write', process.argv.slice(2));
console.log(`PASS ${G} ${a.version}: ${from} to ${a.to}`);
