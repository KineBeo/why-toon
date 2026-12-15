// AC-6 G11 SLICE-3 WEAR. Run from the library root:
//   node <film>/why-toon/characters/creator/wear-test.mjs --baseline          (once, before the wear code: saves the before frames)
//   node <film>/why-toon/characters/creator/wear-test.mjs --states clean,dust,torn [--mutant]
// Every approved cast (CASTS) is rendered in the front sheet view at 480x854, once as it is (no wear field) and once per state.
// clean and no-wear must equal the before frame (0 px). dust and torn must differ, and only inside the worn clothing: a key frame paints
// the meshes that carry a wear decal (material.userData.wear) flat green; a changed pixel outside that mask (dilated 3 px: the post pass blurs an edge by a pixel or two) counts as
// "outside" (the face included), bar 0.
// --mutant serves a copy of style/wear.json whose clean state carries the dust decals (main.js ?wear=) and must be caught.
// Proof: the worker and farmer roles in clean | dust | torn, 3/4 view, to <film design>/characters/ac6/4c-wear-ba.jpg.
// Results stream to <film design>/characters/ac6/wear-<tag>.json.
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
const CASTS = ['engineer', 'taxidriver', 'worker-a', 'worker-b', 'braess'], PROOF_ROLES = ['worker', 'farmer'];
const STATES = opt('--states', 'clean,dust,torn').split(','), BASELINE = has('--baseline'), MUTANT = has('--mutant');
const TAG = BASELINE ? 'baseline' : MUTANT ? 'mutant' : 'run';
const OUTD = 'creator/out-wear', BEFORE = path.join(CHAR, OUTD, 'before');
for (const d of ['casts', 'shots', 'before']) fs.mkdirSync(path.join(CHAR, OUTD, d), { recursive: true });
const OUTF = path.join(FILM, DESIGN, `characters/ac6/wear-${TAG}.json`), PROOF = path.join(FILM, DESIGN, 'characters/ac6/4c-wear-ba.jpg');
fs.mkdirSync(path.dirname(OUTF), { recursive: true });

let wearFile = 'style/wear.json';
if (MUTANT) {
  const w = rj(wearFile); w.states.clean = w.states.dust;
  wearFile = `${OUTD}/wear-mutant.json`; fs.writeFileSync(path.join(CHAR, wearFile), JSON.stringify(w, null, 1) + '\n');
}

// test casts and shots live outside casts/ and shots/, so the film gates do not see them
const base = rj('shots/idle-engineer.json'), I = index();
const jobs = [];
const put = (id, cast, view, kind) => {
  fs.writeFileSync(path.join(CHAR, `${OUTD}/casts/${id}.json`), JSON.stringify(cast, null, 1) + '\n');
  fs.writeFileSync(path.join(CHAR, `${OUTD}/shots/${id}.json`), JSON.stringify({ ...base, cast: `${OUTD}/casts/${id}.json` }, null, 1) + '\n');
  jobs.push({ id, view, kind });
};
const worn = (c, state) => (state === 'none' ? c : { ...c, wear: { state, amount: 1 } });
for (const name of CASTS) { const c = rj(`casts/${name}.json`); for (const s of BASELINE ? ['none'] : ['none', ...STATES]) put(`${name}--${s}`, worn(c, s), 'front', { cast: name, state: s }); }
if (!BASELINE && !MUTANT) for (const rid of PROOF_ROLES) { const c = M.roleCast(M.roleList(I.roles).find(r => r.id === rid)); for (const s of ['clean', 'dust', 'torn']) put(`role-${rid}--${s}`, worn(c, s), 'q', { role: rid, state: s }); }

async function grab(page, beforeUrl) {
  return page.evaluate(async beforeUrl => {
    const canvas = document.querySelector('canvas');
    const pix = async url => { const bmp = await createImageBitmap(await (await fetch(url)).blob()); const oc = new OffscreenCanvas(bmp.width, bmp.height), cx = oc.getContext('2d'); cx.drawImage(bmp, 0, 0); return { d: cx.getImageData(0, 0, bmp.width, bmp.height).data, w: bmp.width, h: bmp.height }; };
    window.render(1); const url = canvas.toDataURL('image/png'), A = await pix(url);
    // key frame: the meshes that carry a wear decal, flat green
    const worn = []; for (const o of [window.CHAR.rig.root, ...window.CHAR.body.parts.loose]) o.traverse(m => { if (m.isMesh && m.material?.userData?.wear) worn.push([m, m.material]); });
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
  }, beforeUrl);
}

const res = { test: 'AC-6 G11 SLICE-3 WEAR', tag: TAG, wearFile, size: '480x854', at: 1, rows: [] };
const save = () => fs.writeFileSync(OUTF, JSON.stringify(res, null, 1) + '\n');
const shotQ = j => `mode=sheet&view=${j.view}&shot=../${OUTD}/shots/${j.id}&at=1&wear=${encodeURIComponent(wearFile)}`;
const t0 = Date.now();
const { browser, page } = await openDemo(path.relative(LIB, CHAR), { w: 480, h: 854, q: shotQ(jobs[0]) });
const proof = {};
for (const [i, j] of jobs.entries()) {
  if (i) { const u = new URL(page.url()); u.search = '?' + shotQ(j); await page.goto(u.href); await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 }); }
  const bf = j.kind.cast && path.join(BEFORE, `${j.kind.cast}.png`);
  const beforeUrl = !BASELINE && bf ? 'data:image/png;base64,' + fs.readFileSync(bf).toString('base64') : null;
  const m = await grab(page, beforeUrl);
  if (BASELINE) fs.writeFileSync(bf, Buffer.from(m.url.split(',')[1], 'base64'));
  if (j.kind.role) proof[`${j.kind.role}--${j.kind.state}`] = m.url;
  delete m.url; res.rows.push({ ...j, ...m }); save();
  console.error(`  ${i + 1}/${jobs.length} ${j.id}: diff ${m.diff} px, outside the worn clothing ${m.outside} px, on the head ${m.face} px, worn meshes ${m.wornMeshes} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
if (Object.keys(proof).length) {
  const jpg = await page.evaluate(async ({ proof, roles }) => {
    const states = ['clean', 'dust', 'torn'], TW = 480, crop = [0, 120, 480, 700], TH = Math.round(crop[3] * TW / crop[2]), LH = 34;
    const oc = new OffscreenCanvas(TW * 3, (TH + LH) * roles.length), g = oc.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, oc.width, oc.height);
    g.font = 'bold 24px sans-serif'; g.fillStyle = '#222';
    for (const [r, role] of roles.entries()) for (const [c, s] of states.entries()) {
      const bmp = await createImageBitmap(await (await fetch(proof[`${role}--${s}`])).blob());
      g.drawImage(bmp, crop[0], crop[1], crop[2], crop[3], c * TW, r * (TH + LH) + LH, TW, TH); g.fillText(`${role}: ${s}`, c * TW + 12, r * (TH + LH) + 26);
    }
    const blob = await oc.convertToBlob({ type: 'image/jpeg', quality: 0.9 }); const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s);
  }, { proof, roles: PROOF_ROLES });
  fs.writeFileSync(PROOF, Buffer.from(jpg, 'base64')); console.log(`proof: ${path.relative(LIB, PROOF)}`);
}
await browser.close(); closeServer(); save();
if (BASELINE) { console.log(`baseline: ${CASTS.length} before frames in ${path.relative(LIB, BEFORE)}`); process.exit(0); }

const castRows = res.rows.filter(r => r.kind.cast);
const zero = castRows.filter(r => r.kind.state === 'none' || r.kind.state === 'clean'), wornRows = castRows.filter(r => r.kind.state !== 'none' && r.kind.state !== 'clean');
const zeroPx = zero.reduce((s, r) => s + r.diff, 0);
if (MUTANT) process.exit(line(zeroPx > 0, `G11 mutant (clean state given the dust decals in ${wearFile}): clean differs from before by ${zeroPx} px over ${zero.filter(r => r.diff > 0).length}/${zero.length} renders: ${zeroPx > 0 ? 'caught' : 'NOT caught'}`) ? 0 : 1);
const okZero = line(zeroPx === 0, `G11 clean: ${zero.length} renders (${CASTS.length} casts x no wear field + wear clean, front, 480x854) vs before: ${zeroPx} px differ (bar 0)`);
const okWorn = line(wornRows.every(r => r.diff > 500 && r.outside === 0 && r.face === 0), `G11 dust + torn: ${wornRows.map(r => `${r.kind.cast} ${r.kind.state} ${r.diff} px (outside ${r.outside}, head ${r.face})`).join(', ')} (bar > 500 px inside the worn clothing, 0 outside it, 0 on the head)`);
fs.rmSync(path.join(CHAR, OUTD, 'wear-mutant.json'), { force: true });
process.exit(okZero && okWorn ? 0 : 1);
