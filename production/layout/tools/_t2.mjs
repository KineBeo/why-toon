// Shared helpers of the layout tier-2 tools. Not a gate tool itself.
import path from 'node:path';
import { readJson, fail } from './_lib.mjs';
import { readPrevisCameras } from './camera-api.mjs';

// The locked previs: the pin of deps.json whose role starts with "previs"; returns the shot ids in order, their first and last frame, and the file hash.
export function previsShots(c, gate) {
  const deps = readJson(c.at('deps'), gate, 'deps.json');
  const pin = (deps.pins ?? []).find((p) => /^previs/.test(p.role ?? ''));
  if (!pin) fail(gate, 'deps.json has no previs pin');
  const abs = path.join(c.filmRoot, pin.path);
  const frames = readPrevisCameras(abs, pin.sha256);
  const range = {};
  for (const f of frames) { const r = (range[f.shot] ??= [f.frame, f.frame]); r[1] = f.frame; }
  return { shots: Object.keys(range), range, sha256: pin.sha256 };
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
import fs from 'node:fs';
import { sha256, walkFiles } from './_lib.mjs';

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
