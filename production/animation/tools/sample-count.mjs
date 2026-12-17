#!/usr/bin/env node
// G7 empty: sample counts equal pins.counts[shot][character] {beats, contacts, walks}; START_CORE must be set.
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
if (!process.env.START_CORE) closed('START_CORE unset');
const counts = pin('counts')?.[shot]?.[character]; if (!counts) closed(`pins counts.${shot}.${character} missing`);
const beatsF = path.join(lane, 'refs', shot, character, 'beats.json');
const beats = ex(beatsF) ? (J(beatsF).beats || []).length : 0;
const cs = pin('contact_set')?.[shot]; let contacts = 0;
if (cs?.path && ex(path.join(film, cs.path))) { const d = J(path.join(film, cs.path)); contacts = (d.entries || d.contacts || []).filter((e) => !e.character || e.character === character).length; }
const walks = ex(beatsF) ? (J(beatsF).beats || []).filter((b) => /walk/i.test(`${b.intent} ${b.pose}`)).length : 0;
const got = { beats, contacts, walks }; const bad = [];
for (const k of Object.keys(counts)) { if (!(k in got)) bad.push(`${k} pinned but not measured`); else if (got[k] < counts[k]) bad.push(`${k} ${got[k]} < pinned ${counts[k]}`); }
for (const k of ['beats', 'contacts']) if (!(k in counts)) bad.push(`pins counts lacks ${k}`);
if (!beats) bad.push('0 beats');
out(!bad.length, `beats ${beats}, contacts ${contacts}, walks ${walks} vs pin ${JSON.stringify(counts)}${bad.length ? '; first offender ' + bad[0] : ''}`);
