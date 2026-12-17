#!/usr/bin/env node
// G87: the only render entry point. It loads the asserts module named by tree key render_asserts and runs it on every frame, always: there is no flag,
// env var or option that skips it (an unknown flag is refused, no env var is read). Each frame gets a receipt (frame, assert ids, frame sha256).
// A receipt written here is unsigned; --check passes only when the tester signature verifies (sign-verify.mjs --receipts: the signature is the digest of the receipts and signoffs.jsonl holds it) and there is one receipt per frame of the shot in the locked previs.
// asserts module: export const assertIds = [...]; export function run({ shot, frame, png }) -> { failures: [{ id, message }] }
// renderer module: export async function renderFrame({ shot, frame }) -> Buffer (png bytes)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseArgs, context, fail, sha256, writeFileMk, readJson, toolCall, lockedPrevis, shotFrames } from './_lib.mjs';

const G = 'G87';
const USAGE = `usage: node render-entry.mjs [--film <root>] [--tree <rel>] --version v001 --shot S1 --frames 0,30,60 --renderer <module> --out <frame dir>
       node render-entry.mjs [--film <root>] [--tree <rel>] --version v001 --shot S1 --check --previs <data.json pinned in deps.json>
Renders each frame, runs every assert of tree key render_asserts, writes frames and receipts (tree key receipts). Exit 1 with "FAIL G87 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'tree', 'version', 'shot', 'frames', 'renderer', 'out', 'previs'], bool: ['check'] }, G, USAGE);
if (!a.version || !a.shot) fail(G, 'needs --version and --shot');
const c = context(a, G);
const receiptPath = c.at('receipts', { version: a.version, shot: a.shot });

if (a.check) {
  if (!a.previs) fail(G, 'needs --previs: the receipt count is compared with the frame count of the shot');
  const { D } = lockedPrevis(c, a.previs, G);
  const want = shotFrames(D.A, a.shot);
  if (!want.length) fail(G, `shot ${a.shot} has no frames in the locked previs`);
  const r = readJson(receiptPath, G, 'receipts');
  const list = r.receipts ?? [];
  console.log(`scanned ${list.length}`);
  if (!list.length) fail(G, 'scanned 0 receipts: the shot was rendered with no assert receipt');
  for (const x of list) if (!x.assert_ids?.length || !x.frame_sha256) fail(G, `frame ${x.frame} has no assert ids or hash`);
  if (list.length !== want.length || list.some((x, i) => x.frame !== want[i])) fail(G, `${list.length} receipts for ${want.length} frames of ${a.shot}: every frame needs one receipt`);
  if (!r.signed || !r.signature) fail(G, 'receipts are unsigned: the tester must re-render a sample and sign (a builder receipt never passes)');
  const v = spawnSync('node', [fileURLToPath(new URL('./sign-verify.mjs', import.meta.url)), '--film', c.filmRoot, ...(a.tree ? ['--tree', a.tree] : []), '--receipts', receiptPath], { encoding: 'utf8' });
  if (v.status !== 0) fail(G, `the tester signature does not verify: ${(v.stderr || v.stdout).trim().split('\n').pop()}`);
  console.log(`PASS ${G} ${list.length} receipts signed`);
  process.exit(0);
}
for (const k of ['frames', 'renderer', 'out']) if (!a[k]) fail(G, `needs --${k}`);
const frames = a.frames.split(',').map(Number);
if (!frames.length || new Set(frames).size !== frames.length || a.frames.split(',').some((x) => x.trim() === '') || frames.some((n) => !Number.isInteger(n) || n < 0)) fail(G, `--frames ${a.frames} is not a list of frame numbers`);
const assertsFile = c.at('render_asserts');
if (!fs.existsSync(assertsFile)) fail(G, `asserts module ${assertsFile} does not exist: rendering without asserts is refused`);
const asserts = await import(pathToFileURL(assertsFile).href);
if (!Array.isArray(asserts.assertIds) || !asserts.assertIds.length || typeof asserts.run !== 'function') fail(G, 'the asserts module lists no assert ids or has no run(): rendering without asserts is refused');
const renderer = await import(pathToFileURL(path.resolve(a.renderer)).href);
if (typeof renderer.renderFrame !== 'function') fail(G, 'the renderer module has no renderFrame()');

const receipts = [];
for (const frame of frames) {
  const png = await renderer.renderFrame({ shot: a.shot, frame });
  const res = await asserts.run({ shot: a.shot, frame, png });
  if (!res || !Array.isArray(res.failures)) fail(G, `the asserts run() returned no {failures: []} for ${a.shot} frame ${frame}: a silent return is refused`);
  const failures = res.failures;
  if (failures.length) {
    const f = failures[0];
    fail(G, `${/^cam/i.test(f.id) ? 'CAM-DRIFT ' : ''}assert ${f.id} failed on ${a.shot} frame ${frame}: ${f.message ?? ''}`);
  }
  writeFileMk(path.join(a.out, `${a.shot}-${String(frame).padStart(5, '0')}.png`), png);
  receipts.push({ frame, assert_ids: asserts.assertIds, frame_sha256: sha256(png) });
}
writeFileMk(receiptPath, JSON.stringify({ version: a.version, shot: a.shot, signed: false, signature: null, receipts }, null, 1) + '\n');
toolCall('render-entry', process.argv.slice(2));
console.log(`scanned ${frames.length}`);
console.log(`PASS ${G} ${frames.length} frames rendered with ${asserts.assertIds.length} asserts each, receipts unsigned until the tester signs`);
