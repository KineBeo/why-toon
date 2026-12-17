// Shared helpers of the layout tier-1 tools. Not a gate tool itself.
// Template keys the tools read from the film's layout tree.json: params, status, signoffs, publish_dir, manifest, review_sheet, overlays, receipts, render_asserts.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadTree, resolve as resolveTemplate, filmRootOf } from './paths.mjs';

export const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

export function fail(gate, reason) {
  console.error(`FAIL ${gate} ${reason}`);
  process.exit(1);
}

// Unknown flags are refused: a tool that has no skip argument cannot be handed one.
export function parseArgs(argv, spec, gate, usage) {
  const out = { _: [] };
  const vals = new Set(spec.value ?? []);
  const bools = new Set(spec.bool ?? []);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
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
  const filmRoot = filmRootOf(args.film);
  let tree;
  try { tree = loadTree(filmRoot, args.tree); } catch (e) { fail(gate, `cannot read tree.json: ${e.message}`); }
  const laneDir = path.join(filmRoot, tree.film.root);
  const at = (key, vars = {}) => {
    try { return path.join(filmRoot, resolveTemplate(tree, key, vars)); } catch (e) { return fail(gate, `tree.json: ${e.message}`); }
  };
  return { filmRoot, tree, laneDir, at, gate };
}

export function readJson(p, gate, what) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fail(gate, `cannot read ${what} ${p}: ${e.message}`); }
}
export function readJsonOpt(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
}

export function param(params, key, gate) {
  for (const blk of [params, params.keys]) {
    if (!blk || typeof blk !== 'object' || blk[key] === undefined) continue;
    const e = blk[key];
    return e && typeof e === 'object' && !Array.isArray(e) && 'value' in e ? e.value : e;
  }
  return fail(gate, `params.json has no key ${key}`);
}
export function paramNum(params, key, gate) {
  const v = param(params, key, gate);
  return typeof v === 'number' ? v : fail(gate, `params key ${key} is ${v === null ? 'unset (null)' : 'not a number'}`);
}

export function writeFileMk(p, data) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, data);
}

export const walkFiles = (d, base = d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkFiles(path.join(d, e.name), base) : [path.relative(base, path.join(d, e.name))]));

export function toolCall(tool, argv) {
  const f = process.env.LAYOUT_TOOL_LOG;
  if (f) fs.appendFileSync(f, `${new Date().toISOString()} ${tool} ${argv.join(' ')}\n`);
}
