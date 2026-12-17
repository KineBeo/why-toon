// Shared helpers of the tier-1 construction tools. Not a gate tool itself.
// Template keys the tools read from tree.json (film side, root production/look): params, status, status_history, pins,
//   shot_manifest (shots/{shot}.json), mask_dir (masks/{version}/{shot}), house_colours (assignment/{version}/houses-{shot}.json),
//   material_file (resource-pack/{version}/materials/{material}.json), rig_file (lighting/{version}/rig.json),
//   review_sheet (review/sheets/{step}-{version}.png), sheet_out (review/{version}/{name}.png), publish_dir (review/{version} family root: {family}/{version}),
//   qc_log (qc/{date}-{run}-{gate}/log.txt).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadTree, resolve as resolveTemplate } from './paths.mjs';

export const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

export function fail(gate, reason) {
  console.error(`FAIL ${gate} ${reason}`);
  process.exit(1);
}

// Unknown flags are refused: a tool that has no colour argument cannot be handed one.
export function parseArgs(argv, spec, gate, usage) {
  const out = { _: [], rest: [] };
  const vals = new Set(spec.value ?? []);
  const bools = new Set(spec.bool ?? []);
  bools.add('help');
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') { out.rest = argv.slice(i + 1); break; }
    if (!a.startsWith('--')) { out._.push(a); continue; }
    const k = a.slice(2);
    if (k === 'help') { console.log(usage); process.exit(0); }
    if (bools.has(k)) out[k] = true;
    else if (vals.has(k)) {
      if (i + 1 >= argv.length) fail(gate, `--${k} needs a value`);
      out[k] = argv[++i];
    } else fail(gate, `this tool has no argument --${k}`);
  }
  return out;
}

export function context(args, gate) {
  const filmRoot = path.resolve(args.film ?? process.cwd());
  let tree;
  try { tree = loadTree(filmRoot); } catch (e) { fail(gate, `cannot read tree.json: ${e.message}`); }
  const laneDir = path.join(filmRoot, tree.film.root);
  const at = (key, vars = {}) => {
    try { return path.join(filmRoot, resolveTemplate(tree, key, vars)); }
    catch (e) { return fail(gate, `tree.json: ${e.message}`); }
  };
  return { filmRoot, tree, laneDir, at, gate };
}

const readJson = (p, gate, what) => {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fail(gate, `cannot read ${what} ${p}: ${e.message}`); }
};
export { readJson };

// Optional reads: null when the file or key is absent. They never call process.exit, so a caller's try/catch is not needed.
export function readJsonOpt(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
}
// Ids of every written frame of one shot's mask pass: union of masks/<version>/<shot>/<frame>.ids.json, [] when none is written yet.
export function readMaskIds(dir) {
  let names = [];
  try { names = fs.readdirSync(dir).filter((f) => f.endsWith('.ids.json')).sort(); } catch { return null; }
  if (!names.length) return null;
  const seen = new Map();
  for (const n of names) for (const i of (readJsonOpt(path.join(dir, n))?.ids ?? [])) if (!seen.has(i.id)) seen.set(i.id, i);
  return [...seen.values()];
}
export function paramOpt(params, key) {
  const short = key.replace(/^look\./, '');
  for (const blk of [params, params.look, params.keys, params.lane, params.params]) {
    if (!blk || typeof blk !== 'object') continue;
    for (const k of [key, short]) {
      if (blk[k] === undefined) continue;
      const e = blk[k];
      if (e && typeof e === 'object' && !Array.isArray(e) && 'value' in e) return { value: e.value, text: String(e.value_text ?? e.value) };
      return { value: e, text: String(e) };
    }
  }
  return null;
}

export function loadParams(c) { return readJson(c.at('params'), c.gate, 'params.json'); }

// One key of params.json, whatever block holds it. Returns { value, text }.
export function param(params, key, gate) {
  const short = key.replace(/^look\./, '');
  for (const blk of [params, params.look, params.keys, params.lane, params.params]) {
    if (!blk || typeof blk !== 'object') continue;
    for (const k of [key, short]) {
      if (blk[k] === undefined) continue;
      const e = blk[k];
      if (e && typeof e === 'object' && !Array.isArray(e) && 'value' in e) return { value: e.value, text: String(e.value_text ?? e.value) };
      return { value: e, text: String(e) };
    }
  }
  return fail(gate, `params.json has no key ${key}`);
}
export function paramNum(params, key, gate) {
  const { value, text } = param(params, key, gate);
  if (typeof value === 'number') return value;
  const m = String(text).match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : fail(gate, `params key ${key} has no number`);
}
export function paramRange(params, key, gate) {
  const { value, text } = param(params, key, gate);
  if (Array.isArray(value) && value.length === 2) return value.map(Number);
  const m = String(text).match(/(-?\d+(?:\.\d+)?)\s*(?:to|-)\s*(-?\d+(?:\.\d+)?)/);
  return m ? [Number(m[1]), Number(m[2])] : fail(gate, `params key ${key} is not a range`);
}

export function writeFileMk(p, data) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, data);
}

// Builder runs write an unsigned record; only the tester signs it (AC {SIGNATURE}).
export function unsignedRecord(tool, version, inputHash, outBytes) {
  return { tool, version, input_sha256: inputHash, output_sha256: sha256(outBytes), signed: false, signature: null };
}

// AC-look v8, Kai 17/12 "ok chạy hết" (final-only review): a step sheet is signed by an independent reviewer's verdict, not by Kai.
// review_verdict (review/verdicts/{step}-{version}.json) = { step, version, verdict: "PASS"|"FAIL", reviewer_id, sheet_sha256,
//   compared_with: { kai_target_sha256, visual_bible_sha256, golden_sha256 }, notes }, beside review_verdict_mark (the marked image).
// The builder id is the "builder <id>" line of the sheet's .sha256 sidecar, written by sheet.mjs --builder. Returns null when signed, else the reason.
export function reviewerVerdict(c, step, version) {
  const sheet = c.at('review_step_sheet', { step, version });
  if (!fs.existsSync(sheet)) return `step ${step} sheet ${path.relative(c.filmRoot, sheet)} is missing: a verdict without a sheet is refused`;
  const vf = c.at('review_verdict', { step, version });
  const v = readJsonOpt(vf);
  if (!v) return `step ${step} has no reviewer verdict ${path.relative(c.filmRoot, vf)}`;
  if (String(v.step) !== String(step) || v.version !== version) return `verdict ${path.relative(c.filmRoot, vf)} names step ${v.step} ${v.version}, not ${step} ${version}`;
  if (v.verdict !== 'PASS') return `step ${step} reviewer verdict is ${v.verdict ?? 'missing'}, not PASS`;
  const h = sha256(fs.readFileSync(sheet));
  if (v.sheet_sha256 !== h) return `step ${step} verdict sheet_sha256 ${String(v.sheet_sha256).slice(0, 12)} is not the sheet sha256 ${h.slice(0, 12)}`;
  const side = `${sheet}.sha256`;
  const sideText = fs.existsSync(side) ? fs.readFileSync(side, 'utf8') : '';
  if (sideText.split(/\s+/)[0] !== h) return `step ${step} sheet sidecar ${path.basename(side)} is missing or does not hold the sheet sha256`;
  const builder = sideText.match(/^builder\s+(\S+)/m)?.[1];
  if (!builder) return `step ${step} sheet sidecar records no builder id, so reviewer independence cannot be checked`;
  if (!v.reviewer_id) return `step ${step} verdict has no reviewer_id`;
  if (v.reviewer_id === builder) return `step ${step} verdict was written by the builder ${builder}; the reviewer must be another agent`;
  if (!fs.existsSync(c.at('review_verdict_mark', { step, version }))) return `step ${step} verdict has no marked image`;
  const targets = { kai_target_sha256: 'style_kai_target', visual_bible_sha256: 'style_visual_bible', golden_sha256: 'style_golden' };
  for (const [k, key] of Object.entries(targets)) {
    const p = c.at(key, { version });
    if (!fs.existsSync(p)) return `target ${path.relative(c.filmRoot, p)} is missing`;
    if (v.compared_with?.[k] !== sha256(fs.readFileSync(p))) return `step ${step} verdict compared_with.${k} is not the sha256 of ${path.basename(p)}`;
  }
  return null;
}

export function toolCall(tool, argv) {
  const f = process.env.LOOK_TOOL_LOG;
  if (f) fs.appendFileSync(f, `${new Date().toISOString()} ${tool} ${argv.join(' ')}\n`);
}

// colour maths
export const HEX = /#[0-9a-fA-F]{6}\b/g;
export function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export function rgbToHex([r, g, b]) {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}
export function hsv(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: mx ? d / mx : 0, v: mx };
}
export function fromHsv(h, s, v) {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return rgbToHex([(r + m) * 255, (g + m) * 255, (b + m) * 255]);
}
export const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export function luma(hex) { const [r, g, b] = hexToRgb(hex); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); }

export function kelvinToRgb(k) { // Tanner Helland fit, 1000 to 40000 K
  const t = k / 100;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return rgbToHex([r, g, b]);
}
