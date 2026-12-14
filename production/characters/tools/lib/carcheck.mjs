import * as THREE from 'three';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import crypto from 'crypto';
import os from 'os';
import { execFileSync } from 'child_process';
import { pathToFileURL } from 'url';
import { GATE_DIR, readJson, loadStyle } from './specs.mjs';
import { resolveRules } from '../../engine/resolve.js';

const B = () => readJson(path.join(GATE_DIR, 'lib', 'carcheck.json'));
const V = o => o.value;
const fmt = x => (typeof x === 'number' ? (Math.abs(x) >= 100 ? x.toFixed(0) : x.toFixed(4)) : String(x));
const tryOr = (fn, fallback) => { try { return fn(); } catch (err) { return fallback(err); } };
const row = (check, num, bar, pass, detail = '') => ({ layer: 'CAR', check, num, value: fmt(num), bar, pass, detail });
let LIB = process.env.CAR_LIB || (() => { let d = GATE_DIR; while (!fs.existsSync(path.join(d, 'core'))) { if (path.dirname(d) === d) return null; d = path.dirname(d); } return d; })();

export async function carContext(root) {
  const b = B(), imp = rel => import(pathToFileURL(path.join(root, rel)).href);
  const mod = V(b.module), own = readJson(path.join(root, mod.replace(/\.js$/, '.json'))), A = await imp(mod), { makeToon } = await imp('engine/toon.js'), { makeVehicleRig } = await imp('engine/vehicle.js');
  const base = readJson(path.join(root, b.design.value)), table = { [base.id]: base };
  for (const v of V(b.variants)) { const f = path.join(root, `props/${base.id}-${v}.json`); if (fs.existsSync(f)) table[`${base.id}-${v}`] = readJson(f); }
  const { toon, inked } = makeToon(resolveRules(loadStyle(root), 'look').params);
  const build = D => { const spec = A.rigSpecOf(D), g = A.build({}, { toon, inked, spec, rig: makeVehicleRig(spec), design: D }); g.updateMatrixWorld(true); return g; };
  return { A, b, own, base, table, build, design: id => A.resolveDesign(table, id || base.id) };
}

const meshes = (g, skip = () => false) => { const out = []; g.traverse(o => { if (o.isMesh && !o.material.userData?.ink && o.name !== 'contact shadow' && !skip(o)) out.push(o); }); return out; };

export function geoHash(g) {
  const h = crypto.createHash('sha256');
  for (const m of meshes(g)) { h.update(Buffer.from(m.geometry.attributes.position.array.buffer)); if (m.geometry.index) h.update(Buffer.from(m.geometry.index.array.buffer)); h.update(JSON.stringify(m.matrixWorld.elements)); }
  return h.digest('hex').slice(0, 16);
}

export function readPng(file) {
  const buf = fs.readFileSync(file); let p = 8, w = 0, h = 0, type = 0, depth = 0; const idat = [];
  while (p < buf.length) { const len = buf.readUInt32BE(p), t = buf.toString('ascii', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len); if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; } if (t === 'IDAT') idat.push(d); p += len + 12; }
  if (type !== 0 || depth !== 8) throw new Error(`${file}: only 8-bit grey PNG masks are read`);
  const raw = zlib.inflateSync(Buffer.concat(idat)), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (w + 1)], row0 = y * (w + 1) + 1;
    for (let x = 0; x < w; x++) {
      const a = x ? out[y * w + x - 1] : 0, b = y ? out[(y - 1) * w + x] : 0, c = x && y ? out[(y - 1) * w + x - 1] : 0, v = raw[row0 + x];
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - c * 2), pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      out[y * w + x] = (v + [0, a, b, (a + b) >> 1, pr][f]) & 0xff;
    }
  }
  return { w, h, data: out };
}

const VIEWS = { side: (p, F) => [(p.z - F.zAtCol0) / F.dz, (p.y - F.yAtRow0) / F.dy], top: (p, F) => [(p.z - F.zAtCol0) / F.dz, (p.x - F.xAtRow0) / F.dx], front: (p, F) => [(p.x - F.xAtCol0) / F.dx, (p.y - F.yAtRow0) / F.dy] };

export function silhouette(g, view, F) {
  const W = F.w, H = F.h, img = new Uint8Array(W * H), v = new THREE.Vector3(), P = [[0, 0], [0, 0], [0, 0]];
  for (const m of meshes(g)) {
    const pos = m.geometry.attributes.position, idx = m.geometry.index, n = idx ? idx.count : pos.count;
    const proj = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); const [c, r] = VIEWS[view](v, F); proj[i * 2] = c; proj[i * 2 + 1] = r; }
    for (let t = 0; t < n; t += 3) {
      for (let k = 0; k < 3; k++) { const i = idx ? idx.getX(t + k) : t + k; P[k][0] = proj[i * 2]; P[k][1] = proj[i * 2 + 1]; }
      const x0 = Math.max(0, Math.floor(Math.min(P[0][0], P[1][0], P[2][0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(P[0][0], P[1][0], P[2][0])));
      const y0 = Math.max(0, Math.floor(Math.min(P[0][1], P[1][1], P[2][1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(P[0][1], P[1][1], P[2][1])));
      const area = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]);
      if (!area) continue;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((P[1][0] - px) * (P[2][1] - py) - (P[2][0] - px) * (P[1][1] - py)) / area, w1 = ((P[2][0] - px) * (P[0][1] - py) - (P[0][0] - px) * (P[2][1] - py)) / area;
        if (w0 >= 0 && w1 >= 0 && w0 + w1 <= 1) img[y * W + x] = 1;
      }
    }
  }
  return img;
}

export function iou(img, mask) { let i = 0, u = 0; for (let k = 0; k < img.length; k++) { const a = img[k] > 0, b = mask.data[k] > 127; if (a && b) i++; if (a || b) u++; } return u ? i / u : 0; }

function closedStats(geo) {
  const p = geo.attributes.position, key = i => `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`, id = new Map(), weld = [];
  for (let i = 0; i < p.count; i++) { const k = key(i); if (!id.has(k)) id.set(k, id.size); weld.push(id.get(k)); }
  const I = geo.index.array, edges = new Map();
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = weld[I[t + k]], b = weld[I[t + (k + 1) % 3]]; if (a === b) continue; const e = a < b ? `${a}_${b}` : `${b}_${a}`; edges.set(e, (edges.get(e) || 0) + 1); }
  let open = 0; for (const c of edges.values()) if (c !== 2) open++;
  return { open, edges: edges.size };
}

function flipped(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, I = geo.index.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), s = new THREE.Vector3();
  let bad = 0;
  for (let t = 0; t < I.length; t += 3) {
    a.fromBufferAttribute(p, I[t]); b.fromBufferAttribute(p, I[t + 1]); c.fromBufferAttribute(p, I[t + 2]);
    const f = b.clone().sub(a).cross(c.clone().sub(a)); if (f.lengthSq() === 0) continue;
    s.set(0, 0, 0); for (const k of [0, 1, 2]) s.add(new THREE.Vector3().fromBufferAttribute(n, I[t + k]));
    if (f.dot(s) < 0) bad++;
  }
  return bad;
}

function panelDeviation(D, A, geo, b) {
  const p = geo.attributes.position, n = geo.attributes.normal, I = geo.index.array, F = D.features, inset = V(b.panelInset);
  const nearEdge = (q3, nn) => [...F.regions, F.door].some(r => { const q = r.plane === 'side' ? [q3.z, q3.y] : r.plane === 'top' ? [q3.z, Math.abs(q3.x)] : [Math.abs(q3.x), q3.y]; return A.sdPoly(q, r.value) < inset; })
    || F.strokes.some(s => { const q = s.plane === 'side' ? [q3.z, q3.y] : s.plane === 'top' ? [q3.z, Math.abs(q3.x)] : [Math.abs(q3.x), q3.y]; return s.value.slice(1).some((e, i) => { const a = s.value[i], d = [e[0] - a[0], e[1] - a[1]], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1]))); return Math.hypot(q[0] - a[0] - d[0] * t, q[1] - a[1] - d[1] * t) < inset; }); });
  const faceN = [], faceC = [], c = new THREE.Vector3(), R = V(b.flatRadius), flatCos = Math.cos(THREE.MathUtils.degToRad(V(b.flatDeg))), cell = new Map(), ck = (x, y, z) => `${Math.floor(x / R)},${Math.floor(y / R)},${Math.floor(z / R)}`;
  for (let t = 0; t < I.length; t += 3) {
    const s = new THREE.Vector3(); c.set(0, 0, 0);
    for (const k of [0, 1, 2]) { s.add(new THREE.Vector3().fromBufferAttribute(n, I[t + k])); c.add(new THREE.Vector3().fromBufferAttribute(p, I[t + k])); }
    s.normalize(); faceN.push(s); const cc = c.clone().multiplyScalar(1 / 3); faceC.push(cc);
    const k = ck(cc.x, cc.y, cc.z); (cell.get(k) || cell.set(k, []).get(k)).push(t / 3);
  }
  const flat = faceC.map((cc, f) => {
    const [i, j, k] = ck(cc.x, cc.y, cc.z).split(',').map(Number);
    for (let a = i - 1; a <= i + 1; a++) for (let bb = j - 1; bb <= j + 1; bb++) for (let d = k - 1; d <= k + 1; d++) for (const g of cell.get(`${a},${bb},${d}`) || []) if (faceC[g].distanceTo(cc) <= R && faceN[g].dot(faceN[f]) < flatCos) return false;
    return true;
  });
  const zEnd = [Infinity, -Infinity]; for (const cc of faceC) { zEnd[0] = Math.min(zEnd[0], cc.z); zEnd[1] = Math.max(zEnd[1], cc.z); }
  const panel = faceC.map((cc, f) => flat[f] && !nearEdge(cc, faceN[f]) && cc.z - zEnd[0] > inset && zEnd[1] - cc.z > inset);
  const byEdge = new Map();
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = I[t + k], bb = I[t + (k + 1) % 3], e = a < bb ? `${a}_${bb}` : `${bb}_${a}`; (byEdge.get(e) || byEdge.set(e, []).get(e)).push(t / 3); }
  let worst = 0, pairs = 0, over = 0, where = "";
  for (const fs2 of byEdge.values()) if (fs2.length === 2 && panel[fs2[0]] && panel[fs2[1]]) { pairs++; const d = THREE.MathUtils.radToDeg(faceN[fs2[0]].angleTo(faceN[fs2[1]])); if (d > V(b.normalMaxDeg)) over++; if (d > worst) { worst = d; where = `face ${fs2[0]} at x ${faceC[fs2[0]].x.toFixed(2)} y ${faceC[fs2[0]].y.toFixed(2)} z ${faceC[fs2[0]].z.toFixed(2)}`; } }
  return { worst, pairs, over, where };
}

const wheelRadius = (g, name) => { const part = g.userData.parts[`wheel${name}`], inv = part.matrixWorld.clone().invert(), v = new THREE.Vector3(); let r = 0; part.traverse(o => { if (!o.isMesh || o.material.userData?.ink) return; const m = inv.clone().multiply(o.matrixWorld), pos = o.geometry.attributes.position; for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m); r = Math.max(r, Math.hypot(v.y, v.z)); } }); return r; };
const archTop = (A, D, w) => { const make = A.sectionMaker(D), pts = make(w.z).pts, inner = w.half - w.width / 2; const low = pts.filter(([x]) => x <= inner + 1e-6 && x > 0).map(([, y]) => y); return Math.max(...low); };
const lowestTyre = g => { let y = Infinity; for (const k of Object.keys(g.userData.parts).filter(k => k.startsWith('wheel'))) { g.userData.parts[k].traverse(o => { if (o.isMesh && !o.material.userData?.ink) { const pos = o.geometry.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < pos.count; i++) y = Math.min(y, v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).y); } }); } return y; };

function numbersCovered(o, cover = false, at = '$', out = { n: 0, bad: [] }) {
  if (Array.isArray(o)) { o.forEach((x, i) => numbersCovered(x, cover, `${at}[${i}]`, out)); return out; }
  if (o && typeof o === 'object') {
    const leaf = 'value' in o && 'unit' in o && ('src' in o || o.measured === false);
    for (const [k, x] of Object.entries(o)) numbersCovered(x, leaf ? k === 'value' : cover, `${at}.${k}`, out);
    return out;
  }
  if (typeof o === 'number') { out.n++; if (!cover) out.bad.push(at); }
  return out;
}

const PY = () => (LIB && fs.existsSync(path.join(LIB, '.venv/bin/python')) ? path.join(LIB, '.venv/bin/python') : 'python3');

export async function carPixels(root, b) {
  const { openDemo } = await import(pathToFileURL(path.join(LIB, "core/render/page.mjs")).href);
  const S = V(b.studio), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'carpix-')), rel = path.relative(LIB, root), page0 = path.relative(LIB, path.join(GATE_DIR, '..', S.dir));
  const shots = { side_on: ['side', ''], side_off: ['side', 'clearcoat=0'], side_nogaps: ['side', 'nogaps=1'], close_on: ['close', ''], close_nogaps: ['close', 'nogaps=1'], q_on: ['q', ''], q_noink: ['q', 'ink=0'], q_hidden: ['q', 'hidden=1'] };
  let light = null;
  for (const [name, [view, extra]] of Object.entries(shots)) {
    const v = S.views[view], { browser, page } = await openDemo(page0, { w: v.size[0], h: v.size[1], q: `root=${rel}&${v.q}${extra ? `&${extra}` : ''}` });
    await page.screenshot({ path: path.join(dir, `${name}.png`), type: 'png' });
    if (name === 'q_on') light = await page.evaluate(() => window.lightView());
    await browser.close();
  }
  const px = JSON.parse(execFileSync(PY(), ['-I', path.join(GATE_DIR, 'lib/carpix.py'), dir, JSON.stringify(V(b.pix))], { encoding: 'utf8' }));
  const T = readJson(path.join(GATE_DIR, 'thresholds.json')).renderProbe;
  px.L4 = JSON.parse(execFileSync(PY(), [path.join(GATE_DIR, 'lib/probe.py'), path.join(dir, 'q_on.png'), path.join(dir, 'q_hidden.png'), path.join(dir, 'q_noink.png'), String(light[0]), String(light[1]), String(T.maskThreshold), JSON.stringify(T)], { encoding: 'utf8' }));
  px.L4.bar = T.inkRatioMin;
  if (process.env.CAR_KEEP) for (const f of fs.readdirSync(dir)) fs.copyFileSync(path.join(dir, f), path.join(process.env.CAR_KEEP, f));
  fs.rmSync(dir, { recursive: true, force: true });
  return px;
}

const archAbove = (skin, c) => { const m = new THREE.Mesh(skin.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.matrixWorld.copy(skin.matrixWorld); const hit = new THREE.Raycaster(c.clone(), new THREE.Vector3(0, 1, 0)).intersectObject(m, false)[0]; return hit ? hit.distance : Infinity; };
const partBox = (g, name) => { const part = g.userData.parts[`wheel${name}`], box = new THREE.Box3(); part.traverse(o => { if (o.isMesh && !o.material.userData?.ink && o.geometry.type === 'LatheGeometry') box.expandByObject(o); }); return box; };

export async function carRows(root) {
  const C = await carContext(root), { A, b } = C, D = C.design(), g = C.build(D), rows = [];
  const skin = g.userData.measure, box = new THREE.Box3().setFromObject(skin), whole = new THREE.Box3(); for (const m of meshes(g)) whole.expandByObject(m);
  const ref = D.reference, refDir = LIB ? path.join(LIB, ref.dir) : '';
  let ious = [];
  for (const view of ['side', 'top', 'front']) { const f = path.join(refDir, `mask-${view}.png`); if (!refDir || !fs.existsSync(f)) continue; const mask = readPng(f), F = V(ref.frames[view]); ious.push([view, iou(silhouette(g, view, F), mask)]); }
  const minIou = ious.length === 3 ? Math.min(...ious.map(x => x[1])) : 0;
  rows.push(row('S1 silhouette IoU vs blueprint, least of side/top/front', minIou, `>= ${V(b.iouMin)}`, ious.length === 3 && minIou >= V(b.iouMin), `checked ${ious.length} views: ${ious.map(([v, x]) => `${v} ${x.toFixed(4)}`).join(', ')}`));
  const d = D.dims, W = A.wheelsOf(D), dimErr = [['length', box.max.z - box.min.z, V(d.length)], ['width', box.max.x - box.min.x, V(d.width)], ['height', whole.max.y, V(d.height)], ['wheelbase', W.FL.z - W.RL.z, V(d.wheelbase)], ['trackFront', W.FL.half * 2, V(d.trackFront)], ['trackRear', W.RL.half * 2, V(d.trackRear)]].map(([k, m, want]) => [k, m, want, Math.abs(m / want - 1)]);
  const worstDim = dimErr.reduce((a, x) => (x[3] > a[3] ? x : a));
  rows.push(row('S2 sizes from the mesh vs the cited sizes (worst error)', worstDim[3], `<= ${V(b.dimTol)}`, worstDim[3] <= V(b.dimTol), `checked ${dimErr.length}: ${dimErr.map(([k, m, w, e]) => `${k} ${m.toFixed(3)}/${w} (${(e * 100).toFixed(2)}%)`).join(', ')}`));
  const OS = V(b.officialStations), tyreD = k => { const bx = partBox(g, k); return bx.max.y - bx.min.y; }, under = (() => { const p = skin.geometry.attributes.position, v = new THREE.Vector3(); let y = Infinity; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(skin.matrixWorld); if (v.z < W.FL.z - W.FL.radius && v.z > W.RL.z + W.RL.radius) y = Math.min(y, v.y); } return y; })();
  const st = [['front tyre diameter', tyreD('FL'), OS.tyreFrontD], ['rear tyre diameter', tyreD('RL'), OS.tyreRearD]].map(([k, m, w]) => [k, m, w, Math.abs(m / w - 1)]), gc = OS.groundClearance, gcOk = under >= gc[0] * (1 - V(b.stationTol)) && under <= gc[1] * (1 + V(b.stationTol));
  rows.push(row('S2b official sizes at 3 stations not traced from the masks (worst error)', Math.max(...st.map(x => x[3])), `<= ${V(b.stationTol)}, clearance in ${gc.join('-')} m`, st.every(x => x[3] <= V(b.stationTol)) && gcOk, `checked 3: ${st.map(([k, m, w, e]) => `${k} ${m.toFixed(4)}/${w} (${(e * 100).toFixed(2)}%)`).join(', ')}, ground clearance between the axles ${under.toFixed(3)} m`));
  const dev = panelDeviation(D, A, skin.geometry, b);
  rows.push(row('S5 large panels: shading normal step between adjacent faces (deg)', dev.worst, `<= ${V(b.normalMaxDeg)}`, dev.pairs > 0 && dev.worst <= V(b.normalMaxDeg), `checked ${dev.pairs} face pairs in flat areas; ${dev.over} over the bar; worst ${dev.where}`));
  const cu = V(b.closeUp), pxPerM = cu.widthPx / (2 * cu.distM * Math.tan(THREE.MathUtils.degToRad(cu.fovDeg) / 2) * cu.aspect);
    const px = await tryOr(() => carPixels(root, b), err => ({ error: err.message.split('\n')[0] }));
  const pxOk = !px.error, gp = px.S6 || { gaps: 0, minPx: 0, widthsPx: [] };
  rows.push(row('S6 panel gaps on the rendered close-up: narrowest gap width (px)', gp.minPx, `>= ${V(b.gapMinPx)}`, pxOk && gp.gaps > 0 && gp.minPx >= V(b.gapMinPx), pxOk ? `checked ${gp.gaps} gaps (pixels that change when the gap strokes are removed; width = 2 x median distance to the edge on the ridge - 1): ${gp.widthsPx.join(', ')} px` : px.error));
  const wide = V(b.wide).pxPerM, dmin = V(b.detailMinPx);
  const named = V(b.details).flatMap(n => { const out = []; g.traverse(o => { if (o.isMesh && o.name === n) out.push(o); }); return out.map(o => { const sz = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()); return [n, Math.min(sz.x, sz.y, sz.z) * wide]; }); });
  const holds = meshes(g).filter(m => m.material.userData?.car?.role === 'skin').map(m => m.material.userData.car.uniforms), held = holds.length ? Math.min(...holds.map(u => Math.min(u.uMinPx.value, u.uGapPx.value))) : 0;
  const strokesHeld = D.features.strokes.length && held >= dmin ? D.features.strokes.length : 0;
  const small = named.filter(([, p]) => p < dmin).length + (D.features.strokes.length - strokesHeld);
  rows.push(row('S7 details at the wide shot: under 3 px and neither merged nor held', small, '== 0', named.length > 0 && small === 0, `checked ${named.length} meshes on the built car (smallest box side x ${wide} px/m): least ${named.length ? Math.min(...named.map(x => x[1])).toFixed(1) : 0} px; ${D.features.strokes.length} strokes held by the shader at ${held} px`));
  rows.push(row('S8 triangles of the whole car', g.userData.tris, `<= ${V(C.own.trisMax)}`, g.userData.tris > 0 && g.userData.tris <= V(C.own.trisMax), `${meshes(g).length} meshes, bar from ${V(b.module).replace(/\.js$/, '.json')}`));
  const shell = meshes(g).find(m => m.material.userData?.car?.role === 'gutter')?.geometry, cs = closedStats(skin.geometry), cs2 = shell ? closedStats(shell) : { open: 0, edges: 0 };
  let nan = 0; for (const m of meshes(g)) for (const x of m.geometry.attributes.position.array) if (!Number.isFinite(x)) nan++;
  const flips = flipped(skin.geometry) + (shell ? flipped(shell) : 0);
  rows.push(row('S9 clean mesh: open edges + flipped faces + NaN (skin and inner shell)', cs.open + cs2.open + flips + nan, '== 0', cs.edges > 0 && cs.open + cs2.open + flips + nan === 0, `checked ${cs.edges + cs2.edges} edges: open ${cs.open}+${cs2.open}, flipped ${flips}, NaN ${nan}; skin ${skin.name || 'skin'}${shell ? ' + inner shell' : ', no inner shell on this car'}`));
  const m1 = px.M1 || { share: 0 }, U = skin.material.userData.car.uniforms;
  rows.push(row('M1 clearcoat on the rendered paint: share of car pixels it lights', m1.share, `>= ${V(b.clearcoatMinShare)}, strips >= ${V(b.minStrips)}`, pxOk && m1.share >= V(b.clearcoatMinShare) && (U.uStrips?.value.length ?? 0) >= V(b.minStrips), pxOk ? `lit side, clearcoat on vs off: ${m1.streakPx} of ${m1.carPx} px brighter by >= ${V(b.pix).streakLum}; ${U.uStrips?.value.length ?? 0} strips` : px.error));
  const m3 = px.M3 || { share: 0 };
  rows.push(row('M3 longest contiguous highlight band, seams masked (share of car length)', m3.share, `>= ${V(b.bandMinShare)}`, pxOk && m3.share >= V(b.bandMinShare), pxOk ? `band ${m3.bandLengthPx} of ${m3.carLengthPx} px, ${m3.bandThickPx} px thick; ${m3.seamPxMasked} seam px masked` : px.error));
  const c2 = px.C2 || { shiftDeg: 0 }, dutch = V(b.dutchShadowShift);
  rows.push(row('C2 shadow hue shift of the paint vs Dutch (deg off, same sign)', Math.abs(c2.shiftDeg - dutch), `<= ${V(b.shadowShiftTol)}, sign of ${dutch}`, pxOk && Math.sign(c2.shiftDeg) === Math.sign(dutch) && Math.abs(c2.shiftDeg - dutch) <= V(b.shadowShiftTol), pxOk ? `car lit ${c2.litHue} -> shadow ${c2.shadowHue} deg = ${c2.shiftDeg} over ${c2.paintPx} px; Dutch ${dutch}` : px.error));
  const l4 = px.L4 || { ink_ratio: 0 };
  rows.push(row('L4 car alone: shadow-side ink thicker than lit side (ratio)', l4.ink_ratio, `>= ${l4.bar}`, pxOk && l4.lit_px > 0 && l4.shadow_px > 0 && l4.ink_ratio >= l4.bar, pxOk ? `3/4 view: shadow ${l4.shadow_mean?.toFixed(2)} px over ${l4.shadow_px} samples, lit ${l4.lit_mean?.toFixed(2)} px over ${l4.lit_px}` : px.error));
  const cov = numbersCovered(C.base);
  rows.push(row('R2 numbers of the design with unit and src (or measured false): uncovered', cov.bad.length, '== 0', cov.n > 0 && cov.bad.length === 0, `checked ${cov.n} numbers${cov.bad.length ? `; ${cov.bad.slice(0, 3).join(', ')}` : ''}`));
  const lines = V(b.variants).map(v => [v, path.join(root, `props/${C.base.id}-${v}.json`)]).map(([v, f]) => [v, fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trimEnd().split('\n').length : Infinity]);
  const maxLines = Math.max(...lines.map(x => x[1]));
  rows.push(row('R3 variant files extend the base (most lines)', maxLines, `<= ${V(b.variantMaxLines)}`, lines.length > 0 && maxLines <= V(b.variantMaxLines) && V(b.variants).every(v => C.table[`${C.base.id}-${v}`]?.extends === C.base.id), `checked ${lines.length}: ${lines.map(([v, n]) => `${v} ${n}`).join(', ')}`));
  const sz = Object.entries(V(b.sizeVariants)).map(([v, s]) => tryOr(() => { const Dv = C.design(`${C.base.id}-${v}`), gv = C.build(Dv), bv = new THREE.Box3().setFromObject(gv.userData.measure), Wv = A.wheelsOf(Dv);
    const err = Math.max(...[[bv.max.z - bv.min.z, box.max.z - box.min.z], [bv.max.x - bv.min.x, box.max.x - box.min.x], [bv.max.y, box.max.y], [Wv.FL.z - Wv.RL.z, W.FL.z - W.RL.z], [Wv.FL.radius, W.FL.radius]].map(([a, c]) => Math.abs(a / (c * s) - 1)));
    return [v, err, Math.abs(lowestTyre(gv))]; }, () => [v, Infinity, Infinity]));
  const szErr = Math.max(...sz.map(x => x[1])), szGround = Math.max(...sz.map(x => x[2]));
  rows.push(row('R4 size variants: worst size error against the factor', szErr, `<= ${V(b.scaleTol)}, ground <= ${V(b.groundTol)} m`, sz.length > 0 && szErr <= V(b.scaleTol) && szGround <= V(b.groundTol), `checked ${sz.length}: ${sz.map(([v, e, gy]) => `${v} ${(e * 100).toFixed(3)}% ground ${gy.toFixed(4)} m`).join(', ')}`));
  const Dw = A.mergeDesign(D, { tyres: { front: { aspect: { value: V(b.wheelProbe).aspect } } } }), gw = C.build(Dw), Ww = A.wheelsOf(Dw), spec = A.rigSpecOf(Dw);
  const want = Ww.FL.radius, got = { rig: spec.vehicle.wheels.FL.radius, hub: spec.vehicle.wheels.FL.at[1], tyre: wheelRadius(gw, 'FL'), arch: archTop(A, Dw, Ww.FL) - want * 2 - V(Dw.arches.clearanceM) };
  const r5 = Math.max(Math.abs(got.rig - want), Math.abs(got.hub - want), Math.abs(got.tyre - want), Math.abs(got.arch));
  rows.push(row('R5 one wheel size: rig, hub, tyre mesh and arch follow one change (m off)', r5, `<= ${V(b.wheelTol)}`, r5 <= V(b.wheelTol) && want !== W.FL.radius, `front tyre aspect -> ${V(b.wheelProbe).aspect}: radius ${W.FL.radius.toFixed(4)} -> ${want.toFixed(4)}; rig ${got.rig.toFixed(4)}, hub ${got.hub.toFixed(4)}, tyre mesh ${got.tyre.toFixed(4)}, arch top - 2r - clearance ${got.arch.toFixed(4)}`));
  const h1 = geoHash(g), h2 = geoHash(C.build(C.design()));
  rows.push(row('R6 pure build: two builds of one design, same mesh hash', h1 === h2 ? 0 : 1, '== 0', h1 === h2, `${h1} / ${h2}`));
  const hp = V(b.paintVariants).map(v => [v, tryOr(() => geoHash(C.build(C.design(`${C.base.id}-${v}`))), err => `unbuilt (${err.message})`)]), diff = hp.filter(([, h]) => h !== h1);
  rows.push(row('C3 paint variants: mesh hash equals the base', diff.length, '== 0', hp.length > 0 && diff.length === 0, `base ${h1}; ${hp.map(([v, h]) => `${v} ${h}`).join(', ')}`));
  const rigFile = path.join(root, V(b.rig)), rigNow = fs.existsSync(rigFile) ? readJson(rigFile) : null, clear = V(D.arches.clearanceM);
  const r5b = Object.entries(W).map(([k]) => { const bx = partBox(g, k), c = bx.getCenter(new THREE.Vector3()), R = (bx.max.y - bx.min.y) / 2, hub = rigNow?.vehicle?.wheels?.[k]?.at;
    return [k, hub ? Math.hypot(hub[0] - c.x, hub[1] - c.y, hub[2] - c.z) : Infinity, Math.abs(archAbove(skin, c) - R - clear)]; });
  const hubOff = Math.max(...r5b.map(x => x[1])), archOff = Math.max(...r5b.map(x => x[2]));
  rows.push(row('R5 rig json hub vs built tyre mesh centre, all 4 wheels (m off)', hubOff, `<= ${V(b.wheelTol)}`, hubOff <= V(b.wheelTol), `${V(b.rig)}: ${r5b.map(([k, h]) => `${k} ${h.toFixed(4)}`).join(', ')}${rigNow ? '' : ' (file missing)'}`));
  rows.push(row('R5 arch opening in the skin mesh vs built tyre + clearance (m off)', archOff, `<= ${V(b.archTol)}`, archOff <= V(b.archTol), `ray up from each built tyre centre to the skin vs tyre mesh radius + ${clear} m: ${r5b.map(([k, , a]) => `${k} ${a.toFixed(4)}`).join(', ')}`));
  return rows;
}

export function emitRig(root, C) { fs.writeFileSync(path.join(root, V(C.b.rig)), `${JSON.stringify(C.A.rigSpecOf(C.design()), null, 1)}\n`); }

const print = rows => { for (const r of rows) console.log(`${r.layer.padEnd(5)}${r.check.slice(0, 77).padEnd(78)}${String(r.value).padEnd(14)}${String(r.bar).padEnd(22)}${r.pass ? 'pass' : 'FAIL'}   ${r.detail}`); };

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), flag = k => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
  const root = path.resolve(flag('--root') || path.join(GATE_DIR, '..')), shot = flag('--gate');
  if (args.includes('--emit-rig')) { emitRig(root, await carContext(root)); console.log('wrote', V(B().rig)); process.exit(0); }
  let rows = [];
  if (shot) { const { runGate } = await import(pathToFileURL(path.join(root, 'tools/gate.mjs')).href); const res = await runGate({ root, shotId: shot, layers: new Set((flag('--layers') || 'L0,L1,L2,L3,L4,L5').split(',')), keepGoing: true }); rows = res.rows; }
  rows.push(...await carRows(root));
  print(rows);
  const failed = rows.filter(r => !r.pass).length;
  console.log(`${failed ? 'FAIL' : 'PASS'}: ${rows.length - failed}/${rows.length} checks pass`);
  process.exit(failed ? 1 : 0);
}
