#!/usr/bin/env node
// Mask-scoped grade (AC-look G217, G146, G189). Look's one rewritten copy of the Layout light-grade.js: mask-only.
// Left out on purpose: vignette, split tone, contrast curve, sun glow, any pass over the whole frame.
//
// export gradeMasked(frame, maskId, params)
//   frame  = { width, height, data: Float32Array|Uint8ClampedArray RGBA (linear 0..1 for Float32, 0..255 for Uint8),
//              masks: { [maskId]: Uint8Array|Float32Array width*height, coverage 0..1 or 0..255 },
//              maskIds: string[]  (the ids of masks-spec.json; required, no default) }
//   params = { gain:[r,g,b]=1, lift:[r,g,b]=0, saturation=1, strength=1 }  linear gain, linear lift, saturation about luma, blend 0..1
// Only pixels with mask coverage > 0 are written; every other pixel keeps its bytes. maskId must be an id of the masks spec, else FAIL G217.
//
// node light-grade-masked.mjs --check <grade.json> [--masks <masks-spec.json>]
//   grade.json = { entries: [ { mask|maskId, params, signature } ] }
//   exit 1 with `FAIL G217 <reason>` when any entry has no mask id, a mask id outside the spec, or no signature (look.pyr.unmasked_grades = 0).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const fail = (why) => { throw new Error(`FAIL G217 ${why}`); };

function idsOfSpec(spec) {
  const list = Array.isArray(spec) ? spec : spec.ids ?? spec.masks ?? Object.keys(spec);
  return (Array.isArray(list) ? list : Object.keys(list)).map((x) => (typeof x === 'string' ? x : x.id)).filter(Boolean);
}

function maskIdsOf(frame) {
  if (Array.isArray(frame.maskIds) && frame.maskIds.length) return frame.maskIds;
  fail('frame.maskIds missing: pass the ids of masks-spec.json');
}

export function gradeMasked(frame, maskId, params = {}) {
  if (!maskId || typeof maskId !== 'string') fail('grade entry needs a mask id');
  if (!maskIdsOf(frame).includes(maskId)) fail(`mask id ${maskId} is not an id of masks-spec.json`);
  const mask = frame.masks?.[maskId];
  const { width, height, data } = frame;
  if (!mask || mask.length !== width * height) fail(`mask ${maskId} missing or not width*height`);
  if (!data || data.length !== width * height * 4) fail('frame.data is not width*height RGBA');
  const gain = params.gain ?? [1, 1, 1], lift = params.lift ?? [0, 0, 0], saturation = params.saturation ?? 1, strength = params.strength ?? 1;
  const scale = data instanceof Float32Array ? 1 : 255, mscale = mask instanceof Float32Array ? 1 : 255;
  for (let p = 0; p < mask.length; p += 1) {
    const w = (mask[p] / mscale) * strength;
    if (!(w > 0)) continue;
    const o = p * 4;
    const c = [data[o] / scale, data[o + 1] / scale, data[o + 2] / scale];
    const g = c.map((v, k) => v * gain[k] + lift[k]);
    const l = 0.2126 * g[0] + 0.7152 * g[1] + 0.0722 * g[2];
    for (let k = 0; k < 3; k += 1) {
      const v = l + (g[k] - l) * saturation;
      data[o + k] = (c[k] + (v - c[k]) * Math.min(1, w)) * scale;
    }
  }
  return frame;
}

const ENTRY_KEYS = new Set(['mask', 'maskId', 'params', 'signature']);
const PARAM_KEYS = new Set(['gain', 'lift', 'saturation', 'strength']); // strength is the 0..1 blend of the mask

function check(gradePath, specPath) {
  if (!fs.existsSync(gradePath)) fail(`grade file missing: ${gradePath}`);
  if (!specPath || !fs.existsSync(specPath)) fail('masks spec missing: pass --masks <masks-spec.json>');
  const ids = idsOfSpec(JSON.parse(fs.readFileSync(specPath, 'utf8')));
  if (!ids.length) fail('masks spec holds 0 ids');
  const entries = JSON.parse(fs.readFileSync(gradePath, 'utf8')).entries ?? [];
  const bad = [];
  entries.forEach((e, i) => {
    const m = e.mask ?? e.maskId;
    if (!m) bad.push(`entry ${i} has no mask id`);
    else if (!ids.includes(m)) bad.push(`entry ${i} mask ${m} not in the spec`);
    if (!e.signature) bad.push(`entry ${i} has no signature`);
    for (const k of Object.keys(e)) if (!ENTRY_KEYS.has(k)) bad.push(`entry ${i} has key ${k} outside mask, params, signature`);
    for (const k of Object.keys(e.params ?? {})) if (!PARAM_KEYS.has(k)) bad.push(`entry ${i} params key ${k} is outside gain, lift, saturation`);
  });
  if (bad.length) fail(`${bad.length} unmasked or unsigned grade entries (look.pyr.unmasked_grades must be 0): ${bad.join('; ')}`);
  console.log(`GRADE ${entries.length} entries, all with a mask id of the spec and a signature`);
}

function main(argv) {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log('usage: node light-grade-masked.mjs --check <grade.json> --masks <masks-spec.json>   (library: import { gradeMasked }); exit 0 pass, 1 FAIL G217 <reason>');
    return 0;
  }
  try {
    const ci = argv.indexOf('--check'), mi = argv.indexOf('--masks');
    if (ci < 0) fail('usage: --check <grade.json> --masks <masks-spec.json>');
    check(argv[ci + 1], mi >= 0 ? argv[mi + 1] : null);
    return 0;
  } catch (e) { console.log(e.message.startsWith('FAIL') ? e.message : `FAIL G217 ${e.message}`); return 1; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main(process.argv.slice(2)));
