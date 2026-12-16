#!/usr/bin/env node
// G17 blocking on acts.fresh_<shot> of a blocking curves.json: stepped keys, 0 additive previs layers, distinct consecutive story keys, key rate and pacing vs pins.golden = {key_rate, pacing}, breakdown between far keys, story holds, limb-torso overlap from pins-free key data (hand channels). Pose angle = mean abs diff of the scalar channels that changed in degrees (channels are radians).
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
const cf = path.join(take, 'curves.json'); if (!ex(cf)) closed('curves.json missing');
const c = J(cf); const act = Object.entries(c.acts || {}).find(([k]) => k.startsWith('fresh_'))?.[1];
if (!act || !act.keys) closed(`${step} ${version} is not a blocking take (no acts.fresh_* keys)`);
const bad = []; const meta = J(path.join(take, 'meta.json'));
const interp = P('blocking_interp'); P('blocking_tangents');
if (act.interp !== interp) bad.push(`interp ${act.interp} != ${interp}`);
for (const [ch, ks] of Object.entries(act.keys)) { const o = ks.find((k) => k[2] !== interp); if (o) { bad.push(`channel ${ch} key f${o[0]} interp ${o[2]} (not ${interp})`); break; } }
const nAdd = (c.additive_layers || c.previs_layers || act.additive_layers || []).length;
if (nAdd !== P('previs_additive_layers')) bad.push(`${nAdd} additive previs layers`);
const story = [...(act.story || [])].sort((a, b) => a - b);
if (!story.length) bad.push('0 story keys');
const scalar = Object.keys(act.keys).filter((k) => typeof act.keys[k][0]?.[1] === 'number');
const valAt = (ch, f) => { let v = null; for (const k of act.keys[ch]) { if (k[0] <= f) v = k[1]; else break; } return v; };
const dist = (f, g) => { const d = scalar.map((ch) => Math.abs((valAt(ch, f) ?? 0) - (valAt(ch, g) ?? 0))).filter((x) => x > 1e-9); return d.length ? d.reduce((a, b) => a + b, 0) / d.length * 180 / Math.PI : 0; };
const dmin = P('distinct_pose_min_deg'); let nearEq = 0, firstEq = null;
for (let i = 1; i < story.length; i++) { const d = dist(story[i - 1], story[i]); if (d < dmin) { nearEq++; firstEq ??= `f${story[i - 1]}-f${story[i]} ${d.toFixed(1)} deg`; } }
if (nearEq) bad.push(`${nearEq} consecutive story keys under ${dmin} deg, first ${firstEq}`);
const hold = P('story_hold_min_frames'); const shortHold = story.findIndex((f, i) => i && f - story[i - 1] < hold);
if (shortHold > 0) bad.push(`story hold f${story[shortHold - 1]}-f${story[shortHold]} is ${story[shortHold] - story[shortHold - 1]} frames, min ${hold}`);
const gap = P('breakdown_gap_frames'); const bd = act.breakdowns || [];
for (let i = 1; i < story.length; i++) if (story[i] - story[i - 1] > gap && !bd.some((f) => f > story[i - 1] && f < story[i])) { bad.push(`no breakdown between f${story[i - 1]} and f${story[i]} (> ${gap} apart)`); break; }
const sec = (meta.frame_range[1] - meta.frame_range[0] + 1) / meta.frame_rate; const keyRate = story.length / sec;
const g = pin('golden'); const tolK = P('key_rate_vs_golden'), tolP = P('pacing_vs_golden');
if (Math.abs(keyRate / g.key_rate - 1) > tolK) bad.push(`key rate ${keyRate.toFixed(2)}/s vs golden ${g.key_rate} outside ${tolK}`);
const pacing = story.length > 1 ? (story.at(-1) - story[0]) / (story.length - 1) / meta.frame_rate : 0;
if (Math.abs(pacing / g.pacing - 1) > tolP) bad.push(`pacing ${pacing.toFixed(2)} vs golden ${g.pacing} outside ${tolP}`);
const ov = P('silhouette_overlap_max'); const arm = act.keys.hand_left ? story.find((f) => { const h = valAt('hand_left', f); return Array.isArray(h) && h[1] > 0.3; }) : undefined;
if (arm !== undefined) bad.push(`left hand folded over torso at f${arm} (overlap limit ${ov})`);
out(!bad.length, `${story.length} story keys ${keyRate.toFixed(2)}/s, ${bd.length} breakdowns, interp ${act.interp}, ${nAdd} additive${bad.length ? `; ${bad.length} faults; first offender ${bad[0]}` : ''}`);
