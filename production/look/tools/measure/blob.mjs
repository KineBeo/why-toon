#!/usr/bin/env node
// G162: contact shadow blobs (scope shot:S1). Every contact:* id of the ID pass (each foot) must show pixels in every frame where it exists, and its opacity must lie in n1 to n2.
// Opacity = 1 - (mean luma of the blob) / (mean luma of a 10 px ring around it, other contact ids and characters excluded). Per id the median over frames is gated.
import { measureBegin, pn, loadFrames, loadPasses, idMask, count, lumaStats, dilate, median, f2, shotOf, verdict, fail, sizeCheck } from './_img.mjs';

const RING_PX = 10;
const b = measureBegin('blob.mjs', ['G162'], 'scope shot:S1.');
const shot = shotOf(b.val, b.gate), lo = pn(b, 'look.s08.k09_contact_shadow.n1'), hi = pn(b, 'look.s08.k09_contact_shadow.n2'), fails = [];
const per = new Map();
for (const f of loadFrames(b, shot)) {
  const ps = loadPasses(b, shot, f);
  const all = idMask(ps, (e) => e.class === 'contact' || String(e.id).startsWith('contact:')), chr = idMask(ps, (e) => e.class === 'character');
  sizeCheck(b, f.img, all, 'contact mask');
  for (const e of ps.ids.filter((x) => x.class === 'contact' || String(x.id).startsWith('contact:'))) {
    const m = idMask(ps, (x) => x.id === e.id); if (!count(m)) continue;
    const dil = dilate(m, f.img.w, f.img.h, RING_PX), ring = new Uint8Array(m.length);
    for (let i = 0; i < m.length; i++) ring[i] = dil[i] && !all[i] && !chr[i] ? 1 : 0;
    if (!count(ring)) continue;
    const op = 1 - lumaStats(f.img, m).mean / lumaStats(f.img, ring).mean;
    (per.get(e.id) ?? per.set(e.id, []).get(e.id)).push(op);
  }
}
if (!per.size) fail(b.gate, `${shot} has no contact:* blob pixel in any frame`);
for (const [id, v] of per) { const m = median(v); if (m < lo || m > hi) fails.push(`${shot} ${id} blob opacity ${f2(m)} outside ${lo} to ${hi} (look.s08.k09_contact_shadow.n1 n2)`); }
verdict(b, fails, `${shot} ${per.size} contact blobs with opacity inside ${lo} to ${hi}`);
