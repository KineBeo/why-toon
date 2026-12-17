#!/usr/bin/env node
// G63 G65 G66 G72 G73 G183: the scene-to-display colour chain.
// pipeline/<version>/pipeline.json (tree key pipeline, file pipeline.json) = { workingSpace, toneMapping, displayTransform, chain_doc, gamma_in_calc (count) or calc_inputs: [{name, encoding}],
//   shots: { S1: { toneMapping, displayTransform, tone_map_ops: [..] } }, tone_map_ops: [..], encode: { primaries, transfer, grey_frame: { before, after } } }.
// Render logs frames/<version>/<shot>/render-log.json, where one exists, must name the same tone_map and display_transform.
// G63 linear working space, 0 gamma-encoded values in calculations. G66 one tone-map value over all shots, from the enum. G72 displayTransform set, one value, chain_doc file exists.
// G73 Rec.709 primaries and transfer tags, grey frame within n1 code values. G183 shot: exactly one tone-map operator.
// G65 material: data maps carry no colour transform (resource-pack/<version>/materials/<id>.json maps: { <name>: { role: data|colour, colorspace } }), violations <= n1.
import { begin, need, pneed, pget, shotList, readJsonOpt, pass, fail, paramNum, numOf, fs, path } from './_gate.mjs';
import { loadParams } from '../_lib.mjs';

const { c, gate, kind, val, version } = begin('colour-chain.mjs', ['G63', 'G65', 'G66', 'G72', 'G73', 'G183'], 'Reads params.json, pipeline/<version>/pipeline.json, the render logs of the shots and the material file for G65.');
const params = loadParams(c);

if (gate === 'G65') {
  if (kind !== 'material') fail(gate, 'takes scope material:<id>');
  const max = paramNum(params, 'look.s03.k03_texture_colorspace.n1', gate);
  const m = need(c, 'material_file', { version, material: val }, 'material file');
  const maps = m.maps;
  if (!maps || typeof maps !== 'object' || !Object.keys(maps).length) fail(gate, `${val} lists no map`);
  const DATA = new Set(['roughness', 'metallic', 'metalness', 'normal', 'ao', 'occlusion', 'height', 'displacement', 'mask', 'orm', 'packed', 'opacity']);
  const NOCT = new Set(['non-color', 'noncolor', 'raw', 'linear-data', 'data']);
  let bad = [];
  for (const [name, e] of Object.entries(maps)) {
    const isData = e.role ? e.role === 'data' : DATA.has(name.toLowerCase());
    if (isData && !NOCT.has(String(e.colorspace ?? '').toLowerCase())) bad.push(`${name} (${e.colorspace ?? 'no colorspace'})`);
    if (!isData && !e.colorspace) bad.push(`${name} (no colorspace)`);
  }
  if (bad.length > max) fail(gate, `${bad.length} map colour-space violations in ${val}: ${bad.slice(0, 3).join(', ')}`);
  pass(gate, `${val}: ${Object.keys(maps).length} maps, ${bad.length} violations (ceiling ${max})`);
}

const pipe = need(c, 'pipeline', { version, file: 'pipeline.json' }, 'pipeline.json');
const shots = shotList(c);
const logOf = (s) => readJsonOpt(c.at('frame_log', { version, shot: s }));
const distinct = (vals) => [...new Set(vals.map((v) => JSON.stringify(v)))];

if (gate === 'G63') {
  if (kind !== 'film') fail(gate, 'takes scope film:all');
  if (pipe.workingSpace !== 'linear') fail(gate, `pipeline workingSpace is ${JSON.stringify(pipe.workingSpace)}, not "linear"`);
  const pw = pget(params, 'workingSpace');
  if (pw !== undefined && pw !== 'linear') fail(gate, `params workingSpace is ${JSON.stringify(pw)}, not "linear"`);
  let gamma;
  if (typeof pipe.gamma_in_calc === 'number') gamma = pipe.gamma_in_calc;
  else if (Array.isArray(pipe.calc_inputs)) gamma = pipe.calc_inputs.filter((i) => /srgb|gamma|display/i.test(String(i.encoding))).length;
  else fail(gate, 'pipeline.json has neither gamma_in_calc nor calc_inputs');
  if (gamma !== 0) fail(gate, `${gamma} gamma-encoded values used in light or material calculations`);
  pass(gate, 'workingSpace linear, 0 gamma-encoded values in calculations');
}
if (gate === 'G66') {
  if (kind !== 'film') fail(gate, 'takes scope film:all');
  const n = paramNum(params, 'look.s03.k04_view_transform_tone_mapping.n1', gate);
  const vals = [pipe.toneMapping];
  for (const s of shots) { const sv = pipe.shots?.[s]?.toneMapping; if (sv !== undefined) vals.push(sv); const l = logOf(s); if (l?.tone_map !== undefined) vals.push(l.tone_map); }
  if (vals[0] === undefined) fail(gate, 'pipeline.json has no toneMapping');
  const d = distinct(vals);
  if (d.length !== n) fail(gate, `${d.length} distinct tone-map values (${d.join(', ')}), must be ${n}`);
  if (!['Neutral', 'AgX', 'ACES', 'Filmic'].includes(pipe.toneMapping)) fail(gate, `toneMapping ${pipe.toneMapping} is not one of Neutral, AgX, ACES, Filmic`);
  const pt = pget(params, 'toneMapping');
  if (pt !== undefined && pt !== pipe.toneMapping) fail(gate, `params toneMapping ${pt} differs from pipeline ${pipe.toneMapping}`);
  pass(gate, `one tone map ${pipe.toneMapping} over ${shots.length} shots`);
}
if (gate === 'G72') {
  if (kind !== 'film') fail(gate, 'takes scope film:all');
  if (!pipe.displayTransform) fail(gate, 'pipeline.json has no displayTransform');
  const pd = pneed(params, 'displayTransform', gate);
  const vals = [pipe.displayTransform, pd];
  for (const s of shots) { const sv = pipe.shots?.[s]?.displayTransform; if (sv !== undefined) vals.push(sv); const l = logOf(s); if (l?.display_transform !== undefined) vals.push(l.display_transform); }
  if (distinct(vals).length !== 1) fail(gate, `displayTransform has ${distinct(vals).length} values: ${distinct(vals).join(', ')}`);
  if (!pipe.chain_doc) fail(gate, 'pipeline.json names no chain_doc');
  const doc = path.resolve(c.laneDir, pipe.chain_doc);
  if (!fs.existsSync(doc) || !fs.statSync(doc).size) fail(gate, `chain document ${doc} is missing or empty`);
  pass(gate, `displayTransform ${pipe.displayTransform} on all shots, chain in ${pipe.chain_doc}`);
}
if (gate === 'G73') {
  if (kind !== 'film') fail(gate, 'takes scope film:all');
  const tol = paramNum(params, 'look.s03.k11_output_encoding_for_video_rec_709.n1', gate);
  const e = pipe.encode;
  if (!e) fail(gate, 'pipeline.json has no encode block');
  const is709 = (v) => /709/.test(String(v));
  if (!is709(e.primaries) || !is709(e.transfer)) fail(gate, `encode primaries ${e.primaries} / transfer ${e.transfer} are not tagged Rec.709`);
  const g = e.grey_frame;
  const d = Math.abs(numOf(g?.before ?? NaN, gate, 'grey_frame.before') - numOf(g?.after ?? NaN, gate, 'grey_frame.after'));
  if (d > tol) fail(gate, `grey frame moves ${d} code values through the encode, ceiling ${tol}`);
  pass(gate, `Rec.709 tags, grey frame moves ${d} code values (<= ${tol})`);
}
if (kind !== 'shot') fail(gate, 'takes scope shot:Sn');
const ops = pipe.shots?.[val]?.tone_map_ops ?? pipe.tone_map_ops;
if (!Array.isArray(ops)) fail(gate, `pipeline.json lists no tone_map_ops for ${val}`);
const l = logOf(val);
const all = [...ops, ...(Array.isArray(l?.tone_map_ops) ? l.tone_map_ops : [])];
if (ops.length !== 1 || distinct(all).length !== 1) fail(gate, `${val} pipeline has ${ops.length} tone-map operators (${distinct(all).join(', ')}), must be exactly 1`);
pass(gate, `${val} one tone-map operator ${ops[0]}`);
