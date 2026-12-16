#!/usr/bin/env node
// G11 contact-set, G12 proximity. Contact set file: pins.contact_set[shot] = {path (film relative), sha256}; entries [{surface, type, owner: scene|prop|self, added_by}]. G12 reads acting/.../proximity.json (frames of meshes near a limb, from the take-player run) because the proximity scan itself needs the player.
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
const cs = pin('contact_set')?.[shot]; if (!cs?.path) closed(`pins contact_set.${shot} missing`);
const cp = path.join(film, cs.path); if (!ex(cp)) closed(`contact set file ${cs.path} missing`);
const set = J(cp); const ents = set.entries || set.contacts || [];
if (word === 'contact-set') {
  const bad = [];
  if (sha(cp) !== cs.sha256) bad.push('contact set sha256 differs from the pin');
  if (!ents.length) bad.push('0 entries');
  for (const e of ents) {
    if (!e.surface || !e.type || !e.owner) { bad.push(`entry ${JSON.stringify(e).slice(0, 50)} lacks surface, type or owner`); continue; }
    if (!['scene', 'prop', 'self'].includes(e.owner)) bad.push(`entry ${e.surface} owner ${e.owner}`);
    if (/hair|shoe|cloth|shirt|trouser|pants|jacket|sock|sleeve/i.test(e.surface) && e.owner !== 'self') bad.push(`own ${e.surface} flagged ${e.owner}, must be self`);
    if (e.added_by && !/^layout/i.test(e.added_by)) bad.push(`entry ${e.surface} added by ${e.added_by}`);
  }
  out(!bad.length, `${ents.length} contacts${bad.length ? `, ${bad.length} faults; first offender ${bad[0]}` : ', each with surface, type, owner; hair, shoes, clothes self'}`);
}
if (word === 'proximity') {
  const pf = path.join(take, 'proximity.json');
  if (!ex(pf)) closed('proximity.json missing: the take-player proximity scan has not run for this take');
  const pr = J(pf); const r = P('contact_radius_m');
  if (pr.radius_m !== r) out(false, `scan radius ${pr.radius_m} != lane.contact_radius_m ${r}`);
  if (!Array.isArray(pr.hits)) closed('proximity.json has no hits array');
  const listed = new Set(ents.map((e) => e.surface));
  const off = pr.hits.find((h) => h.dist_m <= r && !listed.has(h.mesh));
  if (off) out(false, `${pr.hits.length} hits; unlisted mesh ${off.mesh} within ${r} m of ${off.limb} frames ${off.frames?.join('-')}`);
  out(true, `${pr.hits.length} hits within ${r} m, all in the contact set of ${ents.length}`);
}
closed(`unknown gate word ${word}`);
