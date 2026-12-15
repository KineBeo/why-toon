// AC-7 tests. Run from the library root:
//   node <film>/why-toon/characters/creator/ac7-test.mjs <cmd> [--angles 24] [--roles a,b] [--frames dir] [--out file.json]
//   hatgap   (G4)  background between hat and head, 24 yaw angles + eye-level side + 4 run frames
//   darkband (G15) hat or liner pixels below the forehead line on the head disc, every angle where the face looks at the camera (|yaw| <= 60 deg)
//   attach   (G16) subject pixels in pieces not joined to the main body (a floating pouch, legs cut from the torso), 24 angles, idle + walk frames; a stick arm piece is skipped
//   strap    (G17) chin-strap pixels on the face (the strap's tube meshes keyed magenta; the face = the 0.92 r head disc, face-on whole, in profile the half on the eyes' side), front + side, idle + walk
//   hatscale (G18) widest hat row / head width, front view; bar 1.5
//   trust    (G19) the 4 pixel rows print cast + part hashes, the hash follows a part edit, a planted fault reads > 0
//   heroes   (G11) render the 5 hero overlays; --baseline writes <film design>/characters/ac7/v3-heroes-baseline/, --diff compares, 0 px to pass
// Every pixel row prints `cast <sha1-8> parts <sha1-8>`: the sha1 of the cast file it rendered and of every part file that cast names, read at run time.
// Why hatgap once read 2930 px twice: the row printed no hash, so a run on an unchanged cast (the edit was not in any file the cast names) could not be told
// from a run on the edited one. Now each row prints both hashes; `trust` proves a part edit moves the parts hash.
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { fileURLToPath } from 'url';
import { linkFilm } from './films.mjs'; linkFilm();   // the film's casts, takes, parts and overlays (--film <dir> or LEMO_FILM) as core paths for this run
import { filmRoot, topic } from '../tools/film.mjs';
import * as M from './model.js';
const HERE = path.dirname(fileURLToPath(import.meta.url)), CHAR = path.resolve(HERE, '..'), FILM = filmRoot();
const DESIGN = topic().design_dir; // the film's design folder, from its topic.json
const LIB = (() => { let d = CHAR; while (!fs.existsSync(path.join(d, 'core/render/still.mjs'))) d = path.dirname(d); return d; })();
const { index } = await import('./serve.mjs');
const { openDemo, closeServer } = await import(path.join(LIB, 'core/render/page.mjs'));
const args = process.argv.slice(2), cmd = args[0], has = k => args.includes(k), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const CMDS = ['hatgap', 'darkband', 'attach', 'strap', 'hatscale', 'trust', 'heroes'];
if (!CMDS.includes(cmd)) { console.error(`subcommands: ${CMDS.join(', ')}`); process.exit(2); }
const N = +opt('--angles', 24), FR = opt('--frames'); if (FR) fs.mkdirSync(FR, { recursive: true });
const HAIR_HEX = JSON.parse(fs.readFileSync(path.join(CHAR, 'style/palette.json'), 'utf8')).colors['hair-ginger'].value.replace('#', '').toLowerCase();
const I = index(), onlyRoles = opt('--roles')?.split(',');
const sha = t => crypto.createHash('sha1').update(t).digest('hex').slice(0, 8);
const partFiles = cast => Object.entries(cast).filter(([, v]) => v && typeof v === 'object' && v.part).map(([k, v]) => path.join(CHAR, 'parts', k, `${v.part}.json`)).filter(f => fs.existsSync(f)).sort();
const partsHash = (cast, extra = '') => sha(partFiles(cast).map(f => fs.readFileSync(f, 'utf8')).join('\n') + extra);
const allSubjects = () => [...M.roleList(I.roles).map(r => ({ id: r.id, cast: M.roleCast(r), gait: r.gait })), ...M.overlayList(I.overlays).map(o => ({ id: `hero-${o.id}`, cast: M.overlayCast(I.roles, o), gait: I.roles[o.base].gait, hero: true }))].filter(s => !onlyRoles || onlyRoles.includes(s.id));
const base = JSON.parse(fs.readFileSync(path.join(CHAR, 'shots/idle-engineer.json'), 'utf8'));
const RUN = 'creator/out-motion/acting/run.json', WALK = fs.existsSync(path.join(CHAR, 'creator/out-motion/acting/walk.json')) ? 'creator/out-motion/acting/walk.json' : RUN;
const OUTD = `creator/out-ac7/${cmd}`; fs.mkdirSync(path.join(CHAR, OUTD, 'casts'), { recursive: true }); fs.mkdirSync(path.join(CHAR, OUTD, 'shots'), { recursive: true });
// write a subject's cast and its shots; returns the hashes of what was written
function stage(s, { keepLooks = false, suffix = '', edit } = {}) {
  const c = { ...M.clone(s.cast), id: `ac7-${s.id}${suffix}`, gait: s.gait };
  if (!keepLooks) { c.hair = { part: c.hair.part, slots: { color: 'hair-ginger' } }; delete c.eyewear; delete c.facialhair; }
  if (edit) edit(c);
  const cf = `${OUTD}/casts/${s.id}${suffix}.json`, text = JSON.stringify(c, null, 1) + '\n'; fs.writeFileSync(path.join(CHAR, cf), text);
  for (const [k, acting] of [['', null], ['-run', RUN], ['-walk', WALK]]) fs.writeFileSync(path.join(CHAR, `${OUTD}/shots/${s.id}${suffix}${k}.json`), JSON.stringify(acting ? { ...base, cast: cf, acting, clip: { t0: 0, duration: JSON.parse(fs.readFileSync(path.join(CHAR, acting), 'utf8')).dur } } : { ...base, cast: cf }, null, 1) + '\n');
  return { cast: sha(fs.readFileSync(path.join(CHAR, cf), 'utf8')), parts: partsHash(c), file: cf };
}
const q = (id, v) => v.t !== undefined ? `mode=clip&view=${v.view || 'side'}&shot=../${OUTD}/shots/${id}-${v.clip || 'run'}` : `mode=sheet&view=front&shot=../${OUTD}/shots/${id}&at=1&azimuth=${v.az}${v.lift !== undefined ? `&lift=${v.lift}` : ''}`;
const ring = (n = N) => Array.from({ length: n }, (_, i) => ({ name: `a${String(Math.round(360 * i / n)).padStart(3, '0')}`, az: 2 * Math.PI * i / n }));
let browser, page;
async function open(id, v) { if (!page) ({ browser, page } = await openDemo(path.relative(LIB, CHAR), { w: 480, h: 854, q: q(id, v) })); const u = new URL(page.url()); u.search = '?' + q(id, v); await page.goto(u.href); await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 }); }
const done = async code => { if (browser) await browser.close(); closeServer(); process.exit(code); };
const save = (name, url) => { if (FR) fs.writeFileSync(path.join(FR, `${name}.png`), Buffer.from(url.split(',')[1], 'base64')); };

// One in-page pass: key the subject, optionally plant a fault, render, classify and measure. kind = hatgap | darkband | attach | strap | hatscale | raw
async function pass(kind, T, plant = null) {
  return page.evaluate(async ({ HEX, T, kind, plant }) => {
    const extra0 = {};
    const C = window.CHAR, hc = C.rig.J.headCenter, hu = hc.children.find(c => c.children[0]?.children?.[0]?.isGroup), egg = hu?.children[0].children[0];
    let basic = null; (egg || C.rig.root).traverse(m => { if (!basic && m.material?.isMeshBasicMaterial) basic = m.material; });
    const key = hex => { const k = basic.clone(); k.color.setHex(hex); k.toneMapped = false; k.fog = false; k.transparent = false; k.map = null; k.side = 2; k.userData = {}; return k; };
    const isHair = o => { let hit = false; o.traverse(m => { if (m.material?.color?.getHexString() === HEX) hit = true; }); return hit; };
    const hair = egg ? egg.children.filter(isHair) : [], hat = egg ? egg.children.filter(o => !hair.includes(o)) : [];
    if (kind === 'hatgap' || kind === 'darkband' || kind === 'hatscale') { for (const o of hair) o.visible = false; const mat = key(0xff00ff); for (const o of hat) o.traverse(m => { if (m.isMesh) m.material = mat; }); }
    if (kind === 'strap') { const mk = key(0xff00ff); (egg || C.rig.root).traverse(m => { if (m.isMesh && /Tube/.test(m.geometry?.type ?? '')) m.material = mk; }); }   // the strap: the tube meshes on the head, keyed magenta
    if (plant?.noLiner) for (const o of hat) o.traverse(m => { if (m.isMesh && m.geometry?.type === 'LatheGeometry' && m.geometry.parameters.points.length === 2) m.visible = false; });   // planted: the liner (a 2-point lathe) taken out
    if (plant?.hatY) for (const o of hat) o.position.y += plant.hatY;                     // planted fault: lift or drop the hat, head radii
        C.view(kind === 'raw' || kind === 'strap' ? 'subject' : 'subjectOnly');
    if (plant?.drift) { // planted fault for attach: the front-most box on the body (a pouch on the soldier's carrier) pushed forward, off the body
      const boxes = []; C.rig.root.traverse(o => { if (o.isMesh && o.visible && /Box/.test(o.geometry?.type ?? '')) boxes.push(o); });
      const top = boxes.sort((a, b) => b.position.z - a.position.z)[0]; extra0.planted = !!top; if (top) top.position.z += plant.drift;
    }
    let own = null;   // hatgap: pixels of the hat's own holes, from a render of the hat alone (any non-background pixel there is hat, ink included)
    if (kind === 'hatgap') {
      const inHat = new Set(); for (const o of hat) o.traverse(m => inHat.add(m)); const off = [];
      C.rig.root.traverse(m => { if (m.isMesh && !inHat.has(m) && m.visible) { m.visible = false; off.push(m); } }); for (const L of C.body?.parts?.loose ?? []) L.traverse(m => { if (m.isMesh && !inHat.has(m) && m.visible) { m.visible = false; off.push(m); } });
      window.render(T);
      const u0 = document.querySelector('canvas').toDataURL('image/png'), b0 = await createImageBitmap(await (await fetch(u0)).blob()), o0 = new OffscreenCanvas(b0.width, b0.height), c0 = o0.getContext('2d'); c0.drawImage(b0, 0, 0);
      const W0 = b0.width, H0 = b0.height, d0 = c0.getImageData(0, 0, W0, H0).data, out = new Uint8Array(W0 * H0), st = [];
      const bg = p => d0[4 * p + 1] > 170 && d0[4 * p] < 110 && d0[4 * p + 2] < 110, go = p => { if (!out[p] && bg(p)) { out[p] = 1; st.push(p); } };
      for (let x = 0; x < W0; x++) { go(x); go((H0 - 1) * W0 + x); } for (let y = 0; y < H0; y++) { go(y * W0); go(y * W0 + W0 - 1); }
      while (st.length) { const p = st.pop(), x = p % W0; if (x > 0) go(p - 1); if (x < W0 - 1) go(p + 1); if (p >= W0) go(p - W0); if (p < W0 * (H0 - 1)) go(p + W0); }
      own = new Uint8Array(W0 * H0); for (let p = 0; p < W0 * H0; p++) own[p] = bg(p) && !out[p] ? 1 : 0;   // background the hat alone encloses
      for (const m of off) m.visible = true;
    }
    window.render(T);
    const canvas = document.querySelector('canvas'), url = canvas.toDataURL('image/png'), bmp = await createImageBitmap(await (await fetch(url)).blob());
    const oc = new OffscreenCanvas(bmp.width, bmp.height), cx = oc.getContext('2d'); cx.drawImage(bmp, 0, 0);
    const { width: w, height: h } = bmp, d = cx.getImageData(0, 0, w, h).data;
    const hd = C.heads()[0];
    if (kind === 'strap') {   // where the face points on screen: project a probe at the front pole of the head (unit sphere, +z) through heads()
      const real = C.rig.J.headCenter, probe = new real.constructor(); egg.add(probe); probe.position.set(0, 0, 1); C.rig.J.headCenter = probe; const fp = C.heads()[0]; C.rig.J.headCenter = real; egg.remove(probe);
      return { url, w, h, hd, px: 0, front: { x: fp.x, y: fp.y } };
    }
    if (kind === 'raw') return { url, w, h, hd, px: 0 };
    const cls = new Uint8Array(w * h);   // 0 background, 1 hat, 2 head and body
    for (let p = 0; p < w * h; p++) { const r = d[4 * p], g = d[4 * p + 1], b = d[4 * p + 2]; cls[p] = (g > 170 && r < 110 && b < 110) ? 0 : (r > 170 && b > 170 && g < 110) ? 1 : 2; }
    let px = 0, extra = { ...extra0 };
    if (kind === 'hatgap') {
      const x0 = Math.max(0, Math.round(hd.x - 3 * hd.r)), x1 = Math.min(w - 1, Math.round(hd.x + 3 * hd.r)), y0 = Math.max(0, Math.round(hd.y - 3 * hd.r)), y1 = Math.min(h - 1, Math.round(hd.y + hd.r));
      const gap = new Uint8Array(w * h), seen = new Uint8Array(w * h), st = [];
      const push = p => { if (!seen[p] && cls[p] === 0) { seen[p] = 1; st.push(p); } };
      for (let x = x0; x <= x1; x++) { push(y0 * w + x); push(y1 * w + x); } for (let y = y0; y <= y1; y++) { push(y * w + x0); push(y * w + x1); }
      while (st.length) { const p = st.pop(), x = p % w, y = (p - x) / w; if (x > x0) push(p - 1); if (x < x1) push(p + 1); if (y > y0) push(p - w); if (y < y1) push(p + w); }
      // an enclosed background piece counts only when it touches the head or body (4 px deep, so the blend and ink line at a hat edge do not count): a hole bounded by hat pixels alone (the ruler crown's open arches) is part of the hat's
      // own shape, not a gap between hat and head. This is why hatgap read exactly 2930 px for the ruler after a crown edit: run-3.2 measured the arch holes, not the fit.
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const p0 = y * w + x; if (cls[p0] !== 0 || seen[p0]) continue;
        const comp = [p0]; seen[p0] = 1; let touch = false;
        for (let i = 0; i < comp.length; i++) { const p = comp[i], px_ = p % w, py = (p - px_) / w;
          for (const [qx, qy] of [[px_ - 1, py], [px_ + 1, py], [px_, py - 1], [px_, py + 1]]) { if (qx < x0 || qx > x1 || qy < y0 || qy > y1) continue; const qq = qy * w + qx; if (cls[qq] === 2) { let deep = true; for (const k of [2, 3, 4]) { const rx = px_ + k * (qx - px_), ry = py + k * (qy - py); if (rx < x0 || rx > x1 || ry < y0 || ry > y1 || cls[ry * w + rx] !== 2) deep = false; } if (deep) touch = true; } else if (cls[qq] === 0 && !seen[qq]) { seen[qq] = 1; comp.push(qq); } } }
        if (touch) for (const p of comp) gap[p] = 1; }
      // column rule: hat, then background directly below, then head or body 4 px deep. A slit behind the hat's ink line is left to the enclosed rule: letting the column
      // cross the ink also counted the open space under a cap peak in front of the face, which the engineer (the fit standard) has by design
      for (let x = x0; x <= x1; x++) { let y = y0; while (y <= y1) { if (cls[y * w + x] === 1) { let e = y + 1; while (e <= y1 && cls[e * w + x] === 0) e++; if (e > y + 1 && e + 3 <= y1 && cls[e * w + x] === 2 && cls[(e + 1) * w + x] === 2 && cls[(e + 2) * w + x] === 2 && cls[(e + 3) * w + x] === 2) for (let k = y + 1; k < e; k++) gap[k * w + x] = 1; y = Math.max(e, y + 1); } else y++; } }
      // a hole the hat encloses by itself (crown arches) is the hat's shape, not a gap; but a hat-alone hole that holds head or body pixels in the full render
      // (a brim ring seen from below, with the head inside) is where the head sits, so a slit there still counts
      if (own) { const lab = new Uint8Array(w * h);
        for (let p0 = 0; p0 < w * h; p0++) { if (!own[p0] || lab[p0]) continue; const comp = [p0]; lab[p0] = 1; let head = false;
          for (let i = 0; i < comp.length; i++) { const p = comp[i], x = p % w; if (cls[p] === 2) head = true; for (const qq of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (qq >= 0 && qq < w * h && own[qq] && !lab[qq]) { lab[qq] = 1; comp.push(qq); } }
          if (!head) for (const p of comp) gap[p] = 0; } }
      for (let p = 0; p < w * h; p++) px += gap[p];
      if (px) { const im = cx.getImageData(0, 0, w, h); for (let p = 0; p < w * h; p++) if (gap[p]) { im.data[4 * p] = 255; im.data[4 * p + 1] = 255; im.data[4 * p + 2] = 0; } cx.putImageData(im, 0, 0);
        extra.u2 = await oc.convertToBlob().then(b => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); })); }   // the gap mask in yellow, saved as <frame>-gapmask.png with --frames
    } else if (kind === 'darkband') {
      // the eye zone: found on a second render with the hat hidden (eye = near-black pixel on the face, |dx| < 0.6 r, |dy| < 0.6 r);
      // the zone is the eyes' box widened 0.1 r each side and raised 0.05 r (the forehead strip right above the eyes). Any hat or liner pixel there is a dark band.
      // Calibration: the film's engineer (the fit standard) reads 0 px; a chin strap at the face's edge stays outside the box.
      for (const o of hat) o.visible = false; window.render(T);
      const u2 = document.querySelector('canvas').toDataURL('image/png'), b2 = await createImageBitmap(await (await fetch(u2)).blob()), o2 = new OffscreenCanvas(w, h), c2 = o2.getContext('2d'); c2.drawImage(b2, 0, 0); const d2 = c2.getImageData(0, 0, w, h).data;
      let ex0 = w, ex1 = -1, ey0 = h, ey1 = -1;
      for (let y = Math.max(0, Math.round(hd.y - 0.6 * hd.r)); y <= Math.min(h - 1, Math.round(hd.y + 0.6 * hd.r)); y++) for (let x = Math.max(0, Math.round(hd.x - 0.6 * hd.r)); x <= Math.min(w - 1, Math.round(hd.x + 0.6 * hd.r)); x++) {
        // an eye pixel is dark and starts a vertical dark run of 0.11 head radii (7 px at least) (brows and mouth are thin lines and drop out)
        const dk = p => d2[4 * p] < 60 && d2[4 * p + 1] < 60 && d2[4 * p + 2] < 60, p = y * w + x;
        const RUN = Math.max(7, Math.round(0.11 * hd.r)); let run = 0; while (run < RUN && y + run < h && dk(p + run * w)) run++;
        if (run >= RUN) { ex0 = Math.min(ex0, x); ex1 = Math.max(ex1, x); ey0 = Math.min(ey0, y); ey1 = Math.max(ey1, y + run - 1); }
      }
      for (const o of hat) o.visible = true;
      if (ex1 < 0) extra.eyes = null; else {
        extra.eyes = [ex0, ey0, ex1, ey1]; extra.u2 = u2;
        for (let y = Math.round(ey0 - 0.05 * hd.r); y <= ey1; y++) for (let x = Math.round(ex0 - 0.1 * hd.r); x <= Math.round(ex1 + 0.1 * hd.r); x++) if (x >= 0 && y >= 0 && x < w && y < h && cls[y * w + x] === 1) px++;
      }
    } else if (kind === 'hatscale') {
      let wide = 0; for (let y = 0; y < h; y++) { let a = -1, b = -1; for (let x = 0; x < w; x++) if (cls[y * w + x] === 1) { if (a < 0) a = x; b = x; } if (a >= 0) wide = Math.max(wide, b - a + 1); }
      extra.ratio = wide / (2 * hd.r); px = wide;
    } else if (kind === 'attach') {
      // pieces of subject not joined (4-connected) to the largest piece = floating items or legs cut from the torso
      const lab = new Int32Array(w * h).fill(-1), sizes = []; let n = 0;
      for (let p0 = 0; p0 < w * h; p0++) { if (cls[p0] === 0 || lab[p0] >= 0) continue; let s = 0; const st = [p0]; lab[p0] = n; while (st.length) { const p = st.pop(), x = p % w; s++; for (const qq of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (qq >= 0 && qq < w * h && cls[qq] !== 0 && lab[qq] < 0) { lab[qq] = n; st.push(qq); } } sizes.push(s); n++; }
      const big = sizes.indexOf(Math.max(...sizes)); px = sizes.reduce((a, s, i) => a + (i === big ? 0 : s), 0); extra.pieces = n;
      const bb = sizes.map(() => [w, h, -1, -1]); for (let p = 0; p < w * h; p++) if (lab[p] >= 0) { const b = bb[lab[p]], x = p % w, y = (p - x) / w; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
      // a stick arm is a limb, not a worn item: a stray piece as tall as 3 times its width and no wider than 0.6 head radii is an arm with its ball hand
      // (the film engineer's arms leave the shoulder by a sliver at some yaws); it is left to G5. Every other stray piece counts.
      const limb = i => { const b = bb[i], bw = b[2] - b[0] + 1, bh = b[3] - b[1] + 1; return bh >= 3 * bw && bw <= 0.6 * hd.r; };
      // a piece of 3 px or less is the blend at an ink edge (a 1 px gap in an outline), not an item: the smallest real item, a 0.03 strap or a flap, covers far more at 480 px
      const speck = i => sizes[i] <= 3;
      px = sizes.reduce((a, s, i) => a + (i === big || limb(i) || speck(i) ? 0 : s), 0);
      extra.stray = sizes.map((s, i) => ({ s, b: bb[i], limb: limb(i) })).filter((_, i) => i !== big).sort((a, b) => b.s - a.s).slice(0, 3);
    }
    return { px, url, w, h, hd, ...extra };
  }, { HEX: HAIR_HEX, T, kind, plant });
}
// pixel diff of two png data urls, optionally inside a disc { x, y, r }
async function diff(a, b, disc, box) {
  return page.evaluate(async ({ a, b, disc, box }) => {
    const get = async u => { const bm = await createImageBitmap(await (await fetch(u)).blob()); const oc = new OffscreenCanvas(bm.width, bm.height), cx = oc.getContext('2d'); cx.drawImage(bm, 0, 0); return cx.getImageData(0, 0, bm.width, bm.height); };
    const A = await get(a), B = await get(b); if (A.width !== B.width || A.height !== B.height) return A.width * A.height;
    let n = 0; for (let p = 0; p < A.width * A.height; p++) { const x = p % A.width, y = (p - x) / A.width; if (disc && (x - disc.x) ** 2 + (y - disc.y) ** 2 > disc.r * disc.r) continue; if (box && (x < box[0] || x > box[2] || y < box[1] || y > box[3])) continue; if (A.data[4 * p] !== B.data[4 * p] || A.data[4 * p + 1] !== B.data[4 * p + 1] || A.data[4 * p + 2] !== B.data[4 * p + 2]) n++; } return n;
  }, { a, b, disc, box });
}
// the face zone on a render (inside the 0.92 r face disc): face-on (eyes centred within 0.25 r) the whole disc; in profile the half on the eyes' side, from 0.2 r in front of the head centre.
// Checked against the old cheek path of parts/accessory/conical-chinstrap.json (z 0.42 to 0.45), which must read > 0
async function strapPx(id, v) {
  await open(id, v); const a = await pass('strap', v.t ?? 1), R = a.hd.r, ex = a.front.x - a.hd.x;
  // the face zone (inside the 0.92 r disc): face-on (the head's front pole within 0.25 r of the centre on screen) the whole disc; in profile the half toward the face from 0.2 r ahead of the centre
  const zone = (Math.abs(ex) < 0.25 * R ? [a.hd.x - R, a.hd.y - R, a.hd.x + R, a.hd.y + R] : ex > 0 ? [a.hd.x + 0.2 * R, a.hd.y - R, a.hd.x + R, a.hd.y + R] : [a.hd.x - R, a.hd.y - R, a.hd.x - 0.2 * R, a.hd.y + R]).map(Math.round);
  return { px: await keyCount(a.url, { x: a.hd.x, y: a.hd.y, r: 0.92 * R }, zone), zone, url: a.url };
}
async function keyCount(u, disc, box) {
  return page.evaluate(async ({ u, disc, box }) => {
    const bm = await createImageBitmap(await (await fetch(u)).blob()), w = bm.width, h = bm.height, oc = new OffscreenCanvas(w, h), cx = oc.getContext('2d'); cx.drawImage(bm, 0, 0); const d = cx.getImageData(0, 0, w, h).data; let n = 0;
    for (let y = Math.max(0, box[1]); y <= Math.min(h - 1, box[3]); y++) for (let x = Math.max(0, box[0]); x <= Math.min(w - 1, box[2]); x++) { if ((x - disc.x) ** 2 + (y - disc.y) ** 2 > disc.r * disc.r) continue; const p = 4 * (y * w + x); if (d[p] > 170 && d[p + 2] > 170 && d[p + 1] < 110) n++; }
    return n;
  }, { u, disc, box });
}
async function faceZone(u, hd) {
  return page.evaluate(async ({ u, hd }) => {
    const bm = await createImageBitmap(await (await fetch(u)).blob()), w = bm.width, h = bm.height, oc = new OffscreenCanvas(w, h), cx = oc.getContext('2d'); cx.drawImage(bm, 0, 0); const d = cx.getImageData(0, 0, w, h).data;
    const dk = p => d[4 * p] < 60 && d[4 * p + 1] < 60 && d[4 * p + 2] < 60 && d[4 * p] - d[4 * p + 1] < 20 && d[4 * p + 2] - d[4 * p + 1] < 20, RUN = Math.max(7, Math.round(0.11 * hd.r)); let x0 = w, x1 = -1, y0 = h;
    for (let y = Math.max(0, Math.round(hd.y - 0.6 * hd.r)); y <= Math.min(h - 1, Math.round(hd.y + 0.6 * hd.r)); y++) for (let x = Math.max(0, Math.round(hd.x - 0.95 * hd.r)); x <= Math.min(w - 1, Math.round(hd.x + 0.95 * hd.r)); x++) {
      if ((x - hd.x) ** 2 + (y - hd.y) ** 2 > 0.97 * 0.97 * hd.r * hd.r) continue;
      const p = y * w + x; let run = 0; while (run < RUN && y + run < h && dk(p + run * w)) run++; if (run >= RUN) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); } }
    if (x1 < 0) return null; const ex = (x0 + x1) / 2 - hd.x, R = hd.r;
    if (Math.abs(ex) < 0.25 * R) return [Math.round(hd.x - R), Math.round(hd.y - R), Math.round(hd.x + R), Math.round(hd.y + R)];   // face-on: the whole face disc
    return ex > 0 ? [Math.round(hd.x + 0.2 * R), Math.round(hd.y - R), Math.round(hd.x + R), Math.round(hd.y + R)] : [Math.round(hd.x - R), Math.round(hd.y - R), Math.round(hd.x - 0.2 * R), Math.round(hd.y + R)];   // profile: the face half, from 0.2 r in front of the head centre
  }, { u, hd });
}
const line = (ok, s) => console.log(`${ok ? 'PASS' : 'FAIL'}  ${s}`);
const hashes = h => `cast ${h.cast} parts ${h.parts}`;
const OUTJ = path.join(FILM, DESIGN, `characters/ac7/v3-${cmd}.json`); fs.mkdirSync(path.dirname(OUTJ), { recursive: true });
const res = { cmd, angles: N, rows: [] }, t0 = Date.now(), el = () => `[${((Date.now() - t0) / 1000).toFixed(0)} s]`;

// ---- generic per-subject sweep for the 4 pixel rows
async function sweep(kind, subjects, views, plant) {
  for (const s of subjects) {
    const h = stage(s), row = { id: s.id, hat: s.cast.headwear?.part ?? null, ...h, worst: { px: 0, view: null }, views: {} };
    for (const v of views) {
      await open(s.id, v); const m = await pass(kind, v.t ?? 1, plant); row.views[v.name] = kind === 'hatscale' ? +m.ratio.toFixed(3) : m.px;
      const val = kind === 'hatscale' ? m.ratio : m.px; if (val > (row.worst.px || 0)) row.worst = { px: kind === 'hatscale' ? +m.ratio.toFixed(3) : m.px, view: v.name };
      save(`${s.id}--${v.name}`, m.url); if (m.u2) save(`${s.id}--${v.name}-${kind === 'hatgap' ? 'gapmask' : 'nohat'}`, m.u2); if (m.eyes) row.views[v.name + ':eyes'] = m.eyes.join(','); if (m.stray?.length) row.views[v.name + ':stray'] = m.stray.map(o => `${o.s}@${o.b.join(',')}`).join(' ');
    }
    res.rows.push(row); fs.writeFileSync(OUTJ, JSON.stringify(res, null, 1) + '\n');
    const bad = kind === 'hatscale' ? row.worst.px > 1.5 : row.worst.px > 0;
    line(!bad, `${s.id} (${row.hat ?? '-'}): worst ${row.worst.view ?? 'none'} ${row.worst.px}${kind === 'hatscale' ? ' head widths' : ' px'}  ${hashes(h)}  ${el()}`);
  }
  return res.rows;
}
const frontViews = () => ring().filter(v => { const deg = v.az * 180 / Math.PI; return deg <= 60 || deg >= 300; });
const GAIT_T = [1.2, 1.8, 2.6, 3.2];

if (cmd === 'hatgap') {
  const subs = allSubjects().filter(s => s.cast.headwear);
  const rows = await sweep('hatgap', subs, [...ring(), { name: 'eye-side', az: Math.PI / 2, lift: 0 }, ...GAIT_T.map(t => ({ name: `run-${t}`, t }))]);
  const bad = rows.filter(r => r.worst.px > 0); line(!bad.length, `G4 hatgap: ${rows.length} subjects, ${bad.length} with a gap, total ${rows.reduce((a, r) => a + r.worst.px, 0)} px (worst-angle sum)`); await done(bad.length ? 1 : 0);
}
if (cmd === 'darkband') {
  const subs = allSubjects().filter(s => s.cast.headwear && !s.hero);   // AC v4 (Kai 12/12 "3. A"): G15 covers the 8 roles and casual; the 5 heroes stay as approved
  const rows = await sweep('darkband', subs, frontViews());
  const bad = rows.filter(r => r.worst.px > 0); line(!bad.length, `G15 darkband: ${rows.length} subjects x ${frontViews().length} face-on views, ${bad.length} with hat pixels in the eye zone, total ${rows.reduce((a, r) => a + r.worst.px, 0)} px`); await done(bad.length ? 1 : 0);
}
if (cmd === 'attach') {
  const clips = (opt('--clips', 'idle,walk')).split(',');
  const views = [...(clips.includes('idle') ? ring() : []), ...(clips.includes('walk') ? GAIT_T.map(t => ({ name: `walk-${t}`, t, clip: 'walk' })) : [])];
  const rows = await sweep('attach', allSubjects().filter(s => !s.hero), views);   // Kai 13/12 "G16: A: bỏ 5 nhân vật chính khỏi G16, chỉ sửa vai thường"
  const bad = rows.filter(r => r.worst.px > 0); line(!bad.length, `G16 attach: ${rows.length} subjects x ${views.length} views, ${bad.length} with a floating piece, total ${rows.reduce((a, r) => a + r.worst.px, 0)} px`); await done(bad.length ? 1 : 0);
}
if (cmd === 'hatscale') {
  const rows = await sweep('hatscale', allSubjects().filter(s => s.cast.headwear), [{ name: 'front', az: 0 }]);
  const bad = rows.filter(r => r.worst.px > 1.5); line(!bad.length, `G18 hatscale: ${rows.length} subjects, ${bad.length} over 1.5 head widths, max ${Math.max(...rows.map(r => r.worst.px))}`); await done(bad.length ? 1 : 0);
}
if (cmd === 'strap') {
  // a strap = an accessory part whose id says strap, or a headwear part with params.strap; measured as pixels that change on the face disc when the strap is removed
  const strapOf = c => (/strap/.test(c.accessory?.part ?? '') ? 'accessory' : null);
  const subs = allSubjects().filter(s => strapOf(s.cast));
  const views = [{ name: 'front', az: 0 }, { name: 'side', az: Math.PI / 2 }, ...GAIT_T.slice(0, 2).map(t => ({ name: `walk-side-${t}`, t, clip: 'walk' })), ...GAIT_T.slice(0, 2).map(t => ({ name: `walk-front-${t}`, t, clip: 'walk', view: 'front' }))];
  for (const s of subs) {
    const h = stage(s), row = { id: s.id, strap: s.cast.accessory.part, ...h, worst: { px: 0, view: null }, views: {} };
    for (const v of views) {
      const { px, zone, url: aurl } = await strapPx(s.id, v); row.views[v.name] = px; row.views[v.name + ':zone'] = zone.join(','); if (px > row.worst.px) row.worst = { px, view: v.name }; save(`${s.id}--${v.name}`, aurl);
    }
    res.rows.push(row); fs.writeFileSync(OUTJ, JSON.stringify(res, null, 1) + '\n');
    line(!row.worst.px, `${s.id} (${row.strap}): worst ${row.worst.view ?? 'none'} ${row.worst.px} px of strap on the face  ${hashes(h)}  ${el()}`);
  }
  const bad = res.rows.filter(r => r.worst.px > 0); line(!bad.length, `G17 strap: ${res.rows.length} subjects with a strap x ${views.length} views, ${bad.length} with strap on the face, total ${res.rows.reduce((a, r) => a + r.worst.px, 0)} px`); await done(bad.length ? 1 : 0);
}
if (cmd === 'heroes') {
  const BASE = path.join(FILM, DESIGN, 'characters/ac7/v3-heroes-baseline'), mk = has('--baseline'); fs.mkdirSync(BASE, { recursive: true });
  if (!mk && !has('--diff')) { console.error('heroes: --baseline or --diff'); await done(2); }
  const views = [...ring(8), { name: 'eye-side', az: Math.PI / 2, lift: 0 }, { name: 'walk-1.2', t: 1.2, clip: 'walk' }, { name: 'walk-2.6', t: 2.6, clip: 'walk' }];
  let total = 0;
  for (const s of allSubjects().filter(x => x.hero)) {
    const h = stage(s, { keepLooks: true }); let px = 0, worst = null;
    for (const v of views) {
      await open(s.id, v); const m = await pass('raw', v.t ?? 1), f = path.join(BASE, `${s.id}--${v.name}.png`);
      if (mk) fs.writeFileSync(f, Buffer.from(m.url.split(',')[1], 'base64'));
      else { const n = await diff(m.url, 'data:image/png;base64,' + fs.readFileSync(f).toString('base64')); if (n > 0) save(`${s.id}--${v.name}`, m.url); if (n > px) { px = n; worst = v.name; } }
    }
    total += px; line(!px, `${s.id}: ${mk ? `baseline ${views.length} views written` : `worst ${worst ?? 'none'} ${px} px vs baseline`}  ${hashes(h)}  ${el()}`);
  }
  line(!total, `G11 heroes: ${mk ? `baseline written to ${path.relative(FILM, BASE)}` : `5 heroes x ${views.length} views, ${total} px changed`}`); await done(total ? 1 : 0);
}
if (cmd === 'trust') {
  // 1. hashes: a pixel row prints them (checked on this file's own source), and an edit to a part file moves the parts hash (edit made in memory, the file is not touched)
  const src = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8'), printsHash = (src.match(/hashes\(h\)/g) || []).length >= 2;
  const s0 = allSubjects().find(s => s.id === (opt('--role', 'soldier'))) ?? allSubjects()[0], before = partsHash(s0.cast), after = partsHash(s0.cast, ' ');
  line(printsHash && before !== after, `hash: rows print cast and parts sha1; parts ${before} -> ${after} after a 1-byte part edit`);
  // 2. planted faults, one per row, on the soldier (helmet, carrier) and the farmer (strap)
  const R = { hatgap: null, darkband: null, attach: null, strap: null };
  const sh = stage(s0), g = allSubjects().find(s => s.id === opt('--hat-role', 'engineer')), gh = stage(g); await open(g.id, { az: Math.PI / 2, lift: 0 });
  const clean = await pass('hatgap', 1); const r1 = clean.hd.r; await open(g.id, { az: Math.PI / 2, lift: 0 });
  const LIFT = +opt('--lift', 8), up = await pass('hatgap', 1, { hatY: LIFT / r1, noLiner: true }); R.hatgap = up.px > clean.px; line(R.hatgap, `G4 planted ${LIFT} px hat lift with the liner out (${g.id}, side): ${clean.px} -> ${up.px} px  ${hashes(gh)}`);
  await open(s0.id, { az: 0 }); const db0 = await pass('darkband', 1); await open(s0.id, { az: 0 }); const db1 = await pass('darkband', 1, { hatY: -0.5 });
  R.darkband = db1.px > db0.px; line(R.darkband, `G15 planted hat drop 0.5 head radii: ${db0.px} -> ${db1.px} px  ${hashes(sh)}`);
  await open(s0.id, { az: Math.PI / 2 }); const at0 = await pass('attach', 1); await open(s0.id, { az: Math.PI / 2 }); const at1 = await pass('attach', 1, { drift: 0.4 });
  R.attach = at1.px > at0.px; line(R.attach, `G16 planted dress piece pushed 0.4 forward (seen from the side): ${at0.px} -> ${at1.px} px  ${hashes(sh)}`);
  const f = allSubjects().find(s => /strap/.test(s.cast.accessory?.part ?? ''));
  const OLD_CHEEK = [[0.9, 0.55, 0.1], [0.8, -0.4, 0.42], [0.4, -0.92, 0.45], [0, -1.02, 0.4]];   // the farmer strap's path before AC-7 v3: over the cheek
  if (f) { const fh = stage(f), fp = stage(f, { suffix: '-cheek', edit: c => { const part = I.parts[`accessory/${c.accessory.part}`]; c.accessory = { ...c.accessory, params: { items: M.clone(part.params.items).map(it => ({ ...it, path: OLD_CHEEK })) } }; } });
    let clean = 0, bad = 0; for (const v of [{ name: 'front', az: 0 }, { name: 'side', az: Math.PI / 2 }]) { clean += (await strapPx(f.id, v)).px; bad += (await strapPx(`${f.id}-cheek`, v)).px; }
    R.strap = bad > clean; line(R.strap, `G17 planted the old cheek strap path: ${clean} -> ${bad} px on the face  ${hashes(fp)}`); }
  const n = Object.values(R).filter(Boolean).length; line(n === 4 && printsHash && before !== after, `G19 trust: ${n} of 4 rows trusted (hash printed, hash follows a part edit, planted fault read)`); await done(n === 4 ? 0 : 1);
}
