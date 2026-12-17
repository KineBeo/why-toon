// Shared helpers of the layout tier-1 tools. Not a gate tool itself.
// Template keys the tools read from the film's layout tree.json: params, status, signoffs, publish_dir, manifest, review_sheet, overlays, receipts, render_asserts, deps.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadTree, resolve as resolveTemplate, filmRootOf, readDeps } from './paths.mjs';

export const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

export function fail(gate, reason) {
  console.error(`FAIL ${gate} ${reason}`);
  process.exit(1);
}

// Unknown flags are refused: a tool that has no skip argument cannot be handed one.
export function parseArgs(argv, specIn, gate, usage = `usage: see the header of the tool; exit 1 with "FAIL ${gate} <reason>"`) {
  const spec = Array.isArray(specIn) ? { value: specIn } : specIn;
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

export const filmPath = (p) => (path.isAbsolute(p) || !process.env.LEMO_FILM ? p : path.join(process.env.LEMO_FILM, p));

export function readJson(p, gate, what) {
  try { return JSON.parse(fs.readFileSync(filmPath(p), 'utf8')); } catch (e) { return fail(gate, `cannot read ${what} ${p}: ${e.message}`); }
}
export function readJsonOpt(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
}

export function paramOpt(params, key) {
  for (const blk of [params?.keys, params]) {
    if (!blk || typeof blk !== 'object' || blk[key] === undefined) continue;
    const e = blk[key];
    return e && typeof e === 'object' && !Array.isArray(e) && 'value' in e ? e.value : e;
  }
  return undefined;
}
export function param(params, key, gate) {
  const v = paramOpt(params, key);
  return v === undefined ? fail(gate, `params.json has no key ${key}`) : v;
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

export const need = (args, keys, gate) => { for (const k of keys) if (args[k] === undefined) fail(gate, `--${k} is required`); };
export const num = (s, gate, what) => { const v = typeof s === 'string' && s.trim() === '' ? NaN : Number(s); return Number.isFinite(v) ? v : fail(gate, `${what} is not a number: ${s}`); };
export const vec = (s, n, gate, what) => {
  const a = String(s).split(',').map((x) => (x.trim() === '' ? NaN : Number(x)));
  return a.length === n && a.every(Number.isFinite) ? a : fail(gate, `${what} needs ${n} comma-separated numbers: ${s}`);
};
export const finiteVec = (a, n, gate, what) => (Array.isArray(a) && a.length === n && a.every((v) => typeof v === 'number' && Number.isFinite(v)) ? a : fail(gate, `${what} needs ${n} finite numbers, got ${JSON.stringify(a)}`));
export const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
export const isMain = (url) => process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(new URL(url).pathname);
export const out = (p, data) => writeFileMk(filmPath(p), JSON.stringify(data, null, 1));
export const posix = (p) => p.split(path.sep).join('/');

// The film's data.json is trusted only when deps.json pins its sha256 (the film lock list); an unpinned or changed previs is FAIL.
export function lockedPrevis(c, previsArg, gate) {
  const abs = path.resolve(c.filmRoot, previsArg);
  const rel = posix(path.relative(c.filmRoot, abs));
  const pin = readDeps(c.filmRoot).pins.find((p) => path.resolve(c.filmRoot, p.path) === abs);
  if (!pin || !pin.sha256) return fail(gate, `${rel} has no sha256 pin in deps.json: the locked previs hash is mandatory`);
  let raw;
  try { raw = fs.readFileSync(abs); } catch (e) { return fail(gate, `cannot read previs ${rel}: ${e.message}`); }
  if (sha256(raw) !== pin.sha256) return fail(gate, `previs ${rel} sha256 ${sha256(raw)} is not the pinned ${pin.sha256}`);
  const D = JSON.parse(raw);
  if (!D.A?.cam || !D.A.segs || !D.A.segIds) return fail(gate, 'previs data.json has no A.cam, A.segs, A.segIds');
  if (!Number.isFinite(D.FPS) || D.FPS <= 0) return fail(gate, 'previs data.json has no FPS');
  return { D, sha: pin.sha256, rel };
}
export const shotFrames = (A, shot) => A.cam.map((_, f) => f).filter((f) => A.segIds[A.segs[f]] === shot);

// Hash of a published version folder computed from the files now on disk (CHANGE.json and tree-hash.txt are not part of it).
export function publishedTreeHash(dir) {
  const files = walkFiles(dir).filter((f) => f !== 'CHANGE.json' && f !== 'tree-hash.txt').sort();
  return { files, hash: sha256(files.map((f) => `${f} ${sha256(fs.readFileSync(path.join(dir, f)))}`).join('\n')) };
}

// A version is the next one after the highest published folder next to publish_dir; a gap or a re-use is refused.
export function assertNextVersion(c, version, gate) {
  const parent = path.dirname(c.at('publish_dir', { version: 'v000' }));
  const have = fs.existsSync(parent) ? fs.readdirSync(parent).map((n) => n.match(/^v(\d{3})(?:$|\.)/)?.[1]).filter(Boolean).map(Number) : [];
  const want = Math.max(0, ...have) + 1;
  if (Number(version.slice(1)) !== want) fail(gate, `${version} is not the next version: the next one is v${String(want).padStart(3, '0')} (no gaps, no re-use)`);
}
