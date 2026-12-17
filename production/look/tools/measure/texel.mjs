#!/usr/bin/env node
// G84: texel density of one material, in pixels per metre = albedo map size / tile_m (both written by tools/material-make.mjs).
// Target by distance class from look.film.texel_target ("near 512, mid 256, far 128"). The material json names its class in `distance` (near, mid, far) or surface.distance; --band overrides.
// Ratio density / target must lie within look.s04.k05_texel_density.n1 to .n2 and within look.q.texel_ratio.
import { setup, pn, pr, pv, fail, done, wrongGate, readJsonOpt, f3 } from './_img2.mjs';

const USAGE = `usage: node measure/texel.mjs <film-root> G84 material:<id> <vNNN>   |   --film <root> --material <id> --version <vNNN> [--band near|mid|far]
Exit 0 + "PASS G84 ..." or exit 1 + "FAIL G84 <reason>". Refuses a material with no albedo map size, no tile_m or no distance class.`;
const S = setup('G84', USAGE, { value: ['band'] });
wrongGate(S.G, 'texel', ['G84']);
if (S.kind !== 'material') fail(S.G, `scope must be material:<id>, got ${S.kind}`);
const [lo, hi] = [pn(S.params, 'look.s04.k05_texel_density.n1', S.G), pn(S.params, 'look.s04.k05_texel_density.n2', S.G)], rq = pr(S.params, 'look.q.texel_ratio', S.G);
const m = readJsonOpt(S.c.at('material_file', { material: S.val, version: S.version })) ?? fail(S.G, `no material file for ${S.val}`);
const band = S.a.band ?? m.distance ?? m.surface?.distance ?? fail(S.G, `${S.val} names no distance class (near, mid, far)`);
const t = String(pv(S.params, 'look.film.texel_target', S.G)).match(new RegExp(`${band}\\s+(\\d+)`));
if (!t) fail(S.G, `look.film.texel_target has no value for ${band}`);
const target = Number(t[1]), size = m.maps?.albedo?.size, tile = m.tile_m;
if (!(size > 0)) fail(S.G, `${S.val} has no albedo map size`);
if (!(tile > 0)) fail(S.G, `${S.val} has no tile_m`);
const dens = size / tile, ratio = dens / target, bad = [];
if (ratio < lo || ratio > hi) bad.push(`${S.val} ${dens.toFixed(0)} px/m is ${f3(ratio)} x the ${band} target ${target} px/m, outside ${lo} to ${hi} (look.s04.k05_texel_density)`);
if (ratio < rq[0] || ratio > rq[1]) bad.push(`${S.val} ratio ${f3(ratio)} is outside ${rq[0]} to ${rq[1]} (look.q.texel_ratio)`);
done(S.G, 'texel', [`${S.val} ${dens.toFixed(0)} px/m, ${band} target ${target} px/m, ratio ${f3(ratio)}`], bad);
