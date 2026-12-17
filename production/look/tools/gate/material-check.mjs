#!/usr/bin/env node
// G82 G83 G88 G89 G90 G91 G206 (material scope) and G104 G105 G107 (asset scope).
// Material file resource-pack/<version>/materials/<id>.json = { kind, metallic, source: { database_row | photo }, mipmaps, anisotropy,
//   maps: { <name>: { file, role: data|colour, packed: bool, channels: { r, g, b } } }, albedo_slots: { <slot>: "#RRGGBB" | [r,g,b] (sRGB 0..1) }, albedo_range: { min, max } (linear luma) }
// Asset record lookdev/<version>/<asset>/asset.json = { class: hero|prop|background, decals: [..], parts: [{ name, has_uv, stretch, triplanar, map }], shader: { compile_errors, missing_textures } }
// G82 a metal material cites a database row or a photo. G88 mipmaps true, anisotropy n1 to n2. G90 packed channel order is params texturePacking.channels (default occlusion, roughness, metallic), 0 unpacked data maps (normal exempt).
// G83 metresPerTile within n1 to n2 x the scale.json row of its kind (a kind with no row passes on its scan size). G89 every map side n1 to n2 px; all materials of the version together <= look.film.texture_mb (RGBA + mips).
// G91 every map of the material has a provenance.json entry with source, author and licence, licence CC0 or owned.
// G206 each albedo slot inside its reference range. G104 decals <= params decalMax, >= n1 on a hero. G105 stretch <= n1 and 100 % of parts with no UV use a triplanar node and a non-empty map. G107 compile errors n1, missing textures n2.
import { begin, need, pget, pass, fail, paramNum, numOf, fs, path } from './_gate.mjs';
import { loadParams, luma, rgbToHex } from '../_lib.mjs';

const { c, gate, kind, val, version } = begin('material-check.mjs', ['G82', 'G83', 'G88', 'G89', 'G90', 'G91', 'G104', 'G105', 'G107', 'G206'], 'Reads params.json and the material file or the look-dev asset record named above. A missing file or field is a FAIL.');
const params = loadParams(c);
const K = { G82: 'look.s04.k03_measured_values_database', G83: 'look.s04.k04_texture_scale', G89: 'look.s04.k09_texture_budget', G91: 'look.s04.k11_licence', G88: 'look.s04.k08_mipmaps_and_filtering', G90: 'look.s04.k10_texture_packing', G104: 'look.s05.k07_decals_for_story_detail', G105: 'look.s05.k08_stretch', G107: 'look.s05.k10_shader_valid' };
const n = (i) => paramNum(params, `${K[gate]}.n${i}`, gate);
const MAT = new Set(['G82', 'G83', 'G88', 'G89', 'G90', 'G91', 'G206']);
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
  if (gate === 'G83') {
    const tile = numOf(m.uv?.metresPerTile ?? m.tile_m ?? NaN, gate, `${val} metresPerTile`);
    const table = need(c, 'scale', {}, 'scale.json').materials_m_per_tile ?? fail(gate, 'scale.json has no materials_m_per_tile');
    const ref = table[m.kind];
    if (ref === undefined) pass(gate, `${val} kind ${m.kind} has no scale.json row; ${tile} m per tile from its scan`);
    const r = tile / ref;
    if (r < n(1) || r > n(2)) fail(gate, `${val} ${tile} m per tile is ${r.toFixed(2)} x the scale.json ${m.kind} row ${ref} m, outside ${n(1)} to ${n(2)}`);
    pass(gate, `${val} ${tile} m per tile = ${r.toFixed(2)} x scale.json ${m.kind} ${ref} m`);
  }
  if (gate === 'G89') {
    const sides = (mm) => Object.values(mm.maps ?? {}).filter((e) => e && e.size !== undefined).map((e) => numOf(e.size, gate, 'map size'));
    const own = sides(m);
    if (!own.length) fail(gate, `${val} has no map with a size`);
    const bad = own.filter((x) => x < n(1) || x > n(2));
    if (bad.length) fail(gate, `${val} map side ${bad[0]} px outside ${n(1)} to ${n(2)}`);
    const dir = path.dirname(c.at('material_file', { version, material: val }));
    let bytes = 0;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) for (const x of sides(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))) bytes += x * x * 4 * 4 / 3;
    const mb = bytes / 2 ** 20, cap = paramNum(params, 'look.film.texture_mb', gate);
    if (mb > cap) fail(gate, `all materials of ${version} take ${mb.toFixed(0)} MB of texture memory, ceiling ${cap} MB`);
    pass(gate, `${val} maps ${own.join(', ')} px inside ${n(1)} to ${n(2)}; all materials ${mb.toFixed(0)} MB <= ${cap} MB`);
  }
  if (gate === 'G91') {
    const prov = need(c, 'resource_provenance', { version }, 'provenance.json');
    const list = Array.isArray(prov) ? prov : prov.maps ?? prov.entries ?? [];
    const files = Object.values(m.maps ?? {}).filter((e) => e?.file).map((e) => e.file);
    if (!files.length) fail(gate, `${val} has no map file`);
    for (const f of files) {
      const e = list.find((x) => (x.file ?? x.name) === f);
      if (!e) fail(gate, `provenance.json has no entry for ${f}`);
      for (const k of ['source', 'author', 'licence']) if (!(e[k] ?? (k === 'licence' ? e.license : undefined))) fail(gate, `${f} provenance has no ${k}`);
      if (!/^(CC0|owned)$/i.test(e.licence ?? e.license)) fail(gate, `${f} licence ${e.licence ?? e.license} is not CC0 or owned`);
    }
    pass(gate, `${val} ${files.length} maps with source, author and CC0 or owned licence`);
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
const rec = need(c, 'lookdev_asset_record', { version, asset: val }, 'look-dev asset record');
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
