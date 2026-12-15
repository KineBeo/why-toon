// AC-6 G9 SLICE-1 HIDE (layering). Run from the library root:
//   node <film>/why-toon/characters/creator/layering-test.mjs [--views q,front] [--roles a,b] [--headwear a,b] [--hair a,b] [--out file.json] [--mutant] [--table path]
// Every role x every headwear part x every hair part is dressed (hair coloured hair-ginger so the page can find its meshes; eyewear and
// facial hair taken off) and rendered at 480x854 in the sheet view. Per view the page renders the normal frame (saved with --frames),
// then two key frames in flat colours: hair in green with the hat on (hair pixels the viewer sees), and the hat in magenta with the hair
// hidden (the hat's footprint, eroded 1 px). A poking hair pixel is a hair pixel
// inside the hat's footprint or above the hat's top edge in its column (in a column the hat does not reach: above the hat's highest point). Bar: 0 poking pixels, except headwear the layering table marks
// open (style/layering.json "open": hair inside it shows by design).
// Mask x facial hair: a cast holds one facialhair slot (style/schemas/cast.schema.json), so a mask and a moustache cannot be worn together;
// the row checks that structurally and reports it.
// --mutant: copies style/layering.json with the hat-over-hair rule removed, serves that copy (CHAR.layeringFile query) and must find pokes.
// Results stream to --out (default <film design>/characters/ac6/layering-<tag>.json) after every combo.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { linkFilm } from './films.mjs'; linkFilm();   // the film's casts, takes, parts and overlays (--film <dir> or LEMO_FILM) as core paths for this run
import { filmRoot, topic } from '../tools/film.mjs';
import * as M from './model.js';
const HERE = path.dirname(fileURLToPath(import.meta.url)), CHAR = path.resolve(HERE, '..'), FILM = filmRoot(); // the film root: same.mjs sets LEMO_FILM (the Creator moved under preprod/character-design, two levels no longer reach the film)
const DESIGN = topic().design_dir; // the film's design folder, from its topic.json
const LIB = (() => { let d = CHAR; while (!fs.existsSync(path.join(d, 'core/render/still.mjs'))) d = path.dirname(d); return d; })();
const { index } = await import('./serve.mjs');
const { openDemo, closeServer } = await import(path.join(LIB, 'core/render/page.mjs'));
const args = process.argv.slice(2), has = k => args.includes(k), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const list = (k, all) => (opt(k) ? opt(k).split(',') : all);
const line = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); return ok; };
const rj = f => JSON.parse(fs.readFileSync(path.join(CHAR, f), 'utf8'));
const I = index(), PAL = rj('style/palette.json').colors, HAIR_COLOUR = 'hair-ginger', HAIR_HEX = PAL[HAIR_COLOUR].value.replace('#', '').toLowerCase();
const partsOf = kind => Object.keys(I.parts).filter(k => k.startsWith(`${kind}/`)).map(k => k.slice(kind.length + 1)).sort();
const roles = M.roleList(I.roles).filter(r => list('--roles', null)?.includes(r.id) ?? true);
const HEADWEAR = list('--headwear', partsOf('headwear')), HAIRS = list('--hair', partsOf('hair')), VIEWS = list('--views', ['q', 'front']);
const MUTANT = has('--mutant'), TAG = MUTANT ? 'mutant' : opt('--tag', 'run');
const OUTF = opt('--out', path.join(FILM, DESIGN, `characters/ac6/layering-${TAG}.json`)); fs.mkdirSync(path.dirname(OUTF), { recursive: true });

// ---- the table the run uses (the mutant serves a copy without the hat-over-hair rule) ----
let tableFile = opt('--table', 'style/layering.json');
const table = rj(tableFile);
if (MUTANT) {
  const cut = { ...table, rules: table.rules.filter(r => r.hides !== 'hair') };
  tableFile = 'creator/out-layering/layering-mutant.json';
  fs.mkdirSync(path.join(CHAR, 'creator/out-layering'), { recursive: true });
  fs.writeFileSync(path.join(CHAR, tableFile), JSON.stringify(cut, null, 1) + '\n');
}
const OPEN = new Set(table.open || []);

// ---- G9 mask x facial hair: structural ----
const schema = rj('style/schemas/cast.schema.json'), fhSlot = schema.properties.facialhair;
const single = !Array.isArray(fhSlot) && fhSlot.oneOf.every(o => o.type !== 'array');
const masks = partsOf('facialhair').filter(id => I.parts[`facialhair/${id}`].builder === 'bandana'), staches = partsOf('facialhair').filter(id => !masks.includes(id));
const maskOk = line(single, `G9 mask x facial hair: ${staches.length} moustaches x ${masks.length} masks (${masks.join(', ')}): the cast has ONE facialhair slot, so a mask replaces the moustache; 0 combinations can show a moustache under a mask (structural, no render)`);

// ---- casts and shots ----
const base = rj('shots/idle-engineer.json');
// test casts and shots live outside casts/ and shots/, so the film gates (which build every file under casts/) do not see them
const OUTD = 'creator/out-layering'; fs.mkdirSync(path.join(CHAR, OUTD, 'casts'), { recursive: true }); fs.mkdirSync(path.join(CHAR, OUTD, 'shots'), { recursive: true });
const combos = [];
for (const r of roles) for (const hw of HEADWEAR) for (const h of HAIRS) {
  const c = M.roleCast(r), id = `${r.id}--${hw}--${h}`;
  delete c.eyewear; delete c.facialhair;
  c.id = `layering-${id}`; c.headwear = { part: hw }; c.hair = { part: h, slots: { color: HAIR_COLOUR } };
  fs.writeFileSync(path.join(CHAR, `${OUTD}/casts/${id}.json`), JSON.stringify(c, null, 1) + '\n');
  fs.writeFileSync(path.join(CHAR, `${OUTD}/shots/${id}.json`), JSON.stringify({ ...base, cast: `${OUTD}/casts/${id}.json` }, null, 1) + '\n');
  combos.push({ id, role: r.id, hw, h });
}

// ---- page-side measure: two key frames (flat colours, no light, no shadow), pixel classes, poke count ----
async function measure(page, hairHex) {
  return page.evaluate(async hairHex => {
    const hc = window.CHAR.rig.J.headCenter, hu = hc.children.find(c => c.children[0]?.children?.[0]?.isGroup), egg = hu.children[0].children[0];
    const isHair = o => { let hit = false; o.traverse(m => { if (m.material?.color && m.material.color.getHexString() === hairHex) hit = true; }); return hit; };
    const hair = egg.children.filter(isHair), rest = egg.children.filter(o => !hair.includes(o));
    let basic = null; egg.traverse(m => { if (!basic && m.material?.isMeshBasicMaterial) basic = m.material; });
    const key = hex => { const k = basic.clone(); k.color.setHex(hex); k.toneMapped = false; k.fog = false; k.transparent = false; k.map = null; k.side = 2; k.userData = {}; return k; };
    const swap = (objs, mat) => { const old = []; for (const o of objs) o.traverse(m => { if (m.isMesh) { old.push([m, m.material]); m.material = mat; } }); return () => { for (const [m, x] of old) m.material = x; }; };
    const canvas = document.querySelector('canvas');
    const grab = async () => { window.render(1); const url = canvas.toDataURL('image/png'); const bmp = await createImageBitmap(await (await fetch(url)).blob()); const oc = new OffscreenCanvas(bmp.width, bmp.height), cx = oc.getContext('2d'); cx.drawImage(bmp, 0, 0); return { d: cx.getImageData(0, 0, bmp.width, bmp.height).data, w: bmp.width, h: bmp.height, url }; };
    const A = await grab();
    let undo = swap(hair, key(0x00ff00)); const HK = await grab(); undo();
    for (const o of hair) o.visible = false; undo = swap(rest, key(0xff00ff)); const TK = await grab(); undo(); for (const o of hair) o.visible = true;
    // bare scalp: the head (skin and its outline, not the face decals) in cyan, hair and hat as they are
    const skin = []; egg.parent.children.forEach(o => { if (o !== egg) o.traverse(m => { if (m.isMesh && !m.material?.transparent) skin.push(m); }); });
    undo = swap(skin, key(0x00ffff)); const SK = await grab(); undo();
    const { w, h } = A, near = (X, i, r, g, b) => [0, 1, 2].every(c => ([r, g, b][c] ? X.d[i + c] > 170 : X.d[i + c] < 110));   // the key hue survives the post pass (AO, depth of field, grade) only roughly
    const hairPx = new Uint8Array(w * h), hat = new Uint8Array(w * h);
    for (let p = 0; p < w * h; p++) { hairPx[p] = near(HK, 4 * p, 0, 255, 0); hat[p] = near(TK, 4 * p, 255, 0, 255); }
    const core = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const p = y * w + x; core[p] = hat[p] && hat[p - 1] && hat[p + 1] && hat[p - w] && hat[p + w]; }
    const top = new Int32Array(w).fill(h);
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) if (hat[y * w + x]) { top[x] = y; break; }
    const crownTop = Math.min(...top);   // a column the hat does not reach counts hair above the hat's highest point only
    let poke = 0, scalp = 0, hairN = 0, hatN = 0, box = [w, h, 0, 0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = y * w + x; hairN += hairPx[p]; hatN += hat[p];
      if (near(SK, 4 * p, 0, 255, 255) && (core[p] || y < (top[x] < h ? top[x] : crownTop))) scalp++;
      if (hairPx[p] && (core[p] || y < (top[x] < h ? top[x] : crownTop))) { poke++; box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)]; } }
    return { poke, scalp, hairN, hatN, hairMeshes: hair.length, box: poke ? box : null, A: A.url, HK: HK.url, TK: TK.url };
  }, hairHex);
}

const res = { table: tableFile, views: VIEWS, rows: [] };
const save = () => fs.writeFileSync(OUTF, JSON.stringify(res, null, 1) + '\n');
const shotQ = (id, view) => `mode=sheet&view=${view}&shot=../${OUTD}/shots/${id}&at=1&layering=${encodeURIComponent(tableFile)}`;
const dir = path.relative(LIB, CHAR);
const t0 = Date.now();
const { browser, page } = await openDemo(dir, { w: 480, h: 854, q: shotQ(combos[0].id, VIEWS[0]) });
const shotDir = opt('--frames'); if (shotDir) fs.mkdirSync(shotDir, { recursive: true });
for (const [i, c] of combos.entries()) {
  for (const view of VIEWS) {
    if (i || view !== VIEWS[0]) { const u = new URL(page.url()); u.search = '?' + shotQ(c.id, view); await page.goto(u.href); await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 }); }
    const m = await measure(page, HAIR_HEX);
    if (shotDir) fs.writeFileSync(path.join(shotDir, `${c.id}--${view}.png`), Buffer.from(m.A.split(',')[1], 'base64'));
    if (shotDir && has('--keys')) for (const k of ['HK', 'TK']) fs.writeFileSync(path.join(shotDir, `${c.id}--${view}--${k}.png`), Buffer.from(m[k].split(',')[1], 'base64'));
    delete m.A; delete m.HK; delete m.TK;
    res.rows.push({ ...c, view, open: OPEN.has(c.hw), ...m });
  }
  if (i % 10 === 9 || i === combos.length - 1) { save(); console.error(`  ${i + 1}/${combos.length} combos, ${((Date.now() - t0) / 1000).toFixed(0)} s`); }
}
await browser.close(); closeServer(); save();

// ---- report ----
const checked = res.rows.filter(r => !r.open), bad = checked.filter(r => r.poke > 0), noHair = res.rows.filter(r => r.hairMeshes === 0);
const byHw = {}; for (const r of bad) (byHw[r.hw] ||= []).push(r);
for (const [hw, rs] of Object.entries(byHw)) console.log(`  ${hw}: ${rs.length} renders poke, worst ${Math.max(...rs.map(r => r.poke))} px (${rs.sort((a, b) => b.poke - a.poke)[0].id} ${rs[0].view})`);
if (noHair.length) console.log(`  ${noHair.length} renders found no hair mesh (hair colour not matched)`);
const total = checked.reduce((s, r) => s + r.poke, 0), bald = checked.filter(r => r.scalp > 0), openBald = res.rows.filter(r => r.open && r.scalp > 0), scalpPx = bald.reduce((s, r) => s + r.scalp, 0);
const byBald = {}; for (const r of bald) (byBald[r.hw] ||= []).push(r);
for (const [hw, rs] of Object.entries(byBald)) console.log(`  ${hw}: ${rs.length} renders show bare scalp, worst ${Math.max(...rs.map(r => r.scalp))} px (${rs.sort((a, b) => b.scalp - a.scalp)[0].id} ${rs[0].view})`);
if (openBald.length) console.log(`  open headwear (not pressed, so no hair was taken): ${openBald.length} renders show the hair's own bare scalp, ${openBald.reduce((s, r) => s + r.scalp, 0)} px (${[...new Set(openBald.map(r => r.hw + ' x ' + r.h))].join(', ')})`);
const scalpOk = MUTANT || line(!bald.length, `G9 bare scalp (head skin inside the hat's footprint or above its top edge, where the hat presses the hair: ${checked.length} renders): ${bald.length} renders, ${scalpPx} px (bar 0)`);
const ok = MUTANT
  ? line(bad.length > 0, `G9 mutant (hat-over-hair rule removed from the layering table): ${bad.length}/${checked.length} renders poke, ${total} px: ${bad.length ? 'caught' : 'NOT caught'}`)
  : line(!bad.length && !noHair.length, `G9 hat x hair: ${roles.length} roles x ${HEADWEAR.length} headwear x ${HAIRS.length} hair x ${VIEWS.length} views = ${res.rows.length} renders at 480x854, ${checked.length} checked (${res.rows.length - checked.length} on open headwear ${[...OPEN].join(', ') || 'none'}): ${bad.length} poke, ${total} px (bar 0)`);
if (MUTANT) fs.rmSync(path.join(CHAR, tableFile), { force: true });
process.exit((MUTANT ? ok : ok && maskOk && scalpOk) ? 0 : 1);
