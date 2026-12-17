#!/usr/bin/env node
// Contact blobs that float (17/12, S1 f240 "ghost layer"): a character's contact shadow must lie on the ground under its feet.
//   node contact-float.mjs <mask.png> [<mask.png> ...]   (the ID pass of look-render; <frame>.ids.json and <frame>.depth.png sit beside it)
// Character contacts = contact ids with no owner in the legend (a car blob contact:<key> is owned by the id that ends in <key> and is skipped).
// FAIL BBOX:  a character-contact pixel above the lowest BBOX_FOOT (12 %) of the mask bbox of its nearest character (screen, then depth; see components()).
// FAIL DEPTH: a character-contact pixel nearer to the camera than the set surface at that pixel by more than DEPTH_TOL_M (5 cm). The blob hides the set there,
//   so the set depth is read on the same row from the nearest set pixel left and right (a level ground has one view depth per row) and the nearer one is kept.
//   Metres need the depth range of the pass (ids.json depth.near/far, written by mask-pass since 17/12); without it the depth check is n/a.
// Exit 0 PASS, 1 FAIL.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { decodePng } from './_img.mjs';

export const BBOX_FOOT = 0.12, DEPTH_TOL_M = 0.05, ROW_REACH = 40, MIN_CHAR_PX = 20;

const keyOf = (id) => String(id).slice(String(id).indexOf(':') + 1);
// which legend ids are character contacts, characters, and set (everything else with an id, except sky)
export function classify(ids) {
  const contact = ids.filter((e) => e.class === 'contact' || String(e.id).startsWith('contact:'));
  const owned = (k) => ids.some((e) => !contact.includes(e) && (String(e.id).endsWith('-' + k) || (String(e.id).endsWith(':' + k) && !String(e.id).startsWith('contact:'))));
  const charContact = new Set(contact.filter((e) => !owned(keyOf(e.id))).map((e) => e.index));
  const anyContact = new Set(contact.map((e) => e.index));
  const chr = new Set(ids.filter((e) => e.class === 'character' || e.class === 'face').map((e) => e.index));
  const sky = new Set(ids.filter((e) => e.class === 'sky').map((e) => e.index));
  return { charContact, anyContact, chr, sky, skipped: contact.length - charContact.size };
}

// 8-connected components of a 0/1 mask: [{ n, x0, y0, x1, y1, d }]; with a depth pass two neighbours join only when their view depths differ by under DEPTH_JOIN_M,
// so a worker standing behind another is its own character (one merged bbox would put the back worker's feet halfway up the front one)
export const DEPTH_JOIN_M = 0.25, PICK_SLACK_PX = 10;
function components(m, w, h, minArea, dist = null) {
  const lab = new Int32Array(w * h).fill(-1), out = [], st = [];
  for (let s = 0; s < w * h; s++) {
    if (!m[s] || lab[s] >= 0) continue;
    const c = { n: 0, x0: w, y0: h, x1: -1, y1: -1, d: 0 }; lab[s] = out.length; st.push(s);
    while (st.length) {
      const i = st.pop(), x = i % w, y = (i - x) / w; c.n++; if (dist) c.d += dist[i];
      if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = Y * w + X; if (m[j] && lab[j] < 0 && (!dist || Math.abs(dist[j] - dist[i]) < DEPTH_JOIN_M)) { lab[j] = out.length; st.push(j); }
      }
    }
    if (dist) c.d /= c.n; out.push(c);
  }
  return out.filter((c) => c.n >= minArea);
}
const boxDist = (b, x, y) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1));

// idx: Int32Array id index per pixel; dist: Float32Array view distance in metres per pixel (or null); ids: legend with .index
export function contactFloat({ w, h, idx, dist, ids, debug = false }) {
  const k = classify(ids), cm = new Uint8Array(w * h), chm = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) { if (k.charContact.has(idx[i])) cm[i] = 1; if (k.chr.has(idx[i])) chm[i] = 1; }
  const chars = components(chm, w, h, MIN_CHAR_PX, dist);
  const failMap = debug ? new Uint8Array(w * h) : null; let contactPx = 0, bboxFail = 0, depthFail = 0, depthChecked = 0, worstAbove = 0, worstNear = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!cm[i]) continue; contactPx++;
    // its character: the nearest bbox on screen; among bboxes within PICK_SLACK_PX of that, the one nearest in depth
    let bd = Infinity; for (const c of chars) bd = Math.min(bd, boxDist(c, x, y));
    let best = null, bz = Infinity; for (const c of chars) { if (boxDist(c, x, y) > bd + PICK_SLACK_PX) continue; const z = dist ? Math.abs(c.d - dist[i]) : boxDist(c, x, y); if (z < bz) { bz = z; best = c; } }
    if (best) {
      const footTop = best.y1 - BBOX_FOOT * (best.y1 - best.y0 + 1);
      if (y < footTop) { bboxFail++; if (failMap) failMap[i] = 1; worstAbove = Math.max(worstAbove, (best.y1 - y) / (best.y1 - best.y0 + 1)); }
    }
    if (dist) {
      const setAt = (j) => idx[j] !== 0 && !k.anyContact.has(idx[j]) && !k.chr.has(idx[j]) && !k.sky.has(idx[j]);
      let ref = Infinity;
      for (const dir of [-1, 1]) for (let s = 1; s <= ROW_REACH; s++) { const X = x + dir * s; if (X < 0 || X >= w) break; const j = y * w + X; if (setAt(j)) { ref = Math.min(ref, dist[j]); break; } }
      if (Number.isFinite(ref)) { depthChecked++; const near = ref - dist[i]; if (near > DEPTH_TOL_M) { depthFail++; worstNear = Math.max(worstNear, near); } }
    }
  }
  return { contactPx, characters: chars.length, skippedContacts: k.skipped, bboxFail, worstAboveFrac: worstAbove, depthChecked: dist ? depthChecked : null, depthFail: dist ? depthFail : null, worstNearM: dist ? worstNear : null, ...(debug ? { chars, failMap } : {}) };
}

// depth pass: R high byte, G low byte of t over [near, far] (mask-pass.mjs depthMat)
export function depthMetres(png, near, far) {
  const n = png.w * png.h, d = new Float32Array(n);
  for (let i = 0; i < n; i++) d[i] = near + ((png.data[i * 4] + png.data[i * 4 + 1] / 255) / 255) * (far - near);
  return d;
}

export function measureFile(maskPng) {
  const base = maskPng.replace(/\.png$/, ''), png = decodePng(maskPng, 'contact-float'), j = JSON.parse(fs.readFileSync(base + '.ids.json', 'utf8'));
  const ids = j.ids.map((e) => ({ ...e, index: (e.rgb[0] << 16) | (e.rgb[1] << 8) | e.rgb[2] }));
  const idx = new Int32Array(png.w * png.h); for (let i = 0; i < idx.length; i++) idx[i] = (png.data[i * 4] << 16) | (png.data[i * 4 + 1] << 8) | png.data[i * 4 + 2];
  const rng = j.depth && Number.isFinite(j.depth.near) && Number.isFinite(j.depth.far) ? j.depth : null;
  const dist = rng && fs.existsSync(base + '.depth.png') ? depthMetres(decodePng(base + '.depth.png', 'contact-float'), rng.near, rng.far) : null;
  return contactFloat({ w: png.w, h: png.h, idx, dist, ids });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const files = process.argv.slice(2);
  if (!files.length) { console.error('usage: node contact-float.mjs <mask.png> [...]'); process.exit(2); }
  let bad = 0;
  for (const f of files) {
    const r = measureFile(f), name = path.basename(path.dirname(f)) + '/' + path.basename(f, '.png');
    const fails = [r.bboxFail ? `${r.bboxFail} px above the lowest ${BBOX_FOOT * 100}% of the character bbox (worst at ${(r.worstAboveFrac * 100).toFixed(0)}% of its height)` : '',
      r.depthFail ? `${r.depthFail} px nearer than the set by > ${DEPTH_TOL_M * 100} cm (worst ${(r.worstNearM * 100).toFixed(0)} cm)` : ''].filter(Boolean);
    const depthTxt = r.depthChecked === null ? 'depth n/a (no depth range in ids.json)' : `depth checked ${r.depthChecked} px`;
    console.log(`${fails.length ? 'FAIL' : 'PASS'} contact-float ${name}: ${r.contactPx} character-contact px, ${r.characters} character parts, ${r.skippedContacts} vehicle contacts skipped, ${depthTxt}${fails.length ? '; ' + fails.join('; ') : ''}`);
    if (fails.length) bad++;
  }
  process.exit(bad ? 1 : 0);
}
