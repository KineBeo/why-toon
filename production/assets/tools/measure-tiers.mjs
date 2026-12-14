#!/usr/bin/env node
// Measure every catalogued object of a locked previs through its camera and sort it into hero / secondary / background.
// Usage: node measure-tiers.mjs --film DIR --data REL --catalog REL --vo REL --params REL --out REL [--fps 5] [--sensor-half 18]
// Paths are relative to the film (--film, default $LEMO_FILM). Nothing film-specific is written here.
// Area is visible area from an id mask of world boxes (ray-cast per grid cell, nearest box wins), so nearer boxes occlude farther ones.
import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? a.concat([[v.slice(2), all[i + 1]]]) : a), []));
const film = args.film || process.env.LEMO_FILM;
if (!film) { console.error('measure-tiers: pass --film or set LEMO_FILM'); process.exit(2); }
const rel = (p) => path.join(film, p);
const readJson = (p) => JSON.parse(fs.readFileSync(rel(p), 'utf8'));
for (const k of ['data', 'catalog', 'vo', 'params', 'out']) if (!args[k]) { console.error(`measure-tiers: --${k} missing`); process.exit(2); }

const data = readJson(args.data), catalog = readJson(args.catalog), vo = readJson(args.vo), params = readJson(args.params);
const out = fs.existsSync(rel(args.out)) ? readJson(args.out) : {};
const sampleFps = +(args.fps || 5), sensorHalf = +(args['sensor-half'] || 18);
const W = data.W, H = data.H, FPS = data.FPS, view = data.A, step = Math.max(1, Math.round(FPS / sampleFps));
const areaPct = params.area_pct.value, secs = params.secs.value, nearM = params.near_m.value;

// ---- objects: each has boxesAt(f) -> list of [x0,y0,z0,x1,y1,z1] in world metres (several boxes = instances, measured separately)
const boxAround = (x, y, z, w, h, d, rotY = 0) => { const swap = Math.abs(Math.sin(rotY)) > 0.7; const hw = (swap ? d : w) / 2, hd = (swap ? w : d) / 2; return [x - hw, y, z - hd, x + hw, y + h, z + hd]; };
const objects = [];
for (const e of catalog.entries) {
  const [w, h, d] = e.size;
  if (e.kind === 'actor') { const tr = data.actors[e.id]; if (tr) objects.push({ id: e.id, kind: 'character', boxesAt: (f) => { const r = tr[f]; return r && r[r.length - 1] ? [boxAround(r[0], r[1], r[2], w, h, d)] : []; } }); }
  else if (e.kind === 'prop') { const tr = data.props[e.id]; if (tr) objects.push({ id: e.id, kind: 'object', boxesAt: (f) => { const r = tr[f]; return r && r[6] ? [boxAround(r[0], r[1], r[2], w, h, d, r[4])] : []; } }); }
  else if (e.kind === 'vehicle') { const ids = new Set(e.ids || [e.id]); const cars = data.cars.filter((c) => ids.has(c.id)); objects.push({ id: e.id, kind: 'object', boxesAt: (f) => cars.map((c) => c.frames[f]).filter(Boolean).map((r) => boxAround(r[0], r[2], r[1], w, h, d, (r[3] * Math.PI) / 180)) }); }
  else if (e.kind === 'place') { const o = e.placeOrigin || [0, 0, 0]; const b = boxAround(o[0], e.base_y || 0, o[1], w, h, d, o[2]); objects.push({ id: e.id, kind: 'place', boxesAt: () => [b] }); }
}
// a ribbon (road) given as a polyline [[x, z], ...] becomes one axis-aligned box per segment, widened by half the ribbon width
function segmentBoxes(pts, width, h, y) { const r = width / 2, out = []; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]]; out.push([Math.min(a[0], b[0]) - r, y, Math.min(a[1], b[1]) - r, Math.max(a[0], b[0]) + r, y + h, Math.max(a[1], b[1]) + r]); } return out; }
const extraIds = new Set((out.extra_objects || []).map((e) => e.id));
for (let i = objects.length - 1; i >= 0; i--) if (extraIds.has(objects[i].id)) objects.splice(i, 1); // an extra object replaces a catalogue entry of the same id
for (const e of out.extra_objects || []) {
  const live = e.visible_seconds; // optional [t0, t1] windows
  const boxes = e.polyline ? segmentBoxes(e.polyline, e.width, e.height || 0.1, e.base_y || 0) : e.boxes || [];
  objects.push({ id: e.id, kind: e.kind, extra: true, boxesAt: (f) => (live && !live.some(([a, b]) => f / FPS >= a && f / FPS < b) ? [] : boxes) });
}
for (const o of objects) if (!['place', 'character', 'object'].includes(o.kind)) { console.error(`measure-tiers: ${o.id} kind ${o.kind} is not place, character or object`); process.exit(2); }

// ---- camera
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
function cameraAt(f) {
  const c = view.cam[f], fw = norm(sub(c.target, c.pos)), rt = norm(cross(fw, [0, 1, 0])), up = cross(rt, fw);
  const ty = sensorHalf / c.focalMm, tx = ty * (W / H);
  return { pos: c.pos, fw, rt, up, tx, ty };
}
const NEAR = 0.1;
function projectBox(cam, b) { // clipped screen bbox area fraction of the frame, and distance camera -> box
  const corners = []; for (const x of [b[0], b[3]]) for (const y of [b[1], b[4]]) for (const z of [b[2], b[5]]) { const v = sub([x, y, z], cam.pos); corners.push([dot(v, cam.rt), dot(v, cam.up), dot(v, cam.fw)]); }
  const pts = corners.filter((p) => p[2] >= NEAR);
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) { if ([0, 1, 2].filter((k) => ((i >> k) & 1) !== ((j >> k) & 1)).length !== 1) continue; const a = corners[i], c = corners[j]; if ((a[2] - NEAR) * (c[2] - NEAR) < 0) { const u = (NEAR - a[2]) / (c[2] - a[2]); pts.push([a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u, NEAR]); } }
  const dist = Math.hypot(Math.max(b[0] - cam.pos[0], 0, cam.pos[0] - b[3]), Math.max(b[1] - cam.pos[1], 0, cam.pos[1] - b[4]), Math.max(b[2] - cam.pos[2], 0, cam.pos[2] - b[5]));
  if (!pts.length) return { area: 0, dist };
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { const sx = p[0] / (p[2] * cam.tx), sy = p[1] / (p[2] * cam.ty); x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
  const cw = Math.max(0, Math.min(1, x1) - Math.max(-1, x0)), ch = Math.max(0, Math.min(1, y1) - Math.max(-1, y0));
  return { area: (cw * ch) / 4, dist };
}

// ---- id mask: one ray per grid cell against every box on screen; the nearest hit owns the cell. A box that holds the camera is skipped
// (a room seen from inside is not counted as covering the frame). Hits within TIE of each other: the smaller box wins.
const GW = +(args['grid-w'] || 48), GH = Math.round(GW * H / W);
const TIE = 0.05; // m: hits closer than this count as the same surface; the smaller box wins
function idMask(cam, boxes) { // boxes: [{b, k}] -> Map k -> cells owned
  const live = boxes.filter(({ b }) => !(cam.pos[0] > b[0] && cam.pos[0] < b[3] && cam.pos[1] > b[1] && cam.pos[1] < b[4] && cam.pos[2] > b[2] && cam.pos[2] < b[5]));
  const own = new Map();
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const sx = ((i + 0.5) / GW) * 2 - 1, sy = 1 - ((j + 0.5) / GH) * 2;
    const d = [0, 1, 2].map((a) => cam.fw[a] + cam.rt[a] * sx * cam.tx + cam.up[a] * sy * cam.ty);
    let best = Infinity, bestVol = Infinity, who = null;
    for (const { b, k } of live) {
      let t0 = NEAR, t1 = best + TIE;
      for (let a = 0; a < 3 && t0 <= t1; a++) { const inv = 1 / d[a]; let ta = (b[a] - cam.pos[a]) * inv, tb = (b[a + 3] - cam.pos[a]) * inv; if (ta > tb) [ta, tb] = [tb, ta]; if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; }
      if (t0 > t1) continue;
      const vol = (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]);
      // coplanar tie (a section or decal lying on a road at the same height): the smaller box owns the cell
      if (t0 < best - TIE || (t0 <= best + TIE && vol < bestVol)) { best = Math.min(best, t0); bestVol = vol; who = k; }
    }
    if (who !== null) own.set(who, (own.get(who) || 0) + 1);
  }
  return own;
}

// ---- voice-over words (lower case, punctuation off, simple plural stripping)
const singular = (w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
const voText = ' ' + (vo.lines || []).map((l) => (l.words || []).map((w) => w.w).join(' ')).join(' ').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).map(singular).join(' ') + ' ';
const voTerms = Object.fromEntries((out.vo_terms || []).map((e) => [e.previs_id, e.terms])); // [{previs_id, terms, source}]: the object's own name or true synonyms only
const voSource = Object.fromEntries((out.vo_terms || []).filter((e) => e.source).map((e) => [e.previs_id, e.source])); // who confirmed a synonym
const voNorm = (t) => ' ' + t.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').trim().split(/\s+/).map(singular).join(' ') + ' ';
const nameOf = (id) => Object.fromEntries((out.names || []).map((e) => [e.previs_id, e.name]))[id] || id; // [{previs_id, name}]: English asset names
const namedInVo = (id) => [...new Set([...(voTerms[id] || []), nameOf(id).replace(/-\d+$/, '').replace(/-/g, ' ')])].filter((t) => voText.includes(voNorm(t)));

// ---- measure
const dt = step / FPS, rows = [];
const series = new Map(objects.map((o) => [o.id, []]));
for (let f = 0; f < data.N; f += step) {
  const cam = cameraAt(f), shot = view.segIds[view.segs[f]], boxes = [], dist = new Map();
  for (const o of objects) for (const b of o.boxesAt(f)) { const r = projectBox(cam, b); if (r.area > 0) { boxes.push({ b, k: o.id }); dist.set(o.id, Math.min(dist.get(o.id) ?? Infinity, r.dist)); } }
  const own = idMask(cam, boxes);
  for (const [id, n] of own) series.get(id).push({ area: (n / (GW * GH)) * 100, dist: dist.get(id), shot });
}
for (const o of objects) {
  const s = series.get(o.id), named = o.kind === 'character' ? [] : namedInVo(o.id);
  const maxArea = s.reduce((m, x) => Math.max(m, x.area), 0), secsAbove = s.filter((x) => x.area >= areaPct).length * dt;
  const minDist = s.reduce((m, x) => Math.min(m, x.dist), Infinity), near = minDist <= nearM;
  const tier = o.kind === 'character' ? 'out_of_lane' : named.length || secsAbove >= secs ? 'hero' : near ? 'secondary' : 'background';
  const why = o.kind === 'character' ? 'character: built by Character Creator (locked), not this lane' : named.length ? `named in VO: ${named.join(', ')}` : secsAbove >= secs ? `visible >= ${areaPct}% for ${secsAbove.toFixed(1)} s` : near ? `within ${nearM} m of the camera` : 'far, small or brief';
  const name = nameOf(o.id);
  rows.push({ id: name, ...(name !== o.id ? { previs_id: o.id } : {}), kind: o.kind, tier, why, vo_word: named[0] || null, ...(named.length && voSource[o.id] && (voTerms[o.id] || []).includes(named[0]) ? { vo_source: voSource[o.id] } : {}), max_screen_area_pct: +maxArea.toFixed(2), seconds_over_area: +secsAbove.toFixed(1), seconds_on_screen: +(s.length * dt).toFixed(1), min_camera_distance_m: Number.isFinite(minDist) ? +minDist.toFixed(1) : null, near_band: near, named_in_vo: named.length > 0, shots: [...new Set(s.map((x) => x.shot))].sort((a, b) => +a.slice(1) - +b.slice(1)) });
}
// hero count for a grid of thresholds (named objects excluded), so the owner sees where the natural break is
const scanArea = [2, 3, 4, 5, 6, 8, 10, 15, 25], scanSecs = [1, 2, 3, 5, 8, 10];
const unnamed = objects.filter((o) => o.kind === 'object' && !namedInVo(o.id).length).map((o) => series.get(o.id)); // objects only: places and characters are not in the hero count
const thresholdScan = scanArea.map((a) => ({ area_pct: a, ...Object.fromEntries(scanSecs.map((sx) => [`secs_${sx}`, unnamed.filter((s) => s.filter((x) => x.area >= a).length * dt >= sx).length])) }));
const close = (x, t) => t > 0 && Math.abs(x - t) <= 0.2 * t;
const borderline = rows.filter((r) => r.kind === 'object' && !r.named_in_vo && r.seconds_on_screen > 0 && (close(r.max_screen_area_pct, areaPct) || close(r.seconds_over_area, secs))).map((r) => r.id);
rows.sort((a, b) => b.max_screen_area_pct - a.max_screen_area_pct);
const count = (t, k) => rows.filter((r) => r.tier === t && r.kind === k).length;
const objDist = rows.filter((r) => r.kind === 'object' && r.min_camera_distance_m !== null).map((r) => r.min_camera_distance_m).sort((a, b) => a - b);
const nearScan = [3, 5, 8, 10, 15, 20, 30].map((m) => ({ near_m: m, objects_within: objDist.filter((d) => d <= m).length, of: objDist.length }));
const result = {
  ...out,
  method: `id mask of boxes: each object's world box (roads: one box per polyline segment) is ray-cast through the locked camera on a ${GW}x${GH} grid every ${step} frames (${(FPS / step).toFixed(1)} fps); the nearest box owns each cell, so closer boxes hide farther ones; hits within ${TIE} m of each other (coplanar boxes) go to the smaller box; a box that holds the camera is skipped for that frame; visible area = cells owned / grid. Kinds: place (sets), character (out_of_lane, Character Creator), object; places are tiered on their own and do not count as object heroes; VO match is whole words on the object's name or a listed synonym (vo_word). Rule: hero if named in the voice-over or visible area >= area_pct for >= secs; secondary if within near_m of the camera while visible; otherwise background. Superseded: bbox approximation: each object's world bounding box projected through the locked camera (vfov 2*atan(${sensorHalf}/focalMm)) every ${step} frames (${(FPS / step).toFixed(1)} fps), clipped to the near plane and the ${W}x${H} frame; area = clipped screen bbox / frame area; no occlusion; instances of a group (vehicles, extra objects) are measured one by one and the largest counts. Rule: hero if named in the voice-over or area >= area_pct for >= secs; secondary if within near_m of the camera while on screen; otherwise background.`,
  inputs: { data: args.data, catalog: args.catalog, vo: args.vo, params: args.params },
  thresholds: { area_pct: areaPct, secs, near_m: nearM },
  counts: { objects: { hero: count('hero', 'object'), secondary: count('secondary', 'object'), background: count('background', 'object') }, places: { hero: count('hero', 'place'), secondary: count('secondary', 'place'), background: count('background', 'place') }, characters_out_of_lane: count('out_of_lane', 'character'), total: rows.length },
  borderline,
  near_scan: { note: 'objects (kind object) whose closest visible distance is within near_m', rows: nearScan },
  threshold_scan: { note: 'objects only (kind object): number of objects not named in the voice-over that would be hero at each area_pct (rows) and secs (columns)', rows: thresholdScan },
  objects: rows,
};
fs.writeFileSync(rel(args.out), JSON.stringify(result, null, 1) + '\n');
console.log(`measure-tiers: ${rows.length} rows, objects ${JSON.stringify(result.counts.objects)}, places ${JSON.stringify(result.counts.places)}, characters out of lane ${result.counts.characters_out_of_lane}, borderline ${borderline.length}`);
