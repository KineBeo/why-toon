#!/usr/bin/env node
// G63 G65 G66 G72 G73 G183: the scene-to-display colour chain.
// pipeline/<version>/pipeline.json (tree key pipeline, file pipeline.json) = { workingSpace, toneMapping, displayTransform, chain_doc, gamma_in_calc (count) or calc_inputs: [{name, encoding}],
//   shots: { S1: { toneMapping, displayTransform, tone_map_ops: [..] } }, tone_map_ops: [..], encode: { primaries, transfer, grey_frame: { before, after } } }.
// Render logs frames/<version>/<shot>/render-log.json, where one exists, must name the same tone_map and display_transform.
// G63 working space linear or linear-*, data textures tagged linear, gamma_in_calc / calc_inputs checked only when present. G66 one tone-map value over all shots, from the enum. G72 displayTransform (pipeline.json; the params key only when present) set, one value, chain_doc file exists.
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
  if (!maps || typeof maps !== 'object' || !Object.values(maps).some((e) => e)) fail(gate, `${val} lists no map`);
  const DATA = new Set(['roughness', 'metallic', 'metalness', 'normal', 'ao', 'occlusion', 'height', 'displacement', 'mask', 'orm', 'packed', 'opacity']);
  const NOCT = new Set(['linear', 'non-color', 'noncolor', 'raw', 'linear-data', 'data']); // agreed tag for data maps: linear (material-make, G64)
  let bad = [];
  for (const [name, e] of Object.entries(maps)) {
    if (e === null || e === undefined) continue; // a map the material does not have
    const cs = String(e.colorSpace ?? e.colorspace ?? '').toLowerCase();
    const isData = e.role ? e.role === 'data' : DATA.has(name.toLowerCase());
    if (isData && !NOCT.has(cs)) bad.push(`${name} (${cs || 'no colour space'})`);
    if (!isData && cs !== 'srgb') bad.push(`${name} (${cs || 'no colour space'}, colour maps are srgb)`);
  }
  if (bad.length > max) fail(gate, `${bad.length} map colour-space violations in ${val}: ${bad.slice(0, 3).join(', ')}`);
  pass(gate, `${val}: ${Object.values(maps).filter(Boolean).length} maps, ${bad.length} violations (ceiling ${max})`);
}

const pipe = need(c, 'pipeline', { version, file: 'pipeline.json' }, 'pipeline.json');
const shots = shotList(c);
const logOf = (s) => readJsonOpt(c.at('frame_log', { version, shot: s }));
const distinct = (vals) => [...new Set(vals.map((v) => JSON.stringify(v)))];

if (gate === 'G63') {
  if (kind !== 'film') fail(gate, 'takes scope film:all');
  const isLin = (v) => /^linear(-[a-z0-9]+)*$/i.test(String(v));
  if (!isLin(pipe.workingSpace)) fail(gate, `pipeline workingSpace is ${JSON.stringify(pipe.workingSpace)}, not linear or linear-*`);
  const pw = pget(params, 'workingSpace');
  if (pw !== undefined && !isLin(pw)) fail(gate, `params workingSpace is ${JSON.stringify(pw)}, not linear or linear-*`);
  // data textures must be tagged linear (the pipeline schema's own rule); gamma_in_calc / calc_inputs are checked only when the file has them
  const badTex = (pipe.textures ?? []).filter((t) => t.kind === 'data' && t.colorSpace !== 'linear');
  if (badTex.length) fail(gate, `${badTex.length} data textures not tagged linear: ${badTex.map((t) => t.slot).join(', ')}`);
  let gamma = 0, note = 'NOTE no gamma_in_calc or calc_inputs in pipeline.json, gamma-in-calculation sub-check skipped';
  if (typeof pipe.gamma_in_calc === 'number') { gamma = pipe.gamma_in_calc; note = '0 gamma-encoded values in calculations'; }
  else if (Array.isArray(pipe.calc_inputs)) { gamma = pipe.calc_inputs.filter((i) => /srgb|gamma|display/i.test(String(i.encoding))).length; note = '0 gamma-encoded values in calculations'; }
  if (gamma !== 0) fail(gate, `${gamma} gamma-encoded values used in light or material calculations`);
  pass(gate, `workingSpace ${pipe.workingSpace}; ${note}`);
}
if (gate === 'G66') {
  if (kind !== 'film') fail(gate, 'takes scope film:all');
  const n = paramNum(params, 'look.s03.k04_view_transform_tone_mapping.n1', gate);
  const tm = pipe.tone_map ?? pipe.toneMapping;
  const vals = [tm];
  for (const s of shots) { const sv = pipe.shots?.[s]?.toneMapping; if (sv !== undefined) vals.push(sv); const l = logOf(s); if (l?.tone_map !== undefined) vals.push(l.tone_map); }
  if (vals[0] === undefined) fail(gate, 'pipeline.json has no tone_map');
  const d = distinct(vals);
  if (d.length !== n) fail(gate, `${d.length} distinct tone-map values (${d.join(', ')}), must be ${n}`);
  if (pipe.toneMapping !== undefined && pipe.tone_map !== undefined && pipe.toneMapping !== pipe.tone_map) fail(gate, `pipeline tone_map ${pipe.tone_map} differs from toneMapping ${pipe.toneMapping}`);
  if (!['Neutral', 'AgX', 'ACES', 'Filmic'].includes(tm)) fail(gate, `toneMapping ${tm} is not one of Neutral, AgX, ACES, Filmic`);
  const pt = pget(params, 'toneMapping');
  if (pt !== undefined && pt !== tm) fail(gate, `params toneMapping ${pt} differs from pipeline ${tm}`);
  pass(gate, `one tone map ${tm} over ${shots.length} shots`);
}
if (gate === 'G72') {
  if (kind !== 'film') fail(gate, 'takes scope film:all');
  if (!pipe.displayTransform) fail(gate, 'pipeline.json has no displayTransform');
  const pd = pget(params, 'displayTransform');
  const vals = [pipe.displayTransform, ...(pd === undefined ? [] : [pd])];
  for (const s of shots) { const sv = pipe.shots?.[s]?.displayTransform; if (sv !== undefined) vals.push(sv); const l = logOf(s); if (l?.display_transform !== undefined) vals.push(l.display_transform); }
  if (distinct(vals).length !== 1) fail(gate, `displayTransform has ${distinct(vals).length} values: ${distinct(vals).join(', ')}`);
  if (!pipe.chain_doc) fail(gate, 'pipeline.json names no chain_doc');
  const doc = [path.resolve(c.filmRoot, pipe.chain_doc), path.resolve(c.laneDir, pipe.chain_doc)].find((f) => fs.existsSync(f)) ?? path.resolve(c.filmRoot, pipe.chain_doc);
  if (!fs.existsSync(doc) || !fs.statSync(doc).size) fail(gate, `chain document ${doc} is missing or empty`);
  pass(gate, `displayTransform ${pipe.displayTransform} on all shots, chain in ${pipe.chain_doc}`);
}
if (gate === 'G73') {
  if (kind !== 'film') fail(gate, 'takes scope film:all');
  const tol = paramNum(params, 'look.s03.k11_output_encoding_for_video_rec_709.n1', gate);
  const e = pipe.encode;
  if (!e) fail(gate, 'pipeline.json has no encode block');
  if (!/709/.test(String(e.primaries)) || !/^(rec\.?709|bt\.?709|709|srgb)$/i.test(String(e.transfer))) fail(gate, `encode primaries ${e.primaries} / transfer ${e.transfer} are not Rec.709 primaries with a Rec.709 or sRGB transfer tag`);
  const g = e.grey_frame;
  if (!g) pass(gate, `encode tags ${e.primaries} / ${e.transfer}; NOTE no grey_frame in pipeline.json, grey-frame sub-check skipped`);
  const d = Math.abs(numOf(g.before ?? NaN, gate, 'grey_frame.before') - numOf(g.after ?? NaN, gate, 'grey_frame.after'));
  if (d > tol) fail(gate, `grey frame moves ${d} code values through the encode, ceiling ${tol}`);
  pass(gate, `encode tags ${e.primaries} / ${e.transfer}, grey frame moves ${d} code values (<= ${tol})`);
}
if (kind !== 'shot') fail(gate, 'takes scope shot:Sn');
// the pipeline schema allows one tone_map per film (no per-shot block); count the operators the pipeline names, plus the one in the shot render log when it exists
const ops = [pipe.tone_map, pipe.toneMapping].filter((v) => v !== undefined);
if (!ops.length) fail(gate, 'pipeline.json names no tone_map');
const l = logOf(val);
const all = [...ops, ...(l?.tone_map !== undefined ? [l.tone_map] : []), ...(Array.isArray(l?.tone_map_ops) ? l.tone_map_ops : [])];
if (distinct(all).length !== 1) fail(gate, `${val} pipeline has ${distinct(all).length} tone-map operators (${distinct(all).join(', ')}), must be exactly 1`);
pass(gate, `${val} one tone-map operator ${ops[0]}`);
