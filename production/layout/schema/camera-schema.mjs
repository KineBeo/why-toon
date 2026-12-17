#!/usr/bin/env node
// G83 (G71 G72 G73 G79 G80 G147 read the same file): schema over the published cameras file: one camera per shot, keys position, target, fov, height, pitch only; a noise, breath or pan key is named. Tier 2, static.
import fs from 'node:fs';
import { parseArgs, context, fail, readJson, paramNum } from '../tools/_lib.mjs';
import { previsShots, isVec3, verdict } from '../tools/_t2.mjs';

const G = 'G83';
const USAGE = `usage: node camera-schema.mjs [--film <root>] [--tree <rel>] --version v001 [--shots S1,S2,...]
Reads the cameras file of tree key cameras: {"cameras":[{"shot","position":[x,y,z],"target":[x,y,z],"fov","height","pitch"}]}. Shot list default: the shots of the locked previs.
Exit 0 and "PASS G83 ..." on pass; exit 1 and "FAIL G83 <finding>" on a missing or extra camera, a missing or extra key, or a noise, breath or pan key.`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'tree', 'version', 'shots'] }, G, USAGE);
if (!a.version) fail(G, 'needs --version');
const c = context(a, G);
const allowed = paramNum(readJson(c.at('params'), G, 'params.json'), 'layout.t2.camera_schema', G);
const file = c.at('cameras', { version: a.version });
if (!fs.existsSync(file)) fail(G, `cameras file ${file} does not exist`);
const doc = readJson(file, G, 'cameras file');
const cams = doc.cameras;
if (!Array.isArray(cams)) fail(G, 'cameras file has no "cameras" array');
const shots = a.shots ? a.shots.split(',') : previsShots(c, G).shots;
const KEYS = ['shot', 'position', 'target', 'fov', 'height', 'pitch'];
const bad = [];
for (const s of shots) { const n = cams.filter((x) => x.shot === s).length; if (n !== 1) bad.push(`shot ${s} has ${n} cameras, wants exactly 1`); }
for (const cam of cams) {
  const at = `shot ${cam.shot}`;
  if (!shots.includes(cam.shot)) bad.push(`${at} is not a shot of the film`);
  for (const k of Object.keys(cam)) if (!KEYS.includes(k)) bad.push(`${at} has key ${k}${/noise|breath|pan|shake|jitter/i.test(k) ? ' (noise, breath or pan)' : ''}, allowed: ${KEYS.slice(1).join(', ')}`);
  for (const k of KEYS.slice(1)) if (!(k in cam)) bad.push(`${at} lacks key ${k}`);
  for (const k of ['position', 'target']) if (k in cam && !isVec3(cam[k])) bad.push(`${at} ${k} is not three numbers`);
  for (const k of ['fov', 'height', 'pitch']) if (k in cam && !Number.isFinite(cam[k])) bad.push(`${at} ${k} is not a number`);
}
verdict(G, cams.length, bad, allowed, `${a.version} cameras file, ${shots.length} shots`);
