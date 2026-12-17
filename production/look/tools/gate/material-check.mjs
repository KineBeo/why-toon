#!/usr/bin/env node
// G82 G88 G90 G206 (material scope) and G104 G105 G107 (asset scope).
// Material file resource-pack/<version>/materials/<id>.json = { kind, metallic, source: { database_row | photo }, mipmaps, anisotropy,
//   maps: { <name>: { file, role: data|colour, packed: bool, channels: { r, g, b } } }, albedo_slots: { <slot>: "#RRGGBB" | [r,g,b] (sRGB 0..1) }, albedo_range: { min, max } (linear luma) }
// Asset record lookdev/<version>/<asset>/asset.json = { class: hero|prop|background, decals: [..], parts: [{ name, has_uv, stretch, triplanar, map }], shader: { compile_errors, missing_textures } }
// G82 a metal material cites a database row or a photo. G88 mipmaps true, anisotropy n1 to n2. G90 packed channel order is params texturePacking.channels (default occlusion, roughness, metallic), 0 unpacked data maps (normal exempt).
// G206 each albedo slot inside its reference range. G104 decals <= params decalMax, >= n1 on a hero. G105 stretch <= n1 and 100 % of parts with no UV use a triplanar node and a non-empty map. G107 compile errors n1, missing textures n2.
import { begin, need, pget, pass, fail, paramNum, numOf, fs, path } from './_gate.mjs';
import { loadParams, luma, rgbToHex } from '../_lib.mjs';

const { c, gate, kind, val, version } = begin('material-check.mjs', ['G82', 'G88', 'G90', 'G104', 'G105', 'G107', 'G206'], 'Reads params.json and the material file or the look-dev asset record named above. A missing file or field is a FAIL.');
const params = loadParams(c);
const K = { G82: 'look.s04.k03_measured_values_database', G88: 'look.s04.k08_mipmaps_and_filtering', G90: 'look.s04.k10_texture_packing', G104: 'look.s05.k07_decals_for_story_detail', G105: 'look.s05.k08_stretch', G107: 'look.s05.k10_shader_valid' };
const n = (i) => paramNum(params, `${K[gate]}.n${i}`, gate);
const MAT = new Set(['G82', 'G88', 'G90', 'G206']);
if (MAT.has(gate)) {
  if (kind !== 'material') fail(gate, 'takes scope material:<id>');
  const m = need(c, 'material_file', { version, material: val }, 'material file');
  if (gate === 'G82') {
    const metal = m.kind === 'metal' || Number(m.metallic) >= 0.5;
    if (!metal) pass(gate, `${val} is not a metal, no database row needed`);
    if (!(m.source?.database_row || m.source?.photo)) fail(gate, `metal material ${val} cites no database row or photo`);
    pass(gate, `${val} cites ${m.source.database_row ? 'database row ' + m.source.database_row : 'photo ' + m.source.photo}`);
  }
  if (gate === 'G88') {
    if (m.mipmaps !== true) fail(gate, `${val} mipmaps is not true`);
    const a = numOf(m.anisotropy ?? NaN, gate, 'anisotropy');
    if (a < n(1) || a > n(2)) fail(gate, `${val} anisotropy ${a} outside ${n(1)} to ${n(2)}`);
    pass(gate, `${val} mipmaps on, anisotropy ${a}`);
  }
  if (gate === 'G90') {
    const maps = Object.fromEntries(Object.entries(m.maps ?? {}).filter(([, e]) => e));
    const want = pget(params, 'texturePacking.channels') ?? ['occlusion', 'roughness', 'metallic'];
    const packed = Object.entries(maps).filter(([, e]) => e.packed === true);
    if (!packed.length) fail(gate, `${val} has no packed map`);
    for (const [name, e] of packed) {
      const have = [e.channels?.r, e.channels?.g, e.channels?.b];
      if (JSON.stringify(have) !== JSON.stringify(want)) fail(gate, `packed map ${name} channels ${JSON.stringify(have)} differ from the agreed order ${JSON.stringify(want)}`);
    }
    const loose = Object.entries(maps).filter(([name, e]) => (e.role === 'data' || (!e.role && String(e.colorSpace ?? e.colorspace ?? '').toLowerCase() === 'linear')) && e.packed !== true && !/normal/i.test(name) && !e.packed_in);
    if (loose.length > n(1)) fail(gate, `${loose.length} unpacked data maps in ${val}: ${loose.slice(0, 3).map(([k]) => k).join(', ')}`);
    pass(gate, `${val} packed channel order ${want.join('/')}, ${loose.length} unpacked data maps`);
  }
  const slots = m.albedo_slots, r = m.albedo_range;
  if (!slots || !Object.keys(slots).length) fail(gate, `${val} lists no albedo slot`);
  if (!r || r.min === undefined || r.max === undefined) fail(gate, `${val} has no albedo reference range`);
  for (const [s, v] of Object.entries(slots)) {
    const hex = typeof v === 'string' ? v : rgbToHex(v.map((x) => x * 255));
    const l = luma(hex);
    if (l < r.min || l > r.max) fail(gate, `albedo of slot ${s} is ${l.toFixed(3)}, reference range ${r.min} to ${r.max}`);
  }
  pass(gate, `${val} ${Object.keys(slots).length} albedo slots inside ${r.min} to ${r.max}`);
}
if (kind !== 'asset') fail(gate, 'takes scope asset:<id>');
const rec = need(c, 'lookdev_asset', { version, asset: val, rest: 'asset.json' }, 'look-dev asset record');
if (gate === 'G104') {
  const max = numOf(pget(params, 'decalMax') ?? paramNum(params, 'look.film.decal_max', gate), gate, 'decalMax');
  if (!Array.isArray(rec.decals)) fail(gate, `${val} record has no decals list`);
  if (rec.decals.length > max) fail(gate, `${val} has ${rec.decals.length} decals, decalMax ${max}`);
  if (rec.class === 'hero' && rec.decals.length < n(1)) fail(gate, `hero ${val} has ${rec.decals.length} decals, floor ${n(1)}`);
  pass(gate, `${val} (${rec.class}) ${rec.decals.length} decals, decalMax ${max}`);
}
if (gate === 'G105') {
  if (!Array.isArray(rec.parts) || !rec.parts.length) fail(gate, `${val} record lists no part`);
  const uv = rec.parts.filter((p) => p.has_uv), no = rec.parts.filter((p) => !p.has_uv);
  for (const p of uv) if (numOf(p.stretch ?? NaN, gate, `${p.name} stretch`) > n(1)) fail(gate, `part ${p.name} stretch ${p.stretch} over ${n(1)}`);
  const badTri = no.filter((p) => p.triplanar !== true || !p.map);
  if (badTri.length) fail(gate, `${badTri.length} of ${no.length} un-UVed parts lack a triplanar node or a map: ${badTri.slice(0, 3).map((p) => p.name).join(', ')}`);
  pass(gate, `${val} ${uv.length} UV parts <= ${n(1)} stretch, ${no.length} un-UVed parts all triplanar`);
}
if (gate === 'G107') {
  const s = rec.shader;
  if (!s) fail(gate, `${val} record has no shader block`);
  const ce = numOf(s.compile_errors ?? NaN, gate, 'compile_errors'), mt = numOf(s.missing_textures ?? NaN, gate, 'missing_textures');
  if (ce > n(1)) fail(gate, `${val} has ${ce} shader compile errors, ceiling ${n(1)}`);
  if (mt > n(2)) fail(gate, `${val} has ${mt} missing textures, ceiling ${n(2)}`);
  pass(gate, `${val} 0 compile errors, 0 missing textures`);
}
