#!/usr/bin/env node
// Step ENTRY and EXIT gates: G24 (00 EXIT) G26 (01 ENTRY) G42 (01 EXIT) G44 (02 ENTRY) G60 (02 EXIT) G62 (03 ENTRY) G77 (03 EXIT) G79 (04 ENTRY) G93 (04 EXIT) G95 (05 ENTRY) G116 (06 ENTRY) G133 (07 ENTRY)
// G149 (08 ENTRY) G172 (09 ENTRY) G193 (09 EXIT, the final delivery: reviewer verdict plus Kai's final sign-off). Which step and which side a gate id means is read from the "- Gates: ENTRY G.., EXIT G.., planted faults G.." line of each step in the AC.
// Step table (SOP Input and Output lines; paths are tree.json template keys, never typed paths): STEPS below.
// ENTRY: every input exists at its tree.json path (a directory input must hold at least one file); every upstream step of the AC dependency table is approved: its frame sheet
//   review/sheets/<step>-<vNNN>.png exists and the reviewer verdict review/verdicts/<step>-<vNNN>.json is PASS on that sheet's sha256 (AC-look v8).
// EXIT: every Output exists; the step's own sheet is signed the same way (step 09, the final delivery, also needs Kai's final sign-off on the video); status.json has the version; and every gate of the step (the AC range of the step, its pyramid gates, its
//   planted-fault gate) PASSed, for every scope of its kind, in ONE tester run (one qc/<date>-<run>-*), except the deferred checks, which block at a later gate (AC deferred table), and the EXIT itself.
// Call shape of check.sh: node entry-exit.mjs <film-root> <G-id> film:all <vNNN>.
import { begin, fail, fs, path, readJsonOpt, sha256 } from './_gate.mjs';
import { gateTable, acInfo, qcLogs, scopesFor, shotList } from './_steps.mjs';
import { reviewerVerdict } from '../_lib.mjs';

const b = begin('entry-exit.mjs', ['G24', 'G26', 'G42', 'G44', 'G60', 'G62', 'G77', 'G79', 'G93', 'G95', 'G116', 'G133', 'G149', 'G172', 'G193'], 'Scope film:all. ENTRY: inputs exist and upstream steps are signed. EXIT: outputs exist, the step sheet is signed, every gate of the step PASSed in one run.');
const { c, gate, version } = b;
if (b.kind !== 'film') fail(gate, 'scope must be film:all');

// kind: f file, d directory with at least one file, S every shot, A every asset of the handoff, SF every style-frame shot of params look.film.style_frames, GV every golden_id video, tk = tree.json key
const f = (key, vars = {}) => ({ type: 'f', key, vars });
const d = (key, vars) => ({ type: 'd', key, vars });
const perShot = (key) => ({ type: 'S', key });
const STEPS = {
  '00': { needs: [], in: [f('handoff_manifest'), f('sizes'), f('masks_spec')], out: [f('lookdev_scene'), f('lookdev_changes'), perShot('lookdev_grey')] },
  '01': { needs: ['00'], in: [f('lookdev_scene')], out: [f('style_refs'), f('style_visual_bible'), f('style_looktarget'), f('style_golden'),
    f('style_moodboard_image'), f('style_moodboard_sources'), { type: 'SF', key: 'style_frame' }, { type: 'GV', key: 'style_golden_video' }] },
  '02': { needs: ['01'], in: [f('style_visual_bible'), f('style_looktarget')], out: [f('color_script_strip'), f('color_script_shots')] },
  '03': { needs: ['02'], in: [f('color_script_shots'), f('params')], out: [f('pipeline_json'), f('pipeline_checker')] },
  '04': { needs: ['01', '03'], in: [f('pipeline_json'), f('style_visual_bible')], out: [{ type: 'd', key: 'material_file', firstMaterial: true }, f('resource_provenance'), f('resource_swatch')] },
  '05': { needs: ['03', '04'], in: [f('pipeline_json'), f('resource_provenance'), f('handoff_manifest')], out: [f('assignment_report'), d('assignment_shot_frame')] },
  '06': { needs: ['00', '01', '04', '05'], in: [f('lookdev_scene'), f('resource_provenance'), f('assignment_report')], out: [{ type: 'A', key: 'lookdev_asset_sheet' }] },
  '07': { needs: ['06', '02'], in: [{ type: 'A', key: 'lookdev_asset_sheet' }, f('color_script_shots')], out: [f('lighting_rig'), perShot('lighting_lit')] },
  '08': { needs: ['07', '01'], in: [f('lighting_rig'), { type: 'SF', key: 'style_frame' }], out: [f('toon'), f('toon_test_frame')] },
  '09': { needs: ['07', '08', '02', '01'], in: [f('lighting_rig'), f('toon'), f('color_script_strip')], out: [perShot('grade'), perShot('frame_log')] },
};
const DEFERRED = new Set(['G18', 'G19', 'G39', 'G64', 'G65', 'G67', 'G70']); // AC "Deferred checks" table: each is blocked by one later gate

const ac = acInfo(c);
const stepOf = Object.entries(ac.steps).find(([, s]) => s.entry === gate || s.exit === gate);
if (!stepOf) fail(gate, `the AC names no step with ENTRY or EXIT ${gate}`);
const [step, info] = stepOf;
const isEntry = info.entry === gate;
const S = STEPS[step] ?? fail(gate, `no step table for step ${step}`);
const rel = (p) => path.relative(c.filmRoot, p);
const missing = [];
const expand = (it) => {
  const vv = { version };
  if (it.type === 'S') return shotList(c).map((shot) => ({ p: c.at(it.key, { ...vv, shot }), kind: 'f' }));
  if (it.type === 'SF') { // the film's style-frame shots: params look.film.style_frames (a film value, never typed in core)
    const e = readJsonOpt(c.at('params'))?.look?.['film.style_frames'];
    const shots = [...new Set(String(e?.value_text ?? e?.value ?? '').match(/\bS\d+\b/g) ?? [])];
    if (!shots.length) { missing.push('params look.film.style_frames names no shot'); return []; }
    return shots.map((shot) => ({ p: c.at(it.key, { ...vv, shot }), kind: 'f' }));
  }
  if (it.type === 'GV') { // every golden reference video of the film tree's golden_id list (SOP 01 K5, G32)
    const ids = c.tree.variables.golden_id;
    if (!Array.isArray(ids) || !ids.length) { missing.push('tree.json variables.golden_id lists no golden reference'); return []; }
    return ids.map((golden_id) => ({ p: c.at(it.key, { ...vv, golden_id }), kind: 'f' }));
  }
  if (it.type === 'A') {
    const h = readJsonOpt(c.at('handoff_manifest'));
    const ids = (h?.assets ?? []).map((x) => (typeof x === 'string' ? x : x.id ?? x.asset)).filter(Boolean);
    if (!ids.length) { missing.push('handoff.json lists no asset'); return []; }
    return ids.map((asset) => ({ p: c.at(it.key, { ...vv, asset }), kind: 'f' }));
  }
  const vars = { ...vv, shot: 'S1', ...(it.vars ?? {}) };
  if (it.firstMaterial) { // read only by the rows that need it (step 04 EXIT): a tree with no material list still runs every other gate
    const mats = c.tree.variables.material;
    if (!Array.isArray(mats) || !mats.length) fail(gate, 'no material in tree.json variables (the material list the film approves)');
    vars.material = mats[0];
  }
  const p = c.at(it.key, vars);
  return [{ p: it.type === 'd' ? path.dirname(p) : p, kind: it.type }];
};
const checkItems = (items, label) => {
  let n = 0;
  for (const it of items) for (const x of expand(it)) {
    n++;
    if (x.kind === 'd') { let names = []; try { names = fs.readdirSync(x.p); } catch { /* missing */ } if (!names.length) missing.push(`${label} folder ${rel(x.p)} is empty or missing`); }
    else if (!fs.existsSync(x.p)) missing.push(`${label} ${rel(x.p)} is missing`);
  }
  return n;
};

// AC-look v8, Kai 17/12 "ok chạy hết" (final-only review): a step is signed when an independent reviewer's verdict PASS names its sheet sha256
// (reviewerVerdict in _lib.mjs). Kai's eye stays in one place, the final delivery: step 09 EXIT also needs Kai's entry in the sign-off copy of
// pins.json, kind "final", this version, bound to the sha256 of the 10-shot delivery video at 480x854 (tree key review_delivery_video).
const signed = (st) => reviewerVerdict(c, st, version);
const kaiFinal = () => {
  const video = c.at('review_delivery_video', { version });
  if (!fs.existsSync(video)) return `final delivery video ${rel(video)} is missing`;
  const pins = readJsonOpt(c.at('pins'));
  const raw = pins?.signoffs_copy ?? pins?.signoffs;
  const j = raw && readJsonOpt(path.resolve(c.filmRoot, raw));
  const entries = Array.isArray(j) ? j : (j?.entries ?? null);
  if (!entries) return 'pins.json has no readable sign-off copy for Kai\'s final sign-off';
  const h = sha256(fs.readFileSync(video));
  const e = entries.find((x) => x.kind === 'final' && x.version === version && x.video_sha256 === h);
  if (!e) return `no Kai final sign-off entry for ${version} bound to the delivery video sha256 ${h.slice(0, 12)}`;
  if (!e.quote || !e.message_id) return 'Kai final sign-off entry has no verbatim quote or message id';
  return null;
};
const FINAL_STEP = '09';

let msg;
if (isEntry) {
  const n = checkItems(S.in, `step ${step} input`);
  for (const up of S.needs) { const r = signed(up); if (r) missing.push(`upstream ${r}`); }
  if (missing.length) fail(gate, `step ${step} ENTRY: ${missing.join('; ')}`);
  msg = `step ${step} ENTRY: ${n} inputs exist, upstream step(s) ${S.needs.join(', ') || 'none (other lanes)'} carry a reviewer verdict PASS on their sheet hash`;
} else {
  const n = checkItems(S.out, `step ${step} output`);
  const r = signed(step); if (r) missing.push(r);
  if (step === FINAL_STEP) { const k = kaiFinal(); if (k) missing.push(k); }
  const st = readJsonOpt(c.at('status'))?.versions?.[version];
  if (!st) missing.push(`status.json has no entry for ${version}`);
  // every gate of the step in one tester run
  const table = gateTable(c);
  const kindOf = Object.fromEntries(table.map((t) => [t.id, t.scope]));
  const num = (g) => Number(g.slice(1));
  const required = new Set([...table.map((t) => t.id).filter((g) => num(g) >= info.from && num(g) <= info.to), ...info.pyramid, info.planted]);
  for (const g of [...required]) if (g === gate || DEFERRED.has(g)) required.delete(g);
  const pairs = [];
  for (const g of required) { const k = kindOf[g]; if (!k) { missing.push(`${g} is not in the check.sh table`); continue; } for (const s of scopesFor(c, k)) pairs.push(`${g}|${s}`); }
  const runs = {};
  for (const l of qcLogs(c, version)) if (l.pass) (runs[`${l.date}-${l.run}`] ??= new Set()).add(`${l.gate}|${l.scope}`);
  let best = { key: null, miss: pairs };
  for (const [k, set] of Object.entries(runs)) { const m = pairs.filter((p) => !set.has(p)); if (m.length < best.miss.length || !best.key) best = { key: k, miss: m }; }
  if (best.miss.length) missing.push(`${best.miss.length} of ${pairs.length} gate and scope pairs of step ${step} have no PASS in one tester run${best.key ? ` (best run ${best.key})` : ' (no PASS log at all)'}: ${best.miss.slice(0, 6).join(', ')}${best.miss.length > 6 ? ', ...' : ''}`);
  if (missing.length) fail(gate, `step ${step} EXIT: ${missing.join('; ')}`);
  msg = `step ${step} EXIT: ${n} outputs exist, step sheet reviewer verdict PASS${step === FINAL_STEP ? ' and Kai final sign-off on the delivery video' : ''}, ${pairs.length} gate and scope pairs PASS in run ${best.key}, deferred ${[...DEFERRED].filter((g) => num(g) >= info.from && num(g) <= info.to).join(' ') || 'none'} left to their later gate`;
}
console.log(`PASS ${gate} ${msg}`);
