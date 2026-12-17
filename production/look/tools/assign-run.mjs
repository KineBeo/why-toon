#!/usr/bin/env node
// G219 (G18 G29): the only starter of shading. Before its first write it recomputes the hash of the approved style-frame sheet
// and compares it with the independent reviewer's verdict PASS (AC-look v8, Kai 17/12 "ok chạy hết", final-only review). A hash typed into status.json is never read.
// Fault made impossible: NO-STYLE-FRAMES.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { parseArgs, context, loadParams, param, fail, sha256, toolCall, readJson, reviewerVerdict } from './_lib.mjs';

const G = 'G219';
const USAGE = `usage: node assign-run.mjs [--film <film-root>] --version v001 [--step 01] (--check | -- <shading command and args>)
--check: do the same hash test and run nothing.
Reads the reviewer verdict review/verdicts/<step>-<version>.json (verdict PASS, reviewer not the builder, frames = look.film.style_frames),
recomputes the sha256 of review/sheets/<step>-<version>.png and refuses unless both are equal. On pass it runs the command after "--" with env LOOK_ASSIGN_GUARD set.
On refusal it writes 0 files. Exit 0 on pass; exit 1 with "FAIL G219 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'version', 'step'], bool: ['check'] }, G, USAGE);
if (!a.version) fail(G, 'needs --version');
if (!a.rest.length && !a.check) fail(G, 'no shading command after --');
const c = context(a, G);
const params = loadParams(c);
const sheetPath = c.at('review_step_sheet', { step: a.step ?? '01', version: a.version });
if (!fs.existsSync(sheetPath)) fail('G29', `no style-frame sheet at ${sheetPath}`);
const why = reviewerVerdict(c, a.step ?? '01', a.version);
if (why) fail('G18', why);
const verdict = readJson(c.at('review_verdict', { step: a.step ?? '01', version: a.version }), G, 'reviewer verdict');
const want = [...new Set(String(param(params, 'look.film.style_frames', 'G29').text).match(/\bS\d+\b/g) ?? [])];
const frames = verdict.frames ?? [];
if (frames.length < 3 || frames.length > 6) fail('G29', `verdict lists ${frames.length} frames, needs 3 to 6`);
if (want.length && [...want].sort().join() !== frames.map((f) => String(f).match(/S\d+/)?.[0]).sort().join()) fail('G29', `verdict frames ${frames.join(',')} differ from key look.film.style_frames ${want.join(',')}`);
const hash = sha256(fs.readFileSync(sheetPath));
if (hash !== verdict.sheet_sha256) fail(G, `sheet hash ${hash} differs from the reviewed hash ${verdict.sheet_sha256}`);

if (a.check) {
  console.log(`PASS ${G} style-frame sheet hash equals the reviewed hash (reviewer ${verdict.reviewer_id}), shading may start`);
  process.exit(0);
}
toolCall('assign-run', process.argv.slice(2));
const r = spawnSync(a.rest[0], a.rest.slice(1), { stdio: 'inherit', env: { ...process.env, LOOK_ASSIGN_GUARD: hash } });
process.exit(r.status ?? 1);
