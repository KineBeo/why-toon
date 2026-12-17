// Shared helpers of the layout tools (tier 1 and tier 2). Not a gate tool itself.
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

// ---- tier 2 helpers ----
// The locked previs: the pin of deps.json whose role starts with "previs"; returns the shot ids in order, their first and last frame, and the file hash.
export function previsShots(c, gate) {
  const deps = readJson(c.at('deps'), gate, 'deps.json');
  const pin = (deps.pins ?? []).find((p) => /^previs/.test(p.role ?? ''));
  if (!pin) fail(gate, 'deps.json has no previs pin');
  const { D, sha } = lockedPrevis(c, pin.path, gate);
  const range = {};
  D.A.cam.forEach((_, f) => { const s = D.A.segIds[D.A.segs[f]]; const r = (range[s] ??= [f, f]); r[1] = f; });
  return { shots: Object.keys(range), range, sha256: sha };
}

export const isVec3 = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x));

// Prints the findings (first 40) and the FAIL line when there are more than the allowed count; else prints the PASS line.
export function verdict(G, scanned, bad, allowed, what) {
  console.log(`scanned ${scanned}`);
  if (!scanned) fail(G, 'scanned 0 items');
  if (bad.length > allowed) {
    for (const b of bad.slice(0, 40)) console.error(`FAIL ${G} ${b}`);
    fail(G, `${bad.length} findings, ${allowed} allowed${bad.length > 40 ? ' (first 40 shown)' : ''}`);
  }
  console.log(`PASS ${G} ${what}: scanned ${scanned}, ${bad.length} findings`);
}

// Pins: what the lane pins, shared by pins-propose (writes) and sign-verify (recomputes).
export const FILM_PINS = ['params.json', 'tree.json', 'check.sh', 'deps.json', 'name-allow.json', 'acceptance-criteria/AC-layout.md', 'acceptance-criteria/AC-layout.files.json'];
export const CORE_PIN_DIRS = ['tools', 'lint', 'schema', 'formal', 'render', 'sop'];
const CORE_LABEL = 'core:production/layout/';

export function acKeyTableSha(acText) {
  const lines = acText.split('\n');
  const start = lines.findIndex((l) => l.startsWith('| Key | Value | Unit | Bound | Source |'));
  if (start < 0) return null;
  let end = start + 2;
  while (end < lines.length && lines[end].startsWith('|')) end++;
  return sha256(lines.slice(start, end).join('\n'));
}
export const gateCount = (checkSh) => new Set([...checkSh.matchAll(/^(G\d+) /gm)].map((m) => m[1])).size;

// Returns {files:[{path,sha256}], missing:[path]} for the film pins and every file under the core pin folders.
export function collectPins(c, coreLayout) {
  const files = [], missing = [];
  for (const rel of FILM_PINS) {
    const abs = path.join(c.laneDir, rel);
    if (fs.existsSync(abs)) files.push({ path: `film:${path.relative(c.filmRoot, abs)}`, sha256: sha256(fs.readFileSync(abs)) }); else missing.push(`film:${path.relative(c.filmRoot, abs)}`);
  }
  for (const d of CORE_PIN_DIRS) {
    const dir = path.join(coreLayout, d);
    if (fs.existsSync(dir)) for (const f of walkFiles(dir).sort()) files.push({ path: `${CORE_LABEL}${d}/${f}`, sha256: sha256(fs.readFileSync(path.join(dir, f))) });
  }
  return { files: files.sort((x, y) => (x.path < y.path ? -1 : 1)), missing };
}
export const hashOfPin = (p, c, coreLayout) => {
  const [side, rel] = [p.slice(0, p.indexOf(':')), p.slice(p.indexOf(':') + 1)];
  const abs = side === 'film' ? path.join(c.filmRoot, rel) : path.join(coreLayout, rel.slice(CORE_LABEL.length - 5));
  return fs.existsSync(abs) ? sha256(fs.readFileSync(abs)) : null;
};

// params.json follows schema/params.schema.json: every key has a value (null only with an open id), unit, bound and source.
export function validateParams(params) {
  const bad = [];
  const keys = params?.keys;
  if (!keys || typeof keys !== 'object' || !Object.keys(keys).length) return ['params.json has no keys'];
  for (const [k, e] of Object.entries(keys)) {
    if (!e || typeof e !== 'object') { bad.push(`${k} is not an object`); continue; }
    if (e.value === undefined || e.value === '') bad.push(`${k} has no value`);
    if (e.value === null && !(typeof e.open === 'string' && e.open)) bad.push(`${k} is unset (null) with no open id`);
    for (const f of ['unit', 'bound', 'source']) if (typeof e[f] !== 'string' || !e[f]) bad.push(`${k} has no ${f}`);
  }
  return bad;
}

// What a tester signs on a receipts file: the sha256 of its version, shot and receipts (not the signed and signature fields).
export const receiptsDigest = (r) => sha256(JSON.stringify({ version: r.version, shot: r.shot, receipts: r.receipts }));
