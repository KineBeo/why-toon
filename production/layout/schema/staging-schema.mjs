#!/usr/bin/env node
// G105: schema over the published staging file: every mark has start, end, reach and speed; reach and speed stay under their caps. Tier 2, static.
// Caps come from params: layout.t1.reach_envelope (times rest limb length) and layout.t1.root_speed_cap (m/s); an unset cap fails closed.
import fs from 'node:fs';
import { parseArgs, context, fail, readJson, paramNum } from '../tools/_lib.mjs';
import { verdict } from '../tools/_t2.mjs';

const G = 'G105';
const USAGE = `usage: node staging-schema.mjs [--film <root>] [--tree <rel>] --version v001
Reads the staging file of tree key staging: {"marks":[{"shot","actor","start","end","reach","speed"}]}.
Exit 0 and "PASS G105 ..." on pass; exit 1 and "FAIL G105 <finding>" on a missing field or a value above its cap.`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'tree', 'version'] }, G, USAGE);
if (!a.version) fail(G, 'needs --version');
const c = context(a, G);
const params = readJson(c.at('params'), G, 'params.json');
const allowed = paramNum(params, 'layout.t2.staging_schema', G);
const reachCap = paramNum(params, 'layout.t1.reach_envelope', G);
const speedCap = paramNum(params, 'layout.t1.root_speed_cap', G);
const file = c.at('staging', { version: a.version });
if (!fs.existsSync(file)) fail(G, `staging file ${file} does not exist`);
const marks = readJson(file, G, 'staging file').marks;
if (!Array.isArray(marks)) fail(G, 'staging file has no "marks" array');
const bad = [];
marks.forEach((m, i) => {
  const at = `mark ${i} (${m.shot ?? '?'} ${m.actor ?? '?'})`;
  for (const k of ['shot', 'actor', 'start', 'end', 'reach', 'speed']) if (m[k] === undefined || m[k] === null || m[k] === '') bad.push(`${at} lacks ${k}`);
  if (m.reach !== undefined && m.reach !== null && !(Number.isFinite(m.reach) && m.reach >= 0)) bad.push(`${at} reach is not a number`);
  else if (m.reach > reachCap) bad.push(`${at} reach ${m.reach} is above the cap ${reachCap}`);
  if (m.speed !== undefined && m.speed !== null && !(Number.isFinite(m.speed) && m.speed >= 0)) bad.push(`${at} speed is not a number`);
  else if (m.speed > speedCap) bad.push(`${at} speed ${m.speed} is above the cap ${speedCap}`);
});
verdict(G, marks.length, bad, allowed, `${a.version} staging file`);
