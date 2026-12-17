#!/usr/bin/env node
// G13 cast-list: every character of cast-list/<shot>/<latest>/cast-list.json has a tier + screen role (pins.tiers[shot][character] = {tier, role}) and a Creator id; the list equals the pin.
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
const cd = path.join(lane, 'cast-list', shot); if (!ex(cd)) closed(`cast-list/${shot} missing`);
const vers = fs.readdirSync(cd).filter((x) => /^v\d{3}$/.test(x)).sort(); const f = vers.length ? path.join(cd, vers.at(-1), 'cast-list.json') : path.join(cd, 'cast-list.json');
if (!ex(f)) closed('cast-list.json missing');
const cl = J(f); const tiers = pin('tiers')?.[shot]; if (!tiers) closed(`pins tiers.${shot} missing`);
const chars = [...(cl.actors || []).map((a) => [a.character, a.cast]), ...(cl.extras || []).map((c) => [path.basename(c, '.json'), c])];
const bad = [];
if (!chars.length) bad.push('0 characters in the cast list');
for (const [c, cast] of chars) {
  const t = tiers[c];
  if (!t || !['A', 'B', 'C'].includes(t.tier)) bad.push(`${c} has no tier`);
  else if (!t.role) bad.push(`${c} has no screen role`);
  if (!cast || !ex(path.join(film, cast))) bad.push(`${c} has no Creator file ${cast}`);
  else if (J(path.join(film, cast)).id !== c) bad.push(`${c} Creator id differs (${J(path.join(film, cast)).id})`);
}
const names = new Set(chars.map(([c]) => c));
for (const k of Object.keys(tiers)) if (!names.has(k)) bad.push(`pinned ${k} not in the list`);
out(!bad.length, `${chars.length} characters${bad.length ? `, ${bad.length} faults; first offender ${bad[0]}` : ', each with tier, role, Creator id; equals the pin'}`);
