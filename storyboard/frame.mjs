// Frame clearance from the engine's own renders (board.mjs calls it once per panel, check.mjs reads the numbers from out/measured.json).
//  subject   = the people (the engine's subject layer, all actors).
//  visible   = inside the speaker's head disc, the pixels of the people mask (green-key render of them alone) that change when the people are hidden = still drawn in the normal still (a driver's body behind the door is not the subject: the head is).
//  occluders = pixels that change when the camera's near plane is pushed to 0.6 m in front of the subject (flat ground meshes (thin, or wide and low: a footpath slab, a road, the bank terrain, a hill) hidden first): everything above ground nearer than the subject.
//              The hero prop (the taxi, a held clipboard) is hidden in both, and for an insert the inserted object is taken out; the rest is cut into connected blobs: a blob is one object in front (merged scenery such as a row of trees is one blob; a person standing nearer than the subject is a blob too).
//  insertFill = pixels that change when the insert's object is hidden.
import { makeProjector } from './lib.mjs';
const THR = 40;   // sum of |dR|+|dG|+|dB| above which a pixel counts as changed
export async function measureFrame(page, p, W, H, subjectPoint, T, disc) {
  await page.evaluate(() => { window.__cap = window.__cap || (() => { let s = window.CHAR.rig.root; while (s.parent) s = s.parent; const c = {}; s.onBeforeRender = (r, sc, cam) => { c.r = r; c.cam = cam; }; return c; })(); });
  await page.evaluate(t => window.render(t), T);   // one draw so the camera is captured
  const info = await page.evaluate(async () => { const THREE = await import('three'); let s = window.CHAR.rig.root; while (s.parent) s = s.parent;
    const out = []; s.children.forEach((o, i) => { if (o.isLight || o.isCamera || !o.visible) return; const b = new THREE.Box3().setFromObject(o); if (b.isEmpty()) return; let people = false; o.traverse(x => { if (x.layers.isEnabled(1)) people = true; }); out.push({ i, name: o.name || o.type, min: b.min.toArray(), max: b.max.toArray(), people }); }); return out; });
  const P = makeProjector(p.cam, W, H), sp = P.project(subjectPoint), inside = (o, q, m = 0.3) => [0, 1, 2].every(k => q[k] >= o.min[k] - m && q[k] <= o.max[k] + m), vol = o => (o.max[0] - o.min[0]) * (o.max[1] - o.min[1]) * (o.max[2] - o.min[2]);
  const smallest = list => list.sort((a, b) => vol(a) - vol(b))[0] || null;
  const insertObj = p.insert?.is && p.insert.target !== 'ak' ? (p.insert.find ? info.find(o => o.name.includes(p.insert.find)) : smallest(info.filter(o => !o.people && vol(o) < 100 && inside(o, subjectPoint, 0.1)))) : null;
  const shot = async () => (await page.screenshot({ type: 'png' })).toString('base64');
  const draw = () => page.evaluate(t => window.render(t), T);
  const setVis = (idx, v) => page.evaluate(({ idx, v }) => { let s = window.CHAR.rig.root; while (s.parent) s = s.parent; for (const i of idx) s.children[i].visible = v; }, { idx, v });
  const N = await shot();
  const dbg = process.env.SBDEBUG && ((n, b64) => import('fs').then(fs => fs.writeFileSync(`/private/tmp/claude-501/s/891271509346/scratchpad/sb2/dbg-${p.id}-${n}.png`, Buffer.from(b64, 'base64'))));
  await page.evaluate(() => window.CHAR.view('subjectOnly')); await draw(); const B = await shot(); if (dbg) await dbg('B', B);
  await page.evaluate(() => { window.CHAR.view('noSubject'); window.CHAR.hide(['face', 'dress']); }); await draw(); const Ss = await shot(); if (dbg) await dbg('S', Ss); await page.evaluate(() => window.CHAR.view('all'));
  let O = null;
  if (p.insert?.is) { if (p.insert.target === 'ak') { await page.evaluate(() => { window.CHAR.ak.visible = false; }); await draw(); O = await shot(); await page.evaluate(() => { window.CHAR.ak.visible = true; }); } else if (insertObj) { await setVis([insertObj.i], false); await draw(); O = await shot(); await setVis([insertObj.i], true); } }
  // flat ground meshes (thin, or wide and low: a footpath slab, a road, the bank terrain, a hill) hidden, then near plane pushed in front of the subject
  const nearD = Math.max(0.05, sp.depth - 0.6);
  const flat = await page.evaluate(async () => { const THREE = await import('three'); const ak = window.CHAR.ak, hidden = []; if (ak) { ak.visible = false; hidden.push(ak.uuid); } let s = window.CHAR.rig.root; while (s.parent) s = s.parent;
    s.traverse(m => { if (!m.isMesh || !m.visible || m.layers.isEnabled(1)) return; for (let a = m.parent; a; a = a.parent) if (a === ak) return; const b = new THREE.Box3().setFromObject(m); const h = b.max.y - b.min.y, w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z); if (!b.isEmpty() && (h < 0.6 || (w > 10 && h < 0.25 * w))) { m.visible = false; hidden.push(m.uuid); } }); window.__flat = hidden; return hidden.length; });
  await draw(); const F0 = await shot();
  await page.evaluate(d => { window.__cap.near0 = window.__cap.cam.near; window.__cap.cam.near = d; }, nearD); await draw(); const F1 = await shot();
  await page.evaluate(() => { window.__cap.cam.near = window.__cap.near0; let s = window.CHAR.rig.root; while (s.parent) s = s.parent; const set = new Set(window.__flat); s.traverse(m => { if (set.has(m.uuid)) m.visible = true; }); });
  await draw();
  const res = await page.evaluate(async ({ N, B, Ss, O, F0, F1, W, H, THR, disc }) => {
    const dec = async s => { if (!s) return null; const bmp = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(W, H), g = c.getContext('2d'); g.drawImage(bmp, 0, 0); return g.getImageData(0, 0, W, H).data; };
    const [n, b, ss, o, f0, f1] = await Promise.all([N, B, Ss, O, F0, F1].map(dec)), pm = b, L = W * H, d = (x, y, i) => Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]);
    const keyed = (a, i) => a[i + 1] - Math.max(a[i], a[i + 2]) > 50;   // the key background is a vignetted bright green; people, ink and skin are never that green
    let area = 0, vis = 0; const own = new Uint8Array(L);
    if (b && disc) for (let k = 0; k < L; k++) { const i = k * 4, x = k % W, y = (k / W) | 0; if (Math.hypot(x - disc.x, y - disc.y) <= disc.r && !keyed(b, i)) { own[k] = 1; area++; if (d(n, ss, i) > THR / 3) vis++; /* a third of the change bar: a head behind the windscreen changes little */ } }
    const objm = new Uint8Array(L); let fill = null;
    if (o) { let c = 0; for (let k = 0; k < L; k++) if (d(n, o, k * 4) > THR) { objm[k] = 1; c++; } fill = c / L; }
    const ppl = new Uint8Array(L); if (pm) for (let k = 0; k < L; k++) if (!keyed(pm, k * 4)) ppl[k] = 1;   // pixels of people
    const occ = new Uint8Array(L); for (let k = 0; k < L; k++) if (!objm[k] && d(f0, f1, k * 4) > THR) occ[k] = 1;
    // connected blobs (4 neighbours); `ids` keeps the label of every pixel so a blob can be opened
    const comps = (mask) => { const lab = new Int32Array(L), blobs = [], stack = [];
      for (let s0 = 0; s0 < L; s0++) { if (!mask[s0] || lab[s0]) continue; const id = blobs.length + 1; let cnt = 0, pe = 0, sx = 0, sy = 0; stack.push(s0); lab[s0] = id;
        while (stack.length) { const k = stack.pop(); cnt++; if (ppl[k]) pe++; sx += k % W; sy += (k / W) | 0; const x = k % W, y = (k / W) | 0; for (const q of [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, y > 0 ? k - W : -1, y < H - 1 ? k + W : -1]) if (q >= 0 && mask[q] && !lab[q]) { lab[q] = id; stack.push(q); } }
        blobs.push({ id, cnt, share: cnt / L, people: pe / cnt > 0.5, cx: sx / cnt / W, cy: sy / cnt / H }); }
      return { lab, blobs }; };
    // thin parts of a blob (limbs of a stick figure): the blob minus its opening with a 15 x 15 square
    const R = 7, S = W + 1, integ = m => { const I = new Int32Array(S * (H + 1)); for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += m[y * W + x]; I[(y + 1) * S + x + 1] = I[y * S + x + 1] + row; } } return I; };
    const win = (I, x, y) => { const x0 = Math.max(0, x - R), x1 = Math.min(W, x + R + 1), y0 = Math.max(0, y - R), y1 = Math.min(H, y + R + 1); return I[y1 * S + x1] - I[y0 * S + x1] - I[y1 * S + x0] + I[y0 * S + x0]; };
    const openMask = m => { const I1 = integ(m), er = new Uint8Array(L); for (let y = R; y < H - R; y++) for (let x = R; x < W - R; x++) if (m[y * W + x] && win(I1, x, y) === (2 * R + 1) ** 2) er[y * W + x] = 1;
      const I2 = integ(er), out = new Uint8Array(L); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y * W + x] && win(I2, x, y) > 0) out[y * W + x] = 1; return out; };   // opening with a 15 x 15 square: strokes thinner than 15 px (arms, legs) are removed
    const thin = (lab, id, cnt) => { const m = new Uint8Array(L); for (let k = 0; k < L; k++) if (lab[k] === id) m[k] = 1; const o = openMask(m); let kept = 0; for (let k = 0; k < L; k++) kept += o[k]; return (cnt - kept) / L; };
    const oc = comps(occ), blobs = oc.blobs; blobs.sort((a, b) => b.share - a.share);
    const top = blobs.slice(0, 5); for (const bl of top) bl.limb = bl.people ? thin(oc.lab, bl.id, bl.cnt) : 0;
    const pv = new Uint8Array(L); if (b) for (let k = 0; k < L; k++) { const i = k * 4; if (!keyed(b, i) && !objm[k] && d(n, ss, i) > THR / 3) pv[k] = 1; }   // people as they are drawn in the still, without the object they hold (what the object does not hide), thin arms taken out by the opening: what is left are hands, head, torso
    const pc = comps(openMask(pv)), pBlobs = pc.blobs.map(x => x.share).sort((a, b) => b - a);
    return { area: area / L, vis: area ? vis / area : null, fill, blobs: top, peopleShare: pBlobs.reduce((a, b) => a + b, 0), peopleMaxBlob: pBlobs[0] || 0 };
  }, { N, B, Ss, O, F0, F1, W, H, THR, disc });
  if (process.env.SBRAY) { const [rx, ry] = process.env.SBRAY.split(',').map(Number); console.log(p.id, 'ray', await page.evaluate(async ({ rx, ry, W, H }) => { const THREE = await import('three'); let s = window.CHAR.rig.root; while (s.parent) s = s.parent; const cam = window.__cap.cam, rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(rx / W * 2 - 1, -(ry / H) * 2 + 1), cam);
    const hits = rc.intersectObjects(s.children, true).slice(0, 3); return hits.map(h => { const b = new THREE.Box3().setFromObject(h.object); return `${h.object.name || h.object.type} d=${h.distance.toFixed(1)} size ${b.max.toArray().map((v, k) => (v - b.min.toArray()[k]).toFixed(1)).join('x')} vis=${h.object.visible}`; }).join(' | '); }, { rx, ry, W, H })); }
  const cover = res.blobs.filter(b => b.share >= 0.01).map(b => ({ name: `${b.people ? 'person' : 'object'} at x ${Math.round(b.cx * 100)} % y ${Math.round(b.cy * 100)} %`, share: +b.share.toFixed(3), people: b.people, limb: +(b.limb || 0).toFixed(4) }));
  return { disc, subjectArea: +res.area.toFixed(4), subjectVisible: res.vis == null || res.area < 0.0005 ? null : +res.vis.toFixed(3), flatHidden: flat, cover, maxCover: Math.max(0, ...cover.map(c => c.share)), insertFill: res.fill == null ? null : +res.fill.toFixed(3), peopleShare: +res.peopleShare.toFixed(3), peopleMaxBlob: +res.peopleMaxBlob.toFixed(3) };
}
