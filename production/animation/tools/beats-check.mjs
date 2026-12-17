#!/usr/bin/env node
// G15 beats: refs/<shot>/<character>/beats.json covers frame_range with 0 gaps/overlaps, each beat has thinks and an existing thumbnail, >= 3 reference takes, chosen take sha equals pins.chosen_take[shot][character] = {id, sha256}.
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
const bf = path.join(lane, 'refs', shot, character, 'beats.json');
if (!ex(bf)) out(false, `beats.json missing for ${shot}/${character}`);
const b = J(bf); const beats = [...(b.beats || [])].sort((x, y) => x.from - y.from); const bad = [];
if (!beats.length) out(false, '0 beats');
const fr = b.frame_range; if (!Array.isArray(fr)) bad.push('no frame_range');
else {
  if (beats[0].from !== fr[0]) bad.push(`first beat starts ${beats[0].from}, shot starts ${fr[0]}`);
  if (beats.at(-1).to !== fr[1]) bad.push(`last beat ends ${beats.at(-1).to}, shot ends ${fr[1]}`);
}
for (let i = 1; i < beats.length; i++) { const d = beats[i].from - beats[i - 1].to; if (d > 1) bad.push(`gap of ${d - 1} frames after f${beats[i - 1].to}`); else if (d < 1) bad.push(`overlap at f${beats[i].from}`); }
const dir = path.join(lane, 'refs', shot, character);
for (const x of beats) {
  if (!String(x.thinks || '').trim()) bad.push(`beat f${x.from} has empty thinks`);
  if (!x.thumbnail || !ex(path.join(dir, x.thumbnail))) bad.push(`beat f${x.from} thumbnail missing`);
}
const takes = (b.takes || []); const have = takes.filter((t) => ex(path.join(dir, t)));
if (have.length < 3) bad.push(`${have.length} reference takes, need 3`);
const ch = pin('chosen_take')?.[shot]?.[character]; if (!ch) closed(`pins chosen_take.${shot}.${character} missing`);
if (b.chosen_take !== ch.id) bad.push(`chosen take ${b.chosen_take} != pinned ${ch.id}`);
const cf = path.join(dir, 'takes', `${b.chosen_take}.json`);
if (!ex(cf)) bad.push('chosen take file missing'); else if (sha(cf) !== ch.sha256) bad.push('chosen take sha256 differs from pin');
out(!bad.length, `${beats.length} beats, ${have.length} reference takes, chosen ${b.chosen_take}${bad.length ? `; ${bad.length} faults; first offender ${bad[0]}` : ''}`);
