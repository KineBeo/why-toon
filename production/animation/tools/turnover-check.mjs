#!/usr/bin/env node
// G10 turnover: deps.json pins explicit vNNN + sha256 for creator build, layout, audio, contact set and props; 0 latest; frame range equals the beats range; layout equals the pin.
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
const deps = J(path.join(take, 'deps.json')); const meta = J(path.join(take, 'meta.json'));
const ents = Object.entries(deps).filter(([k, v]) => k !== 'about' && v && typeof v === 'object');
const bad = [];
const need = ['creator_cast', 'layout_block', 'voice_words', 'contact_set'];
for (const k of need) if (!deps[k]) bad.push(`dep ${k} not pinned`);
for (const [k, v] of ents) {
  if (JSON.stringify(v).toLowerCase().includes('latest')) bad.push(`dep ${k} is "latest"`);
  if (!v.path || !v.sha256) { bad.push(`dep ${k} lacks path or sha256`); continue; }
  const p = path.join(v.side === 'core' ? core : film, v.path);
  if (!ex(p)) bad.push(`dep ${k} file missing ${v.path}`); else if (sha(p) !== v.sha256) bad.push(`dep ${k} sha256 changed (${v.path})`);
}
if (!ents.some(([k]) => /prop/.test(k))) bad.push('0 prop deps pinned');
const lp = pin('layout')?.[shot];
if (!lp) closed(`pins layout.${shot} missing`);
if (deps.layout_block && deps.layout_block.sha256 !== lp.sha256) bad.push(`layout_block differs from layout pin (max diff must be ${P('layout_diff_max')})`);
const bf = path.join(lane, 'refs', shot, character, 'beats.json');
if (ex(bf)) { const fr = J(bf).frame_range; if (JSON.stringify(fr) !== JSON.stringify(meta.frame_range)) bad.push(`frame range ${JSON.stringify(meta.frame_range)} != edit range ${JSON.stringify(fr)}`); } else bad.push('beats.json missing, no edit range');
const er = pin('edit_range')?.[shot]; if (er && JSON.stringify(er) !== JSON.stringify(meta.frame_range)) bad.push(`frame range != pinned edit range ${JSON.stringify(er)}`);
for (const [k, v] of ents) if (/prop/.test(k) && v.bbox && v.final_bbox) { const d = Math.max(...v.bbox.map((x, i) => Math.abs(x - v.final_bbox[i]))); if (d > P('prop_bbox_tol_m')) bad.push(`prop ${k} bbox off by ${d}`); }
const stf = path.join(path.dirname(take), 'status.json');
const approved = (J(PINF).states || {}).dep_states || {};
for (const [k] of ents) if (approved[k] && approved[k] !== 'approved') bad.push(`dep ${k} is ${approved[k]}, not approved`);
out(!bad.length, `${ents.length} deps checked${bad.length ? `, ${bad.length} faults; first offender ${bad[0]}` : ', all explicit and equal their sha256'}`);
