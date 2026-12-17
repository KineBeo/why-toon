#!/usr/bin/env node
// Step 07/08 look match against kai-target (SOP 07 K7 K11, SOP 08 K1 K10): one rendered frame and its mask passes.
//   shadow   mean colour of set shadow pixels: N.L <= 0 in the light pass, or lit by N.L but darker than shadowCut x the median luma of the lit pixels
//            of the same id (a cast shadow). Hue (deg), saturation (0..1) and value (0..255) of that mean colour, HSV.
//   satRatio mean HSV saturation on screen of the lit road pixels over the mean HSV saturation of the asphalt albedo texels (the material that zone asphalt
//            maps to in assignment.json for the shot); the same for houses against the plaster material. 1.0 = the render keeps the material saturation.
//   lumaStd  std of 8-bit Rec.709 luma over the frame, and whether it lies inside the golden min..max (style-frames golden.json, GOLDEN-M1).
// Not a gate: it prints one JSON line per frame so the step 08 report and sheet carry the numbers. Exit 1 with "FAIL <reason>" on a missing input.
//   node look-match.mjs --film <film-root> --shot S4 --version v001 [--frame 01195]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng, hsvOf, lumaAt, classMask, idMask, loadPasses, readJsonOpt } from './_img.mjs';

export const SHADOW_CUT = 0.6;
const SET_EXCLUDE = new Set(['character', 'face', 'sky', 'text', 'accent']);

export function meanHsv(img, mask) {
  let r = 0, g = 0, b = 0, c = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]) { r += img.data[i * 4]; g += img.data[i * 4 + 1]; b += img.data[i * 4 + 2]; c++; }
  if (!c) return { hue: NaN, sat: NaN, val: NaN, n: 0 };
  const o = hsvOf(r / c, g / c, b / c);
  return { hue: o.h, sat: o.s, val: o.v * 255, n: c };
}
export function meanPixelSat(data, n, mask = null) {
  let s = 0, c = 0;
  for (let i = 0; i < n; i++) { if (mask && !mask[i]) continue; s += hsvOf(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]).s; c++; }
  return c ? s / c : NaN;
}
// shadow mask of the set: ps = { idx, ids, lit, any }. A pixel lit by N.L counts as cast shadow when its luma is under cut x the median lit luma of its id.
export function shadowMask(img, ps, cut = SHADOW_CUT) {
  const set = idMask(ps, (e) => !SET_EXCLUDE.has(e.class) && !String(e.id).startsWith('character'));
  const n = set.length, byId = new Map();
  for (let i = 0; i < n; i++) if (set[i] && ps.lit[i]) { const k = ps.idx[i]; if (!byId.has(k)) byId.set(k, []); byId.get(k).push(lumaAt(img.data, i)); }
  const med = new Map([...byId].map(([k, a]) => { a.sort((x, y) => x - y); return [k, a[a.length >> 1]]; }));
  const m = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (set[i]) m[i] = !ps.lit[i] || lumaAt(img.data, i) < cut * (med.get(ps.idx[i]) ?? 0) ? 1 : 0;
  return m;
}
export function lumaStd(img) {
  let s = 0, s2 = 0; const n = img.w * img.h;
  for (let i = 0; i < n; i++) { const l = lumaAt(img.data, i); s += l; s2 += l * l; }
  const m = s / n; return Math.sqrt(Math.max(0, s2 / n - m * m));
}
// albedo saturation of one material: mean HSV saturation of its albedo map texels, else of its baseColor
export function albedoSat(laneDir, mat) {
  const p = mat?.maps?.albedo?.path;
  if (p && fs.existsSync(path.join(laneDir, p)) && /\.png$/i.test(p)) { const t = decodePng(path.join(laneDir, p)); return meanPixelSat(t.data, t.w * t.h); }
  const h = /^#[0-9a-fA-F]{6}$/.test(mat?.baseColor ?? '') ? mat.baseColor : null;
  if (!h) return NaN; const v = parseInt(h.slice(1), 16); return hsvOf((v >> 16) & 255, (v >> 8) & 255, v & 255).s;
}

const main = async () => {
  const { parseArgs, context, fail } = await import('../_lib.mjs');
  const USAGE = 'usage: node look-match.mjs --film <film-root> --shot S4 --version v001 [--frame 01195]';
  const a = parseArgs(process.argv.slice(2), { value: ['film', 'shot', 'version', 'frame'] }, 'G?', USAGE);
  if (!a.shot || !a.version) fail('G?', 'needs --shot and --version');
  const c = context(a, 'G?');
  const dir = path.dirname(c.at('frame_png', { version: a.version, shot: a.shot, frame: '00000' }));
  const frames = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((x) => /^\d+\.png$/.test(x) && (!a.frame || x === `${String(a.frame).padStart(5, '0')}.png`));
  if (!frames.length) fail('G?', `no frame ${a.frame ?? ''} in ${dir}`);
  const golden = readJsonOpt(c.at('style_golden', { version: a.version })) ?? fail('G?', 'no golden.json (tree key style_golden)');
  const gStd = golden.all?.lumaStd ?? golden.overall?.lumaStd ?? golden.lumaStd;
  const asg = readJsonOpt(c.at('assignment_map', { version: a.version })) ?? {};
  const zoneMat = (z) => asg.shots?.[a.shot]?.zones?.[z] ?? asg.default?.zones?.[z];
  const mat = (id) => readJsonOpt(path.join(c.laneDir, `resource-pack/${asg.version ?? a.version}/materials/${id}.json`));
  const alb = { road: albedoSat(c.laneDir, mat(zoneMat('asphalt'))), house: albedoSat(c.laneDir, mat(zoneMat('plaster'))) };
  for (const f of frames) {
    const digits = f.slice(0, -4), img = decodePng(path.join(dir, f));
    const ps = loadPasses({ c, gate: 'G?', version: a.version }, a.shot, { digits }, ['id', 'light']);
    const sh = meanHsv(img, shadowMask(img, ps)), out = { shot: a.shot, frame: digits, shadow: { hue: +sh.hue.toFixed(1), sat: +sh.sat.toFixed(3), val: +sh.val.toFixed(1), px: sh.n } };
    for (const k of ['road', 'house']) { const m = classMask(ps, k); for (let i = 0; i < m.length; i++) m[i] = m[i] && ps.lit[i] ? 1 : 0;
      const s = meanPixelSat(img.data, m.length, m); out[`${k}Sat`] = +s.toFixed(3); out[`${k}AlbedoSat`] = +alb[k].toFixed(3); out[`${k}SatRatio`] = +(s / alb[k]).toFixed(2); }
    const std = lumaStd(img); out.lumaStd = +std.toFixed(1);
    if (gStd) { out.golden = [gStd.min, gStd.max]; out.lumaStdInGolden = std >= gStd.min && std <= gStd.max; }
    console.log(JSON.stringify(out));
  }
};
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
