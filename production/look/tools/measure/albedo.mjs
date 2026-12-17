#!/usr/bin/env node
// Albedo and roughness of one material, from its json and its base-colour map. Serves three gates:
//   G80  base colour, metalness and roughness exist; metalness within look.s04.k01_metal_roughness_pbr_set.n1 of 0 or 1 on 95 % of texels (metalness map when present, else the scalar);
//        mean roughness >= look.film.rough_min (>= look.q.metal_rough_min for kind metal; roughness map mean when present, else three.roughness).
//   G81  linear luma of 98 % (n3) of albedo texels within look.s04.k02_albedo_range.n1 to .n2, non-emissive materials only.
//   G122 mean albedo luma within look.s06.k06_albedo_range.n1 to .n2; the p99 texel luma <= n3 (bright whites).
// Maps are the files in maps.albedo.file, maps.metalness.file, maps.roughness.file under resource-pack/<v>/textures/ (PNG, or JPEG through PIL). Texels are sampled on a 256x256 grid at most.
import fs from 'node:fs';
import { setup, pn, fail, done, wrongGate, readJsonOpt, readImage, linLuma, mean, pct, f3 } from './_img2.mjs';

const USAGE = `usage: node measure/albedo.mjs <film-root> G80|G81|G122 material:<id> <vNNN>   |   --film <root> --material <id> --version <vNNN> --gate <G>
Exit 0 + "PASS <G> ..." or exit 1 + "FAIL <G> <reason>". SKIP-as-pass for G81 and G122 when the emissive colour is not #000000 or its intensity is above 0.`;
const S = setup('G81', USAGE);
wrongGate(S.G, 'albedo', ['G80', 'G81', 'G122']);
if (S.kind !== 'material') fail(S.G, `scope must be material:<id>, got ${S.kind}`);
const { G, params } = S, id = S.val;
const m = readJsonOpt(S.c.at('material_file', { material: id, version: S.version })) ?? fail(G, `no material file for ${id}`);
const tex = (k) => {
  const f = m.maps?.[k]?.file; if (!f) return null;
  const p = S.c.at('resource_map', { version: S.version, material: id, mapkind: k });
  if (!fs.existsSync(p)) fail(G, `${id} map ${k} file ${f} does not exist`);
  const img = readImage(p, S.c, G), step = Math.max(1, Math.floor(Math.max(img.w, img.h) / 256)), px = [];
  for (let y = 0; y < img.h; y += step) for (let x = 0; x < img.w; x += step) { const i = (y * img.w + x) * 4; px.push([img.rgba[i], img.rgba[i + 1], img.rgba[i + 2]]); }
  return px;
};
const bad = [], lines = [];
if (G === 'G80') {
  const tol = pn(params, 'look.s04.k01_metal_roughness_pbr_set.n1', G), rMin = pn(params, 'look.film.rough_min', G);
  if (!m.maps?.albedo) bad.push(`${id} has no base colour map`);
  const metal = m.three?.metalness, rough = m.three?.roughness;
  if (typeof metal !== 'number') bad.push(`${id} has no metalness`);
  if (typeof rough !== 'number') bad.push(`${id} has no roughness`);
  const mm = tex('metalness');
  if (mm) {
    const ok = mm.filter(([r]) => { const v = r / 255; return v <= tol || v >= 1 - tol; }).length / mm.length * 100;
    lines.push(`metalness within ${tol} of 0 or 1 on ${f3(ok)} % of texels`);
    if (ok < 95) bad.push(`${id} metalness is within ${tol} of 0 or 1 on only ${f3(ok)} % of texels, need 95 % (look.s04.k01_metal_roughness_pbr_set.n1)`);
  } else if (typeof metal === 'number') {
    lines.push(`metalness ${metal}`);
    if (Math.min(Math.abs(metal), Math.abs(1 - metal)) > tol) bad.push(`${id} metalness ${metal} is not within ${tol} of 0 or 1`);
  }
  const rm = tex('roughness'), rch = m.maps?.roughness?.packed ? Math.max(0, ['r', 'g', 'b'].findIndex((k) => m.maps.roughness.channels?.[k] === 'roughness')) : 0; // packed ORM: read the roughness channel
  const meanRough = rm ? mean(rm.map((px) => px[rch] / 255)) : rough;
  if (typeof meanRough === 'number') {
    lines.push(`mean roughness ${f3(meanRough)}`);
    if (meanRough < rMin) bad.push(`${id} mean roughness ${f3(meanRough)} is under ${rMin} (look.film.rough_min)`);
    if (typeof metal === 'number' && metal >= 0.5) { const mr = pn(params, 'look.q.metal_rough_min', G); if (meanRough < mr) bad.push(`${id} metal mean roughness ${f3(meanRough)} is under ${mr} (look.q.metal_rough_min)`); }
  }
} else {
  const em = m.three?.emissive ?? m.emissive, inten = m.three?.emissiveIntensity ?? m.emissiveIntensity ?? (em && typeof em === 'object' && !Array.isArray(em) ? em.intensity : undefined);
  const col = em && typeof em === 'object' && !Array.isArray(em) ? (em.color ?? em.colour) : em;
  const colOn = typeof col === 'string' ? !/^#?0{6}$/.test(col) && col !== '' : Array.isArray(col) ? col.some((v) => v > 0) : typeof col === 'number' ? col !== 0 : false;
  if (colOn || inten > 0) toolSkip();
  const al = tex('albedo') ?? fail(G, `${id} has no albedo map`);
  const lum = al.map(([r, g, b]) => linLuma(r, g, b));
  if (G === 'G81') {
    const lo = pn(params, 'look.s04.k02_albedo_range.n1', G), hi = pn(params, 'look.s04.k02_albedo_range.n2', G), need = pn(params, 'look.s04.k02_albedo_range.n3', G);
    const share = (lum.filter((v) => v >= lo && v <= hi).length / lum.length) * 100;
    lines.push(`${f3(share)} % of texels in ${lo} to ${hi} linear luma`);
    if (share < need) bad.push(`${id} only ${f3(share)} % of albedo texels are in ${lo} to ${hi}, need ${need} % (look.s04.k02_albedo_range)`);
  } else {
    const lo = pn(params, 'look.s06.k06_albedo_range.n1', G), hi = pn(params, 'look.s06.k06_albedo_range.n2', G), white = pn(params, 'look.s06.k06_albedo_range.n3', G);
    const mu = mean(lum), p99 = pct(lum, 99);
    lines.push(`mean ${f3(mu)} in ${lo} to ${hi}, p99 ${f3(p99)} <= ${white}`);
    if (mu < lo || mu > hi) bad.push(`${id} mean albedo luma ${f3(mu)} is outside ${lo} to ${hi} (look.s06.k06_albedo_range)`);
    if (p99 > white) bad.push(`${id} bright whites: p99 albedo luma ${f3(p99)} is over ${white} (look.s06.k06_albedo_range.n3)`);
  }
}
function toolSkip() { console.log(`SKIP ${G} ${id} is emissive, albedo range does not apply`); process.exit(0); }
done(G, 'albedo', [`${id} ${lines.join(', ')}`], bad);
