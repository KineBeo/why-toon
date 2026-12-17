#!/usr/bin/env node
// G219 (G18 G29): the only starter of shading. Before its first write it recomputes the hash of the approved style-frame sheet
// and compares it with the entry of the tester's read-only copy of {SIGNOFFS}. A hash typed into status.json is never read.
// Fault made impossible: NO-STYLE-FRAMES.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs, context, loadParams, param, fail, sha256, toolCall, readJson } from './_lib.mjs';

const G = 'G219';
const USAGE = `usage: node assign-run.mjs [--film <film-root>] --version v001 [--step 01] (--check | -- <shading command and args>)
--check: do the same hash test and run nothing.
Reads pins.json key signoffs_copy (the tester's read-only copy of the sign-off file), takes the style-frames entry, recomputes the sha256 of
review/sheets/<step>-<version>.png and refuses unless both are equal. On pass it runs the command after "--" with env LOOK_ASSIGN_GUARD set.
On refusal it writes 0 files. Exit 0 on pass; exit 1 with "FAIL G219 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'version', 'step'], bool: ['check'] }, G, USAGE);
if (!a.version) fail(G, 'needs --version');
if (!a.rest.length && !a.check) fail(G, 'no shading command after --');
const c = context(a, G);
const params = loadParams(c);
const pins = readJson(c.at('pins'), G, 'pins.json');
const copyRaw = pins.signoffs_copy ?? pins.signoffs ?? pins.pins?.signoffs_copy;
const copy = copyRaw && path.resolve(c.filmRoot, copyRaw); // relative paths are against the film root, never the cwd
if (!copy || !fs.existsSync(copy)) fail('G18', 'no read-only sign-off copy: pins.json has no readable signoffs_copy');
const sheetPath = c.at('review_step_sheet', { step: a.step ?? '01', version: a.version });
if (!fs.existsSync(sheetPath)) fail('G29', `no style-frame sheet at ${sheetPath}`);
const entries = (() => { const j = readJson(copy, G, 'sign-off copy'); return Array.isArray(j) ? j : j.entries ?? []; })();
const entry = entries.filter((e) => e.kind === 'style-frames' && e.version === a.version).pop();
if (!entry) fail('G18', `no style-frames sign-off entry for ${a.version} in the tester copy`);
if (!entry.quote || !entry.message_id) fail('G18', 'sign-off entry has no verbatim quote or message id');
const want = [...new Set(String(param(params, 'look.film.style_frames', 'G29').text).match(/\bS\d+\b/g) ?? [])];
const frames = entry.frames ?? [];
if (frames.length < 3 || frames.length > 6) fail('G29', `entry lists ${frames.length} frames, needs 3 to 6`);
if (want.length && [...want].sort().join() !== frames.map((f) => String(f).match(/S\d+/)?.[0]).sort().join()) fail('G29', `entry frames ${frames.join(',')} differ from key look.film.style_frames ${want.join(',')}`);
const hash = sha256(fs.readFileSync(sheetPath));
if (hash !== entry.sheet_sha256) fail(G, `sheet hash ${hash} differs from the signed hash ${entry.sheet_sha256}`);

if (a.check) {
  console.log(`PASS ${G} style-frame sheet hash equals the signed hash, shading may start`);
  process.exit(0);
}
toolCall('assign-run', process.argv.slice(2));
const r = spawnSync(a.rest[0], a.rest.slice(1), { stdio: 'inherit', env: { ...process.env, LOOK_ASSIGN_GUARD: hash } });
process.exit(r.status ?? 1);
