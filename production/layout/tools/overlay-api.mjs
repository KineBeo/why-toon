#!/usr/bin/env node
// G84: the only way to place an overlay (badge, counter, label). The API refuses a rectangle that touches the caption band grown by the margin.
// Band: 67 % to 73.4 % of frame height (572..627 rows at 854), margin 6 px, ends inclusive (AC-layout {CAP_BAND}); params keys cap.band and cap.margin_px override.
// scan: finds every call site `placeOverlay('id', 'S1', x, y, w, h)` with literal numbers in every code file of the runner (js mjs cjs jsx ts tsx mts cts html htm), writes overlays.json from the scan and diffs it with the published one.
// Refused: any other use of the name placeOverlay (an alias, a member, a string, a definition) and a 2D screen-space element built outside it (OrthographicCamera, sizeAttenuation: false, a child added to the camera).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, context, fail, writeFileMk, readJsonOpt, walkFiles, toolCall, paramOpt } from './_lib.mjs';

const G = 'G84';
export const FRAME_H = 854;
export function bandRows(frameH = FRAME_H, band = [0.67, 0.734], margin = 6) {
  return [Math.floor(band[0] * frameH) - margin, Math.ceil(band[1] * frameH) + margin];
}
// rows y .. y+h-1 against the forbidden rows, both ends inclusive; returns an error text or null
export function refuseRect({ x, y, w, h }, frameH = FRAME_H, band, margin) {
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return `rectangle ${[x, y, w, h]} is not four numbers with a positive size`;
  const [lo, hi] = bandRows(frameH, band, margin);
  return y <= hi && y + h - 1 >= lo ? `rectangle rows ${y}..${y + h - 1} touch the caption band ${lo}..${hi}` : null;
}
export function placeOverlay(id, shot, x, y, w, h, opts = {}) {
  const err = refuseRect({ x, y, w, h }, opts.frameH, opts.band, opts.margin);
  if (err) throw new Error(`FAIL ${G} overlay ${id} in ${shot}: ${err}`);
  return { id, shot, x, y, w, h };
}

export const CODE_EXT = /\.(?:[cm]?[jt]sx?|html?)$/;
const CALL = /(?<![.\w$'"`])placeOverlay\s*\(\s*([^)]*)\)/g;
const NAME = /placeOverlay/g;
const SCREEN_SPACE = [[/\bOrthographicCamera\b/, 'an OrthographicCamera'], [/\bsizeAttenuation\s*:\s*false\b/, 'a sprite with sizeAttenuation: false'], [/\b(?:camera|cam)\.add\s*\(/, 'an object added to the camera']];
export function scanSource(src, file) {
  const found = [], bad = [];
  const lineOf = (i) => src.slice(0, i).split('\n').length;
  const calls = new Set([...src.matchAll(CALL)].map((m) => m.index));
  for (const m of src.matchAll(NAME)) {
    if (calls.has(m.index)) continue;
    const ls = src.lastIndexOf('\n', m.index) + 1, text = src.slice(ls, src.indexOf('\n', m.index) < 0 ? undefined : src.indexOf('\n', m.index));
    if (/^\s*(?:import|export)\b/.test(text)) continue;
    bad.push(`${file}:${lineOf(m.index)} placeOverlay is used as an alias, member, string or definition, not as a literal call`);
  }
  for (const [re, what] of SCREEN_SPACE) { const m = src.match(re); if (m) bad.push(`${file}:${lineOf(m.index)} ${what} is a 2D screen-space element: place it only through placeOverlay`); }
  for (const m of src.matchAll(CALL)) {
    const args = m[1].split(',').map((s) => s.trim());
    const line = lineOf(m.index);
    const [id, shot] = args.slice(0, 2).map((s) => s.match(/^(['"`])(.*)\1$/)?.[2]);
    const nums = args.slice(2, 6).map((x) => (x === '' ? NaN : Number(x)));
    if (!id || !shot || args.length < 6 || nums.some((n) => !Number.isFinite(n))) bad.push(`${file}:${line} placeOverlay arguments are not literals`);
    else found.push({ id, shot, x: nums[0], y: nums[1], w: nums[2], h: nums[3], at: `${file}:${line}` });
  }
  return { found, bad };
}

function main(argv) {
  const USAGE = `usage: node overlay-api.mjs [--film <root>] [--tree <rel>] --version v001 --src <scene code dir> [--write]
Scans the scene code for every placeOverlay call, refuses any rectangle in the caption band, and diffs the scan with the published overlays.json (tree key overlays).
--write writes the scan as overlays.json (the only way it is written). Exit 1 with "FAIL G84 <reason>".`;
  const a = parseArgs(argv, { value: ['film', 'tree', 'version', 'src'], bool: ['write'] }, G, USAGE);
  if (!a.version || !a.src) fail(G, 'needs --version and --src');
  const c = context(a, G);
  const params = readJsonOpt(c.at('params'));
  const pv = (k) => paramOpt(params, k);
  const band = Array.isArray(pv('cap.band')) ? pv('cap.band') : undefined, margin = Number.isFinite(pv('cap.margin_px')) ? pv('cap.margin_px') : undefined;
  const files = walkFiles(a.src).filter((f) => CODE_EXT.test(f)).sort();
  const all = [], bad = [];
  for (const f of files) { const r = scanSource(fs.readFileSync(path.join(a.src, f), 'utf8'), f); all.push(...r.found); bad.push(...r.bad); }
  console.log(`scanned ${files.length} files, ${all.length} overlay call sites`);
  if (!files.length) fail(G, 'scanned 0 files');
  if (bad.length) fail(G, `${bad.length} problems; first: ${bad[0]}`);
  for (const o of all) { const e = refuseRect(o, FRAME_H, band, margin); if (e) fail(G, `${o.at} overlay ${o.id} in ${o.shot}: ${e}`); }
  const gen = JSON.stringify({ version: a.version, overlays: all.map(({ at, ...r }) => r) }, null, 1) + '\n';
  const out = c.at('overlays', { version: a.version });
  if (a.write) { writeFileMk(out, gen); toolCall('overlay-api', argv); console.log(`PASS ${G} wrote ${out}`); return; }
  if (!fs.existsSync(out)) fail(G, `no published overlays.json at ${out} to diff with`);
  if (fs.readFileSync(out, 'utf8') !== gen) fail(G, 'overlays.json differs from the scan of the scene code: a hand-made entry or a missing call site');
  console.log(`PASS ${G} ${all.length} overlays match the scan, none in the caption band`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
