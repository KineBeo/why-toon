#!/usr/bin/env node
// Tier 2 schema checker (G2 G220 G221 G225 G226 G227 G229 G135 G231 G207 G150 G156 G161 G217 G180 G212): validates one lane file against schema/<name>.schema.json
// with a small JSON Schema validator (draft 2020-12 keywords below, no npm package). A bound is never typed in a schema: {"$param": "<key>", "as": ...} reads it
// from params.json (as: num | min | max | lo_tol | hi_tol | enum | film | count). Also exported: validate(schema, instance), resolveParams(schema, params).
// Keywords: type enum const required properties patternProperties additionalProperties propertyNames items prefixItems contains minContains maxContains
// minItems maxItems uniqueItems minLength maxLength pattern minimum maximum exclusiveMinimum exclusiveMaximum minProperties maxProperties allOf anyOf oneOf not if then else $ref($defs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs, context, loadParams, param, fail, toolCall, readJsonOpt } from './_lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NUM = /-?\d+(?:\.\d+)?/;

export function resolveParams(node, params, gate) {
  if (Array.isArray(node)) return node.map((x) => resolveParams(x, params, gate));
  if (!node || typeof node !== 'object') return node;
  if (typeof node.$param === 'string') {
    const { value, text } = param(params, node.$param, gate);
    const t = String(text);
    const as = node.as ?? 'num';
    const nums = () => (Array.isArray(value) ? value.map(Number) : [...t.matchAll(new RegExp(NUM, 'g'))].map((m) => Number(m[0])));
    const tol = () => { const m = t.match(/(?:tolerance\s*)?\+?-\s*(\d+(?:\.\d+)?)/) ?? t.match(/tolerance\s*(\d+(?:\.\d+)?)/); if (!m) fail(gate, `params key ${node.$param} has no tolerance`); return Number(m[1]); };
    if (as === 'num') return typeof value === 'number' ? value : (nums()[0] ?? fail(gate, `params key ${node.$param} has no number`));
    if (as === 'min') return nums()[0] ?? fail(gate, `params key ${node.$param} has no range`);
    if (as === 'max') { const n = nums(); return n.length >= 2 ? n[1] : fail(gate, `params key ${node.$param} is not a range`); }
    if (as === 'lo_tol') return (typeof value === 'number' ? value : nums()[0]) - tol();
    if (as === 'hi_tol') return (typeof value === 'number' ? value : nums()[0]) + tol();
    if (as === 'enum') return t.replace(/^one of\s+/i, '').split(';')[0].split(/\s*,\s*|\s+or\s+/).map((s) => s.trim()).filter(Boolean);
    if (as === 'film') { const m = t.match(/film:\s*([^\s,;]+)/); return m ? m[1] : fail(gate, `params key ${node.$param} has no film value`); }
    if (as === 'count') return Array.isArray(value) ? value.length :  t.replace(/^one of\s+/i, '').split(';')[0].split(/\s*,\s*/).filter(Boolean).length;
    return fail(gate, `schema: unknown $param mode ${as}`);
  }
  return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, resolveParams(v, params, gate)]));
}

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
const isType = (v, t) => (t === 'number' ? typeof v === 'number' && Number.isFinite(v) : t === 'integer' ? Number.isInteger(v) : typeOf(v) === t);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function validate(schema, instance, root = schema) {
  const errs = [];
  const walk = (s, v, p) => {
    if (s === true || s === undefined) return;
    if (s === false) { errs.push({ path: p, msg: 'is not allowed' }); return; }
    const E = (msg) => errs.push({ path: p, msg });
    if (s.$ref) {
      const target = s.$ref.replace(/^#\/?/, '').split('/').filter(Boolean).reduce((o, k) => o?.[k], root);
      if (!target) E(`unresolved $ref ${s.$ref}`); else walk(target, v, p);
    }
    if (s.type !== undefined) { const ts = [].concat(s.type); if (!ts.some((t) => isType(v, t))) { E(`must be ${ts.join(' or ')}, is ${typeOf(v)}`); return; } }
    if (s.enum && !s.enum.some((e) => same(e, v))) E(`must be one of ${s.enum.join(', ')}, is ${JSON.stringify(v)}`);
    if ('const' in s && !same(s.const, v)) E(`must be ${JSON.stringify(s.const)}, is ${JSON.stringify(v)}`);
    if (typeof v === 'number') {
      if (s.minimum !== undefined && v < s.minimum) E(`${v} is under the minimum ${s.minimum}`);
      if (s.maximum !== undefined && v > s.maximum) E(`${v} is over the maximum ${s.maximum}`);
      if (s.exclusiveMinimum !== undefined && v <= s.exclusiveMinimum) E(`${v} must be over ${s.exclusiveMinimum}`);
      if (s.exclusiveMaximum !== undefined && v >= s.exclusiveMaximum) E(`${v} must be under ${s.exclusiveMaximum}`);
    }
    if (typeof v === 'string') {
      if (s.minLength !== undefined && v.length < s.minLength) E(`is shorter than ${s.minLength}`);
      if (s.maxLength !== undefined && v.length > s.maxLength) E(`is longer than ${s.maxLength}`);
      if (s.pattern && !new RegExp(s.pattern).test(v)) E(`does not match ${s.pattern}`);
    }
    if (Array.isArray(v)) {
      if (s.minItems !== undefined && v.length < s.minItems) E(`has ${v.length} items, needs at least ${s.minItems}`);
      if (s.maxItems !== undefined && v.length > s.maxItems) E(`has ${v.length} items, allows at most ${s.maxItems}`);
      if (s.uniqueItems && new Set(v.map((x) => JSON.stringify(x))).size !== v.length) E('has duplicate items');
      (s.prefixItems ?? []).forEach((ps, i) => { if (i < v.length) walk(ps, v[i], `${p}[${i}]`); });
      if (s.items !== undefined) v.forEach((x, i) => { if (i >= (s.prefixItems?.length ?? 0)) walk(s.items, x, `${p}[${i}]`); });
      if (s.contains) {
        const n = v.filter((x) => validate(s.contains, x, root).length === 0).length;
        if (n < (s.minContains ?? 1)) E(`has ${n} items matching "contains", needs ${s.minContains ?? 1}`);
        if (s.maxContains !== undefined && n > s.maxContains) E(`has ${n} items matching "contains", allows ${s.maxContains}`);
      }
    }
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const keys = Object.keys(v);
      for (const r of s.required ?? []) if (!(r in v)) errs.push({ path: `${p}.${r}`, msg: 'is required' });
      if (s.minProperties !== undefined && keys.length < s.minProperties) E(`has ${keys.length} keys, needs at least ${s.minProperties}`);
      if (s.maxProperties !== undefined && keys.length > s.maxProperties) E(`has ${keys.length} keys, allows at most ${s.maxProperties}`);
      for (const k of keys) {
        if (s.propertyNames) { const pe = validate(s.propertyNames, k, root); if (pe.length) errs.push({ path: `${p}.${k}`, msg: `key ${pe[0].msg}` }); }
        let matched = false;
        if (s.properties?.[k] !== undefined) { matched = true; walk(s.properties[k], v[k], `${p}.${k}`); }
        for (const [pat, ps] of Object.entries(s.patternProperties ?? {})) if (new RegExp(pat).test(k)) { matched = true; walk(ps, v[k], `${p}.${k}`); }
        if (!matched && s.additionalProperties !== undefined) walk(s.additionalProperties, v[k], `${p}.${k}`);
      }
    }
    for (const sub of s.allOf ?? []) walk(sub, v, p);
    if (s.anyOf && !s.anyOf.some((sub) => validate(sub, v, root).length === 0)) E('matches none of anyOf');
    if (s.oneOf && s.oneOf.filter((sub) => validate(sub, v, root).length === 0).length !== 1) E('does not match exactly one of oneOf');
    if (s.not && validate(s.not, v, root).length === 0) E('matches a "not" schema');
    if (s.if) { if (validate(s.if, v, root).length === 0) { if (s.then) walk(s.then, v, p); } else if (s.else) walk(s.else, v, p); }
  };
  walk(schema, instance, '$');
  return errs;
}

const GATES = { params: 'G2', rig: 'G220', material: 'G221', 'shot-manifest': 'G225', 'style-frames': 'G226', pipeline: 'G227', status: 'G231', toon: 'G150', grade: 'G217', assignment: 'G212' };
const USAGE = `usage: node schema-check.mjs [--film <film-root>] --schema ${Object.keys(GATES).join('|')} [--version v001] [--shot S4] [--material <id>] [--file <path>]
Validates the file against schema/<name>.schema.json (bounds read from params.json through $param). Files are found through tree.json:
  params params.json | rig lighting/<version>/rig.json (--shot checks one shot) | material resource-pack/<version>/materials/<id>.json | shot-manifest shots/<shot>.json
  style-frames style-frames/<version>/refs.json + looktarget.json | pipeline pipeline/<version>/pipeline.json (exactly one json file there) | status status.json | toon toon/<version>/toon.json | grade grade/<version>/<shot>.json | assignment assignment/<version>/assignment.json
Also runs the checks a schema cannot say (light motivation and position, key to fill ratio, style frame S2 against S5, pipeline file count, sun and toon light direction,
material base colour inside the albedo range and its ramp present in toon.json, assignment ids that are film assets and film materials).
Exit 0 and "PASS <gate> ..." on pass; exit 1 and "FAIL <gate> <reason>" on refusal (G229 for a light with no motivation, G135 for the key to fill ratio, G156 and G161 for the toon line and light).`;

const rad = (d) => (d * Math.PI) / 180;
const sunDir = (el, az) => [Math.cos(rad(el)) * Math.sin(rad(az)), Math.sin(rad(el)), Math.cos(rad(el)) * Math.cos(rad(az))];
const angle = (a, b) => { const d = a.reduce((s, x, i) => s + x * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b) || 1); return (Math.acos(Math.max(-1, Math.min(1, d))) * 180) / Math.PI; };

function postChecks(name, inst, ctx) { // returns [{ gate, msg }]
  const { c, params, a } = ctx, out = [];
  const num = (k) => param(params, k, GATES[name]).value;
  if (name === 'rig') {
    const shots = Object.entries(inst.shots ?? {});
    const dirTol = Number(param(params, 'look.pyr.light_dir_tol_deg', 'G229').value), posTol = Number(param(params, 'look.pyr.light_pos_tol_m', 'G229').value);
    const charTol = Number(param(params, 'look.pyr.char_key_dir_tol_deg', 'G220').value);
    const ratios = [];
    const [rLo, rHi, rVar] = ['n1', 'n2', 'n3'].map((n) => Number(param(params, `look.s07.k02_key_to_fill_ratio.${n}`, 'G135').value));
    for (const [s, r] of shots) {
      const man = readJsonOpt(c.at('shot_manifest', { shot: s }));
      const objs = new Map((man?.objects ?? []).map((o) => [o.id, o]));
      const sun = r.lights.find((l) => l.kind === 'sun'), fill = r.lights.find((l) => l.kind === 'fill');
      const sd = sunDir(r.sun_elevation_deg, r.sun_azimuth_deg);
      for (const l of r.lights) {
        const natural = (['sun', 'sky', 'fill', 'rim'].includes(l.kind) || (l.id === 'bounce' && l.kind === 'point')) && (!l.motivation || ['sun', 'sky'].includes(l.motivation)); // sun, sky, fill and rim name no manifest object
        if (l.kind === 'sun' && Array.isArray(l.direction) && angle(l.direction, sd) > dirTol) out.push({ gate: 'G229', msg: `${s} sun direction is ${angle(l.direction, sd).toFixed(1)} deg off the set sun (tolerance ${dirTol})` });
        if (natural) continue;
        if (!l.motivation) { out.push({ gate: 'G229', msg: `${s} light ${l.id} has no motivation id` }); continue; }
        const o = objs.get(l.motivation);
        if (!o) { out.push({ gate: 'G229', msg: `${s} light ${l.id} names ${l.motivation}, which is not an object of the shot manifest` }); continue; }
        if (['lamp', 'point', 'spot'].includes(l.kind)) {
          if (!Array.isArray(l.position) || !Array.isArray(o.position)) out.push({ gate: 'G229', msg: `${s} light ${l.id} or its object ${l.motivation} has no position` });
          else if (Math.hypot(...l.position.map((x, i) => x - o.position[i])) > posTol) out.push({ gate: 'G229', msg: `${s} light ${l.id} lies more than ${posTol} m from ${l.motivation}` });
        }
      }
      if (r.character_key?.direction && angle(r.character_key.direction, sd) > charTol) out.push({ gate: 'G220', msg: `${s} character key light is ${angle(r.character_key.direction, sd).toFixed(1)} deg off the sun (tolerance ${charTol})` });
      if (r.character_key && sun && r.character_key.kelvin !== sun.kelvin) out.push({ gate: 'G220', msg: `${s} character key ${r.character_key.kelvin} K differs from the sun ${sun.kelvin} K` });
      if (sun && fill && fill.intensity > 0) { const q = sun.intensity / fill.intensity; ratios.push(q); if (q < rLo || q > rHi) out.push({ gate: 'G135', msg: `${s} key to fill ratio ${q.toFixed(2)} is outside ${rLo} to ${rHi}` }); }
    }
    if (ratios.length > 1) { const mean = ratios.reduce((x, y) => x + y, 0) / ratios.length; const v = ratios.reduce((x, y) => x + (y - mean) ** 2, 0) / ratios.length; if (v > rVar) out.push({ gate: 'G135', msg: `key to fill ratio varies by ${v.toFixed(3)} between shots (limit ${rVar})` }); }
  }
  if (name === 'style-frames') {
    const byId = {}; // frame keys may carry a label ("S1 indoor"): the id is the S-number prefix
    for (const [k, v] of Object.entries(inst.refs?.frames ?? {})) { const id = (k.match(/^S(?:10|[1-9])/) ?? [k])[0]; if (byId[id]) out.push({ gate: 'G226', msg: `frame ${id} appears twice` }); byId[id] = v; }
    const f = byId;
    const want = resolveParams({ $param: 'look.film.style_frames', as: 'enum' }, params, 'G226').map((s) => (s.match(/^S(?:10|[1-9])/) ?? [s])[0]);
    for (const s of want) if (!f[s]) out.push({ gate: 'G226', msg: `frame ${s} is missing` });
    if (Object.keys(f).length !== want.length) out.push({ gate: 'G226', msg: `${Object.keys(f).length} frames, needs ${want.length}` });
    if (f.S2 && f.S5 && f.S2.traffic_state === f.S5.traffic_state && f.S2.accent === f.S5.accent) out.push({ gate: 'G226', msg: 'S2 and S5 are equal in traffic state and accent colour' });
    const dir = path.dirname(c.at('shot_manifest', { shot: 'S1' }));
    const swatches = new Set();
    for (const fn of fs.existsSync(dir) ? fs.readdirSync(dir) : []) for (const k of Object.keys(readJsonOpt(path.join(dir, fn))?.swatches ?? {})) swatches.add(k);
    if (swatches.size) for (const [s, fr] of Object.entries(f)) if (!swatches.has(fr.accent)) out.push({ gate: 'G226', msg: `frame ${s} accent ${fr.accent} is not a swatch id of the shot manifests` });
  }
  if (name === 'pipeline') {
    const dir = path.dirname(c.at('pipeline_json', { version: a.version }));
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith('.json')) : [];
    if (files.length !== Number(num('look.pyr.pipeline_files'))) out.push({ gate: 'G227', msg: `${files.length} pipeline files in ${dir}, needs ${num('look.pyr.pipeline_files')}` });
  }
  if (name === 'toon') {
    const rig = readJsonOpt(c.at('lighting_rig', { version: a.version }));
    const tol = Number(num('look.s08.k08_light_direction_match.n1'));
    for (const [s, dir] of Object.entries(inst.lightDirection && !Array.isArray(inst.lightDirection) ? inst.lightDirection : a.shot ? { [a.shot]: inst.lightDirection } : {})) {
      const sun = rig?.shots?.[s]?.lights?.find((l) => l.kind === 'sun');
      if (!sun) { out.push({ gate: 'G161', msg: `no rig sun for ${s} to compare with the toon light` }); continue; }
      if (angle(dir, sun.direction) > tol) out.push({ gate: 'G161', msg: `${s} toon light is ${angle(dir, sun.direction).toFixed(1)} deg off the key light (limit ${tol})` });
    }
    const o = inst.outline;
    if (o) {
      const lo = Number(num('look.s08.k05_line_weight_by_distance.n1')), hi = Number(num('look.s08.k05_line_weight_by_distance.n2')), min = Number(num('look.s08.k05_line_weight_by_distance.n3'));
      if (o.farPx > 0) { const q = o.nearPx / o.farPx; if (q < lo || q > hi) out.push({ gate: 'G156', msg: `outline near to far ratio ${q.toFixed(2)} is outside ${lo} to ${hi}` }); }
      if (Math.min(o.nearPx, o.farPx) < min) out.push({ gate: 'G156', msg: `outline width under ${min} px` });
    }
  }
  if (name === 'material') {
    if (inst.baseColor) {
      const lin = (x) => { const v = parseInt(x, 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const [r, g, b] = [1, 3, 5].map((i) => lin(inst.baseColor.slice(i, i + 2)));
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const lo = Number(param(params, 'look.s04.k02_albedo_range.n1', 'G221').value), hi = Number(param(params, 'look.s04.k02_albedo_range.n2', 'G221').value);
      if (y < lo || y > hi) out.push({ gate: 'G221', msg: `baseColor ${inst.baseColor} has linear luma ${y.toFixed(3)}, outside ${lo} to ${hi} (SOP 04 K2)` });
    }
    if (inst.ramp) {
      const toon = readJsonOpt(c.at('toon', { version: a.version }));
      // with no toon file yet, "default" is Layout's built-in ramp (look.js falls back to today's values); a named ramp needs the file
      if (!(toon === null && inst.ramp === 'default') && !toon?.ramps?.[inst.ramp]) out.push({ gate: 'G221', msg: `ramp ${inst.ramp} is not a ramp of toon/${a.version}/toon.json` });
    }
  }
  if (name === 'assignment') {
    const enumOf = (k) => (Array.isArray(c.tree.variables?.[k]) ? new Set(c.tree.variables[k]) : null);
    const assets = enumOf('asset'), mats = enumOf('material');
    for (const [where, t] of [['default', inst.default], ...Object.entries(inst.shots ?? {}).map(([s, v]) => [`shots.${s}`, v])]) {
      for (const [kind, map] of Object.entries(t ?? {})) for (const [k, id] of Object.entries(map ?? {})) {
        if (kind === 'assets' && assets && !assets.has(k)) out.push({ gate: 'G212', msg: `${where}.assets.${k} is not a film asset` });
        if (mats && !mats.has(id)) out.push({ gate: 'G212', msg: `${where}.${kind}.${k} material ${id} is not a film material` });
      }
    }
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = parseArgs(process.argv.slice(2), { value: ['film', 'schema', 'version', 'shot', 'material', 'file'] }, 'G2', USAGE);
  const G = GATES[a.schema];
  if (!G) fail('G2', `--schema must be one of ${Object.keys(GATES).join(', ')}`);
  const c = context(a, G);
  const params = a.schema === 'params' ? null : loadParams(c);
  const need = (k) => { if (!a[k]) fail(G, `--schema ${a.schema} needs --${k}`); };
  let file, inst;
  const load = (f) => { const j = readJsonOpt(f); return j ?? fail(G, `cannot read ${f}`); };
  switch (a.schema) {
    case 'params': file = a.file ?? c.at('params'); inst = load(file); break;
    case 'rig': need('version'); file = a.file ?? c.at('lighting_rig', { version: a.version }); inst = load(file); if (a.shot) { if (!inst.shots?.[a.shot]) fail(G, `rig.json has no shot ${a.shot}`); inst = { ...inst, shots: { [a.shot]: inst.shots[a.shot] } }; } break;
    case 'material': need('version'); need('material'); file = a.file ?? c.at('material_file', { material: a.material, version: a.version }); inst = load(file); break;
    case 'shot-manifest': need('shot'); file = a.file ?? c.at('shot_manifest', { shot: a.shot }); inst = load(file); break;
    case 'style-frames': need('version'); file = c.at('style_refs', { version: a.version }); inst = { refs: load(file), looktarget: load(c.at('style_looktarget', { version: a.version })) }; break;
    case 'pipeline': need('version'); file = a.file ?? c.at('pipeline_json', { version: a.version }); inst = load(file); break;
    case 'status': file = a.file ?? c.at('status'); inst = load(file); break;
    case 'toon': need('version'); file = a.file ?? c.at('toon', { version: a.version }); inst = load(file); break;
    case 'assignment': need('version'); file = a.file ?? c.at('assignment_map', { version: a.version }); inst = load(file); break;
    case 'grade': need('version'); need('shot'); file = a.file ?? c.at('grade', { version: a.version, shot: a.shot }); inst = load(file); break;
    default: break;
  }
  const schemaPath = path.join(HERE, '..', 'schema', `${a.schema}.schema.json`);
  if (!fs.existsSync(schemaPath)) fail(G, `no schema file ${schemaPath}`);
  const raw = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
  const schema = params ? resolveParams(raw, params, G) : raw;
  const errs = validate(schema, inst).map((e) => ({ gate: G, msg: `${e.path} ${e.msg}` }));
  if (params) errs.push(...postChecks(a.schema, inst, { c, params, a }));
  toolCall('schema-check', process.argv.slice(2));
  if (errs.length) {
    for (const e of errs.slice(1, 10)) console.log(`VIOLATION ${e.gate} ${e.msg}`);
    fail(errs[0].gate, `${a.schema} ${path.relative(c.filmRoot, file)}: ${errs[0].msg}${errs.length > 1 ? ` (+${errs.length - 1} more)` : ''}`);
  }
  console.log(`PASS ${G} ${a.schema} ${path.relative(c.filmRoot, file)} has 0 violations`);
}
