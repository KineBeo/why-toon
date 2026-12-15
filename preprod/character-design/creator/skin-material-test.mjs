// AC-6 G13 DECAL-MATERIAL. Run from the library root:
//   node <film>/why-toon/characters/creator/skin-material-test.mjs [--mutant]
// The five approved casts (front, 480x854) with no skin/material field must equal the wear test's before frames (creator/out-wear/before): 0 px.
// The same casts with skin marks may differ only on the head (0 px off the head circle). With hands metal and feet leather they may differ
// only inside the tagged meshes (key-frame mask, dilated 3 px: 0 px outside).
// --mutant plants a mole into every no-field cast (a default leaking into casts that never asked for one) and must be caught.
// Proof: casual with scar, mole, wrinkles, tattoo; soldier helmet cloth | metal; mechanic gloves cloth | leather (3/4) to <film design>/characters/ac6/5-skin-material-ba.jpg.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { linkFilm } from './films.mjs'; linkFilm();   // the film's casts, takes, parts and overlays (--film <dir> or LEMO_FILM) as core paths for this run
import { filmRoot, topic } from '../tools/film.mjs';
import * as M from './model.js';
const HERE = path.dirname(fileURLToPath(import.meta.url)), CHAR = path.resolve(HERE, '..'), FILM = filmRoot();
const DESIGN = topic().design_dir; // the film's design folder, from its topic.json
const LIB = (() => { let d = CHAR; while (!fs.existsSync(path.join(d, 'core/render/still.mjs'))) d = path.dirname(d); return d; })();
const { index } = await import('./serve.mjs');
const { openDemo, closeServer } = await import(path.join(LIB, 'core/render/page.mjs'));
const args = process.argv.slice(2), has = k => args.includes(k), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const line = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); return ok; };
const rj = f => JSON.parse(fs.readFileSync(path.join(CHAR, f), 'utf8'));
const CASTS = ['engineer', 'taxidriver', 'worker-a', 'worker-b', 'braess'], MUTANT = has('--mutant');
const TAG = MUTANT ? 'mutant' : 'run';
const OUTD = 'creator/out-skin', BEFORE = path.join(CHAR, 'creator/out-wear/before');
for (const d of ['casts', 'shots']) fs.mkdirSync(path.join(CHAR, OUTD, d), { recursive: true });
const OUTF = path.join(FILM, DESIGN, `characters/ac6/skin-material-${TAG}.json`), PROOF_JPG = path.join(FILM, DESIGN, 'characters/ac6/5-skin-material-ba.jpg');
fs.mkdirSync(path.dirname(OUTF), { recursive: true });

async function grab(page, beforeUrl, skinMask) {
  return page.evaluate(async ([beforeUrl, skinMask]) => { window.MASK_SKIN = skinMask;
    const canvas = document.querySelector('canvas');
    const pix = async url => { const bmp = await createImageBitmap(await (await fetch(url)).blob()); const oc = new OffscreenCanvas(bmp.width, bmp.height), cx = oc.getContext('2d'); cx.drawImage(bmp, 0, 0); return { d: cx.getImageData(0, 0, bmp.width, bmp.height).data, w: bmp.width, h: bmp.height }; };
    window.render(1); const url = canvas.toDataURL('image/png'), A = await pix(url);
    // key frame: the meshes that carry a wear decal, flat green
    const worn = []; for (const o of [window.CHAR.rig.root, ...window.CHAR.body.parts.loose]) o.traverse(m => { if (m.isMesh && (m.material?.userData?.material || (window.MASK_SKIN && m.material?.userData?.skin))) worn.push([m, m.material]); });
    let mask = null;
    if (worn.length) {
      for (const [m] of worn) { const k = m.material.clone(); k.map = null; k.color.setHex(0x00ff00); k.emissive?.setHex(0x00ff00); k.gradientMap = null; m.material = k; }
      window.render(1); const K = await pix(canvas.toDataURL('image/png'));
      for (const [m, x] of worn) m.material = x; window.render(1);
      mask = new Uint8Array(K.w * K.h);
      for (let p = 0; p < K.w * K.h; p++) if (K.d[4 * p + 1] > 150 && K.d[4 * p] < 120 && K.d[4 * p + 2] < 120) mask[p] = 1;
      for (let pass = 0; pass < 3; pass++) { const m2 = mask.slice(); for (let y = 1; y < K.h - 1; y++) for (let x = 1; x < K.w - 1; x++) { const p = y * K.w + x; if (!mask[p] && (mask[p - 1] || mask[p + 1] || mask[p - K.w] || mask[p + K.w])) m2[p] = 1; } mask = m2; }
    }
    const hd = window.CHAR.heads()[0], inHead = p => { const x = p % A.w, y = (p / A.w) | 0; return (x - hd.x) ** 2 + (y - hd.y) ** 2 <= hd.r ** 2; };
    let diff = 0, outside = 0, face = 0, maskPx = mask ? mask.reduce((s, v) => s + v, 0) : 0;
    if (beforeUrl) { const B = await pix(beforeUrl); for (let p = 0; p < A.w * A.h; p++) { const i = 4 * p; if (A.d[i] !== B.d[i] || A.d[i + 1] !== B.d[i + 1] || A.d[i + 2] !== B.d[i + 2]) { diff++; if (!mask || !mask[p]) outside++; if (inHead(p) && (!mask || !mask[p])) face++; } } }
    return { url, wornMeshes: worn.length, maskPx, diff, outside, face };
  }, [beforeUrl, skinMask]);
}


const base = rj('shots/idle-engineer.json'), I = index(), jobs = [];
const put = (id, cast, view, kind) => {
  fs.writeFileSync(path.join(CHAR, `${OUTD}/casts/${id}.json`), JSON.stringify(cast, null, 1) + '\n');
  fs.writeFileSync(path.join(CHAR, `${OUTD}/shots/${id}.json`), JSON.stringify({ ...base, cast: `${OUTD}/casts/${id}.json` }, null, 1) + '\n');
  jobs.push({ id, view, kind });
};
const MARKS = [{ kind: 'scar', at: [0.3, 0.62], size: 1 }, { kind: 'mole', at: [0.66, 0.38], size: 1 }, { kind: 'wrinkles', at: [0.5, 0.86], size: 1 }, { kind: 'tattoo', at: [0.16, 0.36], size: 1 }];
const withMat = (c, map) => { const o = structuredClone(c); for (const [k, m] of Object.entries(map)) if (o[k]) o[k].params = { ...o[k].params, material: m }; return o; };
for (const name of CASTS) {
  const c = rj(`casts/${name}.json`);
  put(`${name}--none`, MUTANT ? { ...c, skin: [MARKS[1]] } : c, 'front', { cast: name, v: 'none' });
  if (!MUTANT) { put(`${name}--skin`, { ...c, skin: MARKS }, 'front', { cast: name, v: 'skin' }); put(`${name}--mat`, withMat(c, { hands: 'metal', feet: 'leather' }), 'front', { cast: name, v: 'mat' }); }
}
const role = id => M.roleCast(M.roleList(I.roles).find(r => r.id === id));
const PROOF = [['casual', 'no field', role('casual')], ['casual', 'scar mole wrinkles tattoo', { ...role('casual'), skin: MARKS }],
  ['soldier', 'helmet cloth', role('soldier')], ['soldier', 'helmet metal', withMat(role('soldier'), { headwear: 'metal' })],
  ['mechanic', 'gloves cloth', role('mechanic')], ['mechanic', 'gloves leather', withMat(role('mechanic'), { hands: 'leather' })]];
if (!MUTANT) PROOF.forEach(([r, label, c], i) => put(`proof-${i}`, c, 'q', { proof: i, label: `${r}: ${label}` }));

const res = { test: 'AC-6 G13 DECAL-MATERIAL', tag: TAG, size: '480x854', at: 1, rows: [] };
const save = () => fs.writeFileSync(OUTF, JSON.stringify(res, null, 1) + '\n');
const shotQ = j => `mode=sheet&view=${j.view}&shot=../${OUTD}/shots/${j.id}&at=1`;
const t0 = Date.now();
const { browser, page } = await openDemo(path.relative(LIB, CHAR), { w: 480, h: 854, q: shotQ(jobs[0]) });
const proof = [];
for (const [i, j] of jobs.entries()) {
  if (i) { const u = new URL(page.url()); u.search = '?' + shotQ(j); await page.goto(u.href); await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 }); }
  const beforeUrl = j.kind.cast ? 'data:image/png;base64,' + fs.readFileSync(path.join(BEFORE, `${j.kind.cast}.png`)).toString('base64') : null;
  const m = await grab(page, beforeUrl, false);
  if (j.kind.proof !== undefined) proof[j.kind.proof] = [j.kind.label, m.url];
  delete m.url; res.rows.push({ ...j, ...m }); save();
  console.error(`  ${i + 1}/${jobs.length} ${j.id}: diff ${m.diff} px, outside mask ${m.outside} px, head ${m.face} px, tagged meshes ${m.wornMeshes} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
if (proof.length) {
  const jpg = await page.evaluate(async proof => {
    const TW = 480, crop = [0, 60, 480, 560], TH = Math.round(crop[3] * TW / crop[2]), LH = 34, cols = 2, rows = proof.length / cols;
    const oc = new OffscreenCanvas(TW * cols, (TH + LH) * rows), g = oc.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, oc.width, oc.height);
    g.font = 'bold 22px sans-serif'; g.fillStyle = '#222';
    for (const [i, [label, url]] of proof.entries()) { const r = Math.floor(i / cols), c = i % cols, bmp = await createImageBitmap(await (await fetch(url)).blob());
      g.drawImage(bmp, crop[0], crop[1], crop[2], crop[3], c * TW, r * (TH + LH) + LH, TW, TH); g.fillText(label, c * TW + 12, r * (TH + LH) + 26); }
    const blob = await oc.convertToBlob({ type: 'image/jpeg', quality: 0.9 }); const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s);
  }, proof);
  fs.writeFileSync(PROOF_JPG, Buffer.from(jpg, 'base64')); console.log(`proof: ${path.relative(LIB, PROOF_JPG)}`);
}
await browser.close(); closeServer(); save();
const rows = v => res.rows.filter(r => r.kind.v === v), none = rows('none'), zeroPx = none.reduce((s, r) => s + r.diff, 0);
if (MUTANT) process.exit(line(zeroPx > 0, `G13 mutant (a mole planted in every no-field cast): no-field differs from before by ${zeroPx} px over ${none.filter(r => r.diff > 0).length}/${none.length}: ${zeroPx > 0 ? 'caught' : 'NOT caught'}`) ? 0 : 1);
const ok0 = line(zeroPx === 0, `G13 no field: ${none.length} casts front 480x854 vs before: ${zeroPx} px differ (bar 0)`);
const okS = line(rows('skin').every(r => r.diff > 50 && r.diff === r.face), `G13 skin: ${rows('skin').map(r => `${r.kind.cast} ${r.diff} px (on head ${r.face}, off head ${r.diff - r.face})`).join(', ')} (bar > 50 px, all on the head)`);
const okM = line(rows('mat').every(r => r.diff > 50 && r.outside === 0), `G13 material (hands metal, feet leather): ${rows('mat').map(r => `${r.kind.cast} ${r.diff} px (outside tagged ${r.outside})`).join(', ')} (bar > 50 px, 0 outside)`);
process.exit(ok0 && okS && okM ? 0 : 1);
