#!/usr/bin/env node
// G208 (film scope): every version has a change log and provenance.
// Each <family>/<version>/ folder of the version needs CHANGE.json with a note (>= 8 characters) and inputs: [{ path, sha256 }] (not empty).
// When resource-pack/<version> exists, provenance.json (tree key resource_provenance) must give every entry a source and a licence.
import { begin, pass, fail, readJsonOpt, fs, path } from './_gate.mjs';

const { c, gate, kind, version } = begin('changelog-check.mjs', ['G208'], 'Reads every <family>/<version>/CHANGE.json under the film lane, and resource-pack/<version>/provenance.json.');
if (kind !== 'film') fail(gate, 'takes scope film:all');
const dirs = fs.readdirSync(c.laneDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(c.laneDir, e.name, version)).filter((d) => fs.existsSync(d));
if (!dirs.length) fail(gate, `no folder for ${version} under ${c.laneDir}`);
let n = 0;
for (const d of dirs) {
  const rel = path.relative(c.filmRoot, d);
  const ch = readJsonOpt(path.join(d, 'CHANGE.json'));
  if (!ch) fail(gate, `${rel} has no CHANGE.json`);
  if (typeof ch.note !== 'string' || ch.note.trim().length < 8) fail(gate, `${rel}/CHANGE.json has no note`);
  if (!Array.isArray(ch.inputs) || !ch.inputs.length) fail(gate, `${rel}/CHANGE.json has no inputs list`);
  for (const i of ch.inputs) if (!i?.path || !/^[0-9a-f]{64}$/.test(i.sha256 ?? '')) fail(gate, `${rel}/CHANGE.json has an input with no path or sha256`);
  n++;
}
if (fs.existsSync(path.join(c.laneDir, 'resource-pack', version))) {
  const p = readJsonOpt(c.at('resource_provenance', { version }));
  if (!p) fail(gate, `resource-pack/${version} has no readable provenance.json`);
  const ent = Array.isArray(p) ? p : Object.values(p.maps ?? p.entries ?? p);
  if (!ent.length) fail(gate, 'provenance.json lists no entry');
  for (const e of ent) if (!e || !e.source || !(e.licence ?? e.license)) fail(gate, `provenance entry ${JSON.stringify(e?.name ?? e?.file ?? '?')} has no source or licence`);
}
pass(gate, `${n} folders of ${version}, each with a note and an inputs list; provenance ok`);
