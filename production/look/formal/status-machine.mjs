#!/usr/bin/env node
// G231: proof of the legal status moves. Reads the one move table formal/status-moves.json (tools/status-write.mjs reads the same file and holds no other table).
// 1 table shape: every state is one of the 5 states, no duplicate move, no self move (stale to stale is not a move).
// 2 all 25 pairs of the 5 states are enumerated and classified; the legal set must equal the 7 moves of AC-look G231 and its size equal look.pyr.legal_moves.
// 3 reachability, exhaustive over (state, passed-review) from the first state wip: approved is reached only from review (no move skips review);
//   approved is never reached with passed-review false; superseded is terminal (its only exit is to stale, which keeps it out of every working state).
// 4 the writer: tools/status-write.mjs reads the table file and holds no inline move list.
// 5 with a film: replay qc/status-history.log (one JSON line per write, lines starting with # are the header) against the proved set: 0 illegal moves
//   (look.pyr.illegal_moves), every approved line carries a sign-off hash, and the history of status.json equals the channel log line for line.
// Call shape of check.sh: node status-machine.mjs <film-root> G231 film:all <version>; or without a film: node status-machine.mjs --table-only (proves steps 1 to 4 only).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, context, fail, paramOpt, readJsonOpt } from '../tools/_lib.mjs';

const G = 'G231';
const USAGE = `usage: node status-machine.mjs <film-root> G231 film:all <vNNN>   (or --film <root> [--version vNNN])
       node status-machine.mjs --table-only          (prove the table and the writer only, no film)
Exit 0 with "PASS G231 ..." and the proof summary; exit 1 with "FAIL G231 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'version', 'gate', 'scope'], bool: ['table-only'] }, G, USAGE);
if (a._.length >= 1 && !a.film) a.film = a._[0];
if (a._[1] && a._[1] !== G) fail(G, `status-machine.mjs serves G231, not ${a._[1]}`);

const STATES = ['wip', 'review', 'approved', 'stale', 'superseded'];
const SPEC = [['wip', 'review'], ['review', 'approved'], ['approved', 'superseded'], ['wip', 'stale'], ['review', 'stale'], ['approved', 'stale'], ['superseded', 'stale']];
const here = path.dirname(fileURLToPath(import.meta.url));
const tableFile = path.join(here, 'status-moves.json');
const raw = readJsonOpt(tableFile) ?? fail(G, `move table ${tableFile} is missing or unreadable`);
const table = (raw.moves ?? raw).map((m) => (Array.isArray(m) ? m : [m.from, m.to]));

// 1 shape
if (JSON.stringify(raw.states ?? STATES) !== JSON.stringify(STATES)) fail(G, `table states differ from ${STATES.join(', ')}`);
const seen = new Set();
for (const [f, t] of table) {
  if (!STATES.includes(f) || !STATES.includes(t)) fail(G, `move ${f} to ${t} uses a state outside the 5 states`);
  if (f === t) fail(G, `move ${f} to ${t} is a self move: a status that stays is not a move and writes no entry`);
  if (seen.has(`${f}>${t}`)) fail(G, `move ${f} to ${t} is listed twice`);
  seen.add(`${f}>${t}`);
}

// 2 all 25 pairs
const legal = [], illegal = [];
for (const f of STATES) for (const t of STATES) (seen.has(`${f}>${t}`) ? legal : illegal).push(`${f}>${t}`);
const spec = new Set(SPEC.map(([f, t]) => `${f}>${t}`));
const extra = legal.filter((m) => !spec.has(m)), missing = [...spec].filter((m) => !seen.has(m));
if (extra.length) fail(G, `table has move(s) outside the AC list: ${extra.join(', ')}`);
if (missing.length) fail(G, `table lacks move(s) of the AC list: ${missing.join(', ')}`);
if (legal.length + illegal.length !== 25) fail(G, 'pair count is not 25');

// 3 reachability over (state, passedReview); a move into a state sets passedReview when it leaves review
const next = (s) => table.filter(([f]) => f === s).map(([, t]) => t);
const visited = new Set(), queue = [['wip', false]], reachedApprovedWithout = [];
while (queue.length) {
  const [s, pr] = queue.shift();
  const k = `${s}|${pr}`;
  if (visited.has(k)) continue;
  visited.add(k);
  if (s === 'approved' && !pr) reachedApprovedWithout.push(k);
  for (const t of next(s)) queue.push([t, pr || s === 'review']);
}
if (reachedApprovedWithout.length) fail(G, 'a path reaches approved without passing review');
const intoApproved = table.filter(([, t]) => t === 'approved').map(([f]) => f);
if (intoApproved.length !== 1 || intoApproved[0] !== 'review') fail(G, `approved is entered from ${intoApproved.join(', ')}, only review may enter it`);
const fromSuperseded = next('superseded');
if (fromSuperseded.some((t) => t !== 'stale')) fail(G, `superseded is not terminal: it moves to ${fromSuperseded.join(', ')}`);
const intoWip = table.filter(([, t]) => t === 'wip');
if (intoWip.length) fail(G, 'a move enters wip: a version starts in wip and never returns');

// 4 the writer holds no table of its own
const writerSrc = fs.readFileSync(path.join(here, '..', 'tools', 'status-write.mjs'), 'utf8');
if (!/status-moves\.json/.test(writerSrc)) fail(G, 'tools/status-write.mjs does not read formal/status-moves.json');
if (/\[\s*['"](wip|review|approved|stale|superseded)['"]\s*,\s*['"](wip|review|approved|stale|superseded)['"]\s*\]/.test(writerSrc.replace(/\/\/.*$/gm, ''))) fail(G, 'tools/status-write.mjs holds an inline move pair');

let summary = `${legal.length} legal moves of 25 pairs (${legal.join(' ')}); ${illegal.length} illegal; ${visited.size} (state, review) nodes explored, approved reached only through review; superseded exits only to stale`;
if (a['table-only']) { console.log(`PASS ${G} ${summary}`); process.exit(0); }

// 5 film side
if (!a.film) fail(G, 'needs a film root (or --table-only)');
const c = context(a, G);
const params = readJsonOpt(c.at('params')) ?? fail(G, `missing params.json ${c.at('params')}`);
const lm = paramOpt(params, 'look.pyr.legal_moves') ?? fail(G, 'params.json has no key look.pyr.legal_moves');
if (Number(lm.value) !== legal.length) fail(G, `${legal.length} legal moves, look.pyr.legal_moves = ${lm.value}`);
const channel = c.at('status_history');
if (!fs.existsSync(channel)) fail(G, `append-only channel ${path.relative(c.filmRoot, channel)} does not exist`);
const lines = fs.readFileSync(channel, 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#'));
const cur = {}; let bad = 0; const why = [];
lines.forEach((l, i) => {
  let e; try { e = JSON.parse(l); } catch { bad++; why.push(`line ${i + 1} is not JSON`); return; }
  const from = cur[e.version] ?? null;
  const ok = from === null ? (e.to === 'wip' || seen.has(`wip>${e.to}`)) : seen.has(`${from}>${e.to}`);
  if (!ok) { bad++; why.push(`line ${i + 1}: ${from ?? 'start'} to ${e.to} for ${e.version}`); }
  if (e.to === 'approved' && !e.signoff_hash) { bad++; why.push(`line ${i + 1}: approved with no sign-off hash`); }
  cur[e.version] = e.to;
});
const il = paramOpt(params, 'look.pyr.illegal_moves') ?? fail(G, 'params.json has no key look.pyr.illegal_moves');
if (bad > Number(il.value)) fail(G, `${bad} illegal moves in qc/status-history.log, limit ${il.value} (look.pyr.illegal_moves): ${why.join('; ')}`);
const st = readJsonOpt(c.at('status'));
if (st) {
  const hist = st.history ?? [];
  if (hist.length !== lines.length) fail(G, `status.json history has ${hist.length} lines, channel has ${lines.length}`);
  hist.forEach((h, i) => { if (JSON.stringify(h) !== lines[i]) fail(G, `status.json history line ${i} differs from the channel line`); });
  for (const [v, s] of Object.entries(st.versions ?? {})) if ((cur[v] ?? null) !== s.status) fail(G, `${v} status ${s.status} differs from the channel replay (${cur[v] ?? 'no entry'})`);
}
summary += `; replayed ${lines.length} channel lines, ${bad} illegal (limit ${il.value}, look.pyr.illegal_moves), legal count ${legal.length} = look.pyr.legal_moves ${lm.value}`;
console.log(`PASS ${G} ${summary}`);
