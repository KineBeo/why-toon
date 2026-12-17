#!/usr/bin/env node
// G164 G175: the only writer of status.json. Moves come from the table below; approved needs an entry of signoffs.jsonl for that version.
// Every write appends a hash-chained history line; --check replays history and signoffs and refuses a hand edit.
import fs from 'node:fs';
import { parseArgs, context, fail, sha256, writeFileMk, readJson, readJsonOpt, toolCall, publishedTreeHash } from './_lib.mjs';

const G = 'G164';
const WRITER = 'status-write.mjs';
const MOVES = ['wip>review', 'wip>stale', 'review>wip', 'review>approved', 'review>stale', 'approved>stale', 'approved>superseded', 'stale>wip'];
const USAGE = `usage: node status-write.mjs [--film <root>] [--tree <rel>] --version v001 --to wip|review|approved|stale|superseded [--signoff <message id>]
       node status-write.mjs [--film <root>] [--tree <rel>] --version v001 --check
approved needs --signoff: a line of signoffs.jsonl (tree key signoffs) with the same version, a step, a verbatim quote and the sheet sha256 that equals the sha256 of the real sheet (tree key review_sheet). status.json must be {versions, history}. Exit 1 with "FAIL G164 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'tree', 'version', 'to', 'signoff'], bool: ['check'] }, G, USAGE);
if (!a.version || (!a.to && !a.check)) fail(G, 'needs --version and --to');
if (!/^v\d{3}$/.test(a.version)) fail(G, `version ${a.version} is not vNNN`);
const c = context(a, G);
const statusPath = c.at('status');
const readSignoffs = () => {
  let t = '';
  try { t = fs.readFileSync(c.at('signoffs'), 'utf8'); } catch { return []; }
  return t.split('\n').filter(Boolean).map((l) => JSON.parse(l));
};
const publishedNow = (v) => {
  const dir = c.at('publish_dir', { version: v });
  if (!fs.existsSync(`${dir}/tree-hash.txt`)) return null;
  const rec = fs.readFileSync(`${dir}/tree-hash.txt`, 'utf8').trim();
  const live = publishedTreeHash(dir).hash;
  return rec === live ? live : fail('G175', `${v} published files hash to ${live} but tree-hash.txt says ${rec}: edited after publish`);
};
const sheetHashOf = (e) => {
  if (!/^\d{2}$/.test(String(e.step ?? ''))) return fail(G, 'the sign-off line has no two-digit step naming its sheet');
  const sheet = c.at('review_sheet', { step: e.step, version: e.version });
  if (!fs.existsSync(sheet)) return fail(G, `the sheet ${sheet} named by the sign-off does not exist`);
  return sha256(fs.readFileSync(sheet));
};
const shape = (st) => (st && typeof st === 'object' && st.versions && typeof st.versions === 'object' && Array.isArray(st.history) ? st : fail(G, 'status.json is not {versions, history} (the flat {"v001":"wip"} form was written by hand): migrate it by running this tool'));
const last = '0'.repeat(64);

if (a.check) {
  const st0 = readJsonOpt(statusPath);
  if (!st0) { console.log(`scanned 0\nPASS ${G} no status.json yet`); process.exit(0); }
  const st = shape(st0);
  const sign = readSignoffs();
  let prev = last; const cur = {};
  const hist = st.history;
  console.log(`scanned ${hist.length}`);
  if (!hist.length) fail(G, 'scanned 0 history lines: a status with no signed log line is a hand edit');
  for (const [i, h] of hist.entries()) {
    if (h.prev_sha256 !== prev) fail(G, `history line ${i} breaks the hash chain`);
    if (h.writer !== WRITER) fail(G, `history line ${i} was not written by ${WRITER}`);
    prev = sha256(JSON.stringify(h));
    const from = cur[h.version] ?? null;
    if (from === null ? h.to !== 'wip' : !MOVES.includes(`${from}>${h.to}`)) fail(G, `history line ${i}: move ${from} to ${h.to} is not in the move table`);
    if (h.to === 'approved') {
      const e = sign.find((x) => sha256(JSON.stringify(x)) === h.signoff_hash && x.version === h.version);
      if (!e) fail(G, `history line ${i}: approved with no matching line in signoffs.jsonl`);
      if (h.tree_hash !== publishedNow(h.version)) fail('G175', `${h.version} published files differ from the hash recorded at approval`);
      if (e.sheet_sha256 !== sheetHashOf(e)) fail(G, `history line ${i}: the sign-off sheet hash is not the hash of the real sheet`);
    }
    cur[h.version] = h.to;
  }
  const keys = new Set([...Object.keys(cur), ...Object.keys(st.versions ?? {})]);
  for (const v of keys) if (cur[v] !== st.versions?.[v]?.status) fail(G, `${v} status ${st.versions?.[v]?.status} differs from the status recomputed from history (${cur[v]}): hand edit`);
  console.log(`PASS ${G} ${hist.length} history lines replayed`);
  process.exit(0);
}

const status = fs.existsSync(statusPath) ? shape(readJson(statusPath, G, 'status.json')) : { versions: {}, history: [] };
const isNew = !status.versions[a.version];
const from = isNew ? null : status.versions[a.version].status;
if (isNew ? a.to !== 'wip' : !MOVES.includes(`${from}>${a.to}`)) fail(G, `move ${from ?? 'none'} to ${a.to} is not in the move table`);
let signoffHash = null;
if (a.to === 'approved') {
  if (!a.signoff) fail(G, 'approved needs --signoff <message id>');
  const e = readSignoffs().find((x) => String(x.message_id) === a.signoff && x.version === a.version);
  if (!e) fail(G, `no sign-off line for message ${a.signoff} and ${a.version}`);
  if (!e.quote || !e.at || !e.sheet_sha256) fail(G, 'the sign-off line has no verbatim quote, time or sheet hash');
  if (e.sheet_sha256 !== sheetHashOf(e)) fail(G, 'the sign-off sheet hash is not the hash of the real sheet');
  signoffHash = sha256(JSON.stringify(e));
  if (!publishedNow(a.version)) fail('G175', `${a.version} is not published (no tree-hash.txt): approval binds to the published hash`);
}
const prev = status.history.length ? sha256(JSON.stringify(status.history.at(-1))) : last;
const line = { prev_sha256: prev, at: new Date().toISOString(), writer: WRITER, version: a.version, from, to: a.to, ...(signoffHash ? { signoff_hash: signoffHash, tree_hash: publishedNow(a.version) } : {}) };
status.history.push(line);
status.versions[a.version] = { status: a.to, ...(signoffHash ? { signoffHash } : {}) };
writeFileMk(statusPath, JSON.stringify(status, null, 1) + '\n');
toolCall('status-write', process.argv.slice(2));
console.log(`PASS ${G} ${a.version}: ${from ?? 'none'} to ${a.to}`);
