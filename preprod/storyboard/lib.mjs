// Shared by board.mjs and check.mjs: load a film's board, time the lines, replay the camera, derive what the checks read.
// No browser here: every derived number comes from board.json + the cast/acting files, so a mutant of board.json is checked without a render.
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const WHY = path.resolve(HERE, '..', '..');   // the core root: AC-12 moved this folder from why-toon/storyboard to why-toon/preprod/storyboard
export const CHARS = path.join(WHY, 'characters');
const rj = f => JSON.parse(fs.readFileSync(f, 'utf8'));
export const readJson = rj;
export const thresholds = () => rj(path.join(HERE, 'thresholds.json'));
const V = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v && typeof v === 'object' && 'value' in v ? v.value : v]));
export const bars = thr => ({ narration: V(thr.narration), frame: V(thr.frame), angle: V(thr.angle), size: V(thr.size), geometry: V(thr.geometry), checks: V(thr.checks), kinds: thr.transitionKinds, motion: V(thr.motion || {}) });

export function loadBoard(filmDir, boardFile) {
  const dir = path.resolve(filmDir), bf = boardFile || path.join(dir, 'storyboard', 'board.json'), board = rj(bf);
  const script = rj(path.join(dir, board.script));
  return { dir, boardFile: bf, board, script, thr: thresholds() };
}

// ---- time of each line: words / narration rate (an estimate until the voice exists)
const wordsOf = t => (t.match(/[A-Za-z0-9À-ɏ'’]+/g) || []);
export function timeLines(script, B) {
  let t = 0; const out = [];
  for (const l of script.lines) {
    const words = wordsOf(l.text), sec = words.length / B.narration.wordsPerSecond;
    const ei = l.emphasis?.length ? words.findIndex(w => w.toLowerCase() === l.emphasis[0].toLowerCase()) : -1;
    out.push({ id: l.id, text: l.text, emphasis: l.emphasis || [], words: words.length, sec, start: t, end: t + sec, emphFrac: ei < 0 ? null : (ei + 0.5) / words.length, size: l.size, beat: l.beat, world: l.world });
    t += sec + B.narration.pauseS;
  }
  return out;
}

// ---- camera: the engine's orbit (engine/camera.js makeShotCamera), no hand-held sway
const E = { lin: x => x, eio: x => x < .5 ? 2 * x * x : 1 - 2 * (1 - x) ** 2, eo: x => 1 - (1 - x) ** 3, snap: x => 1 - Math.pow(1 - x, 4) };
export function cameraAt(keys, u) {
  let a = keys[0], b = keys[0], k = 0;
  if (u >= keys[keys.length - 1].u) a = b = keys[keys.length - 1];
  else for (let i = 0; i < keys.length - 1; i++) if (u >= keys[i].u && u < keys[i + 1].u) { a = keys[i]; b = keys[i + 1]; k = E[b.ease || 'eio']((u - a.u) / (b.u - a.u)); break; }
  const mix = (x, y) => x + (y - x) * k, tg = a.target.map((v, i) => mix(v, b.target[i]));
  const az = mix(a.az, b.az), el = mix(a.el, b.el), d = mix(a.dist, b.dist), fov = mix(a.fov, b.fov);
  return { tg, az, el, d, fov, pos: [tg[0] + Math.sin(az) * Math.cos(el) * d, tg[1] + Math.sin(el) * d, tg[2] + Math.cos(az) * Math.cos(el) * d] };
}
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const n = Math.hypot(...a) || 1; return a.map(v => v / n); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function makeProjector(C, W, H) {
  const f = norm(sub(C.tg, C.pos)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), th = Math.tan(C.fov * Math.PI / 360), focalPx = (H / 2) / th;
  const project = p => { const q = sub(p, C.pos), x = dot(q, r), y = dot(q, u), z = dot(q, f); return { x: (0.5 + x / z / (2 * th * W / H)) * W, y: (0.5 - y / z / (2 * th)) * H, depth: z, pxPerM: focalPx / z }; };
  return { project, right: r, up: u, fwd: f, focalPx, W, H };
}

// ---- derived values per panel
export function classAngle(el, A) { return el < A.lowMaxEl ? 'low' : el < A.eyeMaxEl ? 'eye-level' : el < A.topDownMinEl ? 'high' : 'top-down'; }
export function classSize(share, S) { return share >= S.ecuMin ? 'ECU' : share >= S.cuMin ? 'CU' : share >= S.mcuMin ? 'MCU' : share >= S.msMin ? 'MS' : share >= S.fsMin ? 'FS' : share >= S.wsMin ? 'WS' : 'EWS'; }
export const transitionKind = t => String(t || '').split(':')[0];
const castCache = new Map(), actCache = new Map();
const castOf = f => castCache.get(f) || (castCache.set(f, rj(path.join(CHARS, f))), castCache.get(f));
const actOf = f => actCache.get(f) || (actCache.set(f, rj(path.join(CHARS, f))), actCache.get(f));
export function headOf(actor, B) {
  const c = castOf(actor.cast), H = c.body.height;
  return { pos: actor.headPos || [actor.mark[0], H * B.geometry.headCentreHeightShare, actor.mark[1]], radiusM: B.geometry.headRadiusPerHeadSize * (c.body.headSize ?? 1) };
}
export const yawOf = actor => actor.taxi ? (actor.taxi.heading || 0) : (actOf(actor.acting).tracks.yaw[0][1] || 0) + (actor.facing || 0);   // a driver in the taxi faces where the taxi heads

export function derive({ board, script, thr }) {
  const B = bars(thr), W = board.render.w, H = board.render.h, lines = timeLines(script, B), byLine = new Map(lines.map(l => [l.id, l]));
  const panels = board.panels.map((p, i) => ({ ...p, no: i + 1 }));
  const perLine = new Map();
  for (const p of panels) { if (!perLine.has(p.line)) perLine.set(p.line, []); perLine.get(p.line).push(p); }
  for (const p of panels) {
    const L = byLine.get(p.line); p.lineRow = L || null; if (!L) continue;
    p.atFrac = p.at === 'emph' ? (L.emphFrac ?? 0.5) : p.at;
    p.tRel = p.atFrac * L.sec;
  }
  for (const [id, arr] of perLine) {
    const L = byLine.get(id); if (!L) continue;
    const cut = k => L.start + (arr[k].atFrac + arr[k + 1].atFrac) / 2 * L.sec;   // two stills of one move share the line at the midpoint between their moments
    arr.forEach((p, k) => { p.secStart = k === 0 ? L.start : cut(k - 1); p.secEnd = k === arr.length - 1 ? L.end : cut(k); });
  }
  const proj = (p, u) => { const C = cameraAt(p.camera.keys, u); return { C, P: makeProjector(C, W, H) }; };
  for (const p of panels) {
    if (!p.lineRow) { p.derivedError = `line ${p.line} is not in the script`; continue; }
    const { C, P } = proj(p, p.atFrac); p.cam = C;
    p.angle = classAngle(C.el, B.angle); p.elDeg = +(C.el * 180 / Math.PI).toFixed(1);
    const sp = (p.actors || []).find(a => a.id === p.speaker) || (p.actors || [])[0];
    const subject = p.subject ? { pos: p.subject.at, radiusM: p.subject.radiusM, label: p.subject.label || 'object', kind: 'object' } : sp ? { ...headOf(sp, B), label: sp.id, kind: 'head' } : null;
    p.subjectInfo = null;
    if (subject) {
      const s = P.project(subject.pos), rPx = subject.radiusM * s.pxPerM;
      p.subjectInfo = { label: subject.label, kind: subject.kind, sx: s.x / W, sy: s.y / H, rPx, depth: s.depth, pxPerM: s.pxPerM, share: 2 * rPx / H };
      p.subjectInfo.thirdDx = Math.min(Math.abs(p.subjectInfo.sx - 1 / 3), Math.abs(p.subjectInfo.sx - 2 / 3));
      const ext = subject.kind === 'head' ? rPx : 0;   // a head counts with its whole circle, an object by its focus point
      p.subjectInfo.bottomShare = (s.y + ext) / H; p.subjectInfo.topShare = (s.y - ext) / H;
      p.subjectInfo.aboveBand = p.subjectInfo.bottomShare < B.frame.bandTopShare; p.subjectInfo.inFrame = s.x - ext >= 0 && s.x + ext <= W && p.subjectInfo.topShare >= 0 && s.depth > 0;
      p.size = classSize(p.subjectInfo.share, B.size);
    } else { p.size = null; }
    p.cards = (p.actors || []).map(a => {
      const yaw = yawOf(a), fx = Math.sin(yaw), fz = Math.cos(yaw), ax = a.headPos ? a.headPos[0] : a.mark[0], az = a.headPos ? a.headPos[2] : a.mark[1], cx = C.pos[0] - ax, cz = C.pos[2] - az, n = Math.hypot(cx, cz) || 1;
      const cosA = (fx * cx + fz * cz) / n, deg = Math.acos(Math.max(-1, Math.min(1, cosA))) * 180 / Math.PI;
      const sc = P.project([a.mark[0], 1, a.mark[1]]);
      return { id: a.id, visible: sc.depth > 0 && sc.x >= 0 && sc.x <= W, viewDeg: +deg.toFixed(1), facingYaw: +yaw.toFixed(2), screenX: sc.x / W, faceRight: dot([fx, 0, fz], P.right), faceAxis: cosA };
    });
    const acts = p.cards;
    p.axis = acts.length >= 2 ? Math.sign(acts[1].screenX - acts[0].screenX) : (Math.abs(acts[0]?.faceRight ?? 0) < B.geometry.axisDeadband ? 0 : Math.sign(acts[0].faceRight));
    p.actorKey = (p.actors || []).map(a => a.id).sort().join('+');
    // the arrow: where the camera is heading, seen from this frame
    const dl = 0.35, uNow = p.atFrac, uNext = Math.min(1, uNow + dl), prev = cameraAt(p.camera.keys, Math.max(0, uNow - dl));
    const nxt = cameraAt(p.camera.keys, uNext), tgF = uNow + dl <= 1 ? nxt.tg : C.tg.map((v, i) => v + (v - prev.tg[i]));
    const a0 = P.project(C.tg), a1 = P.project(tgF), dPos = uNow + dl <= 1 ? sub(nxt.pos, C.pos) : sub(C.pos, prev.pos);
    p.arrow = { from: [a0.x, a0.y], to: [a1.x, a1.y], dollyRatio: (uNow + dl <= 1 ? nxt.d : C.d + (C.d - prev.d)) / C.d, move: [dot(dPos, P.right), dot(dPos, P.up)] };
    // ---- v2 fields
    const sPreset = board.stagePresets[p.place]; p.lightInfo = sPreset ? lightOf(p, sPreset) : null;
    p.allHeads = (p.actors || []).map(a => { const h = headOf(a, B), s = P.project(h.pos), r = h.radiusM * s.pxPerM; return { id: a.id, sx: s.x / W, sy: s.y / H, r, rShare: r / H, bottom: (s.y + r) / H, top: (s.y - r) / H, depth: s.depth, inFrame: s.depth > 0 && s.x >= 0 && s.x <= W }; });
    const blockers = p.allHeads.filter(h => h.inFrame && h.bottom > B.frame.bandTopShare && h.top < B.frame.bandBottomShare);
    p.subtitleInfo = { blocked: blockers.length > 0 || (p.subjectInfo ? !p.subjectInfo.aboveBand : false), who: blockers.map(h => h.id) };
    p.headroom = p.subjectInfo ? p.subjectInfo.topShare : null;
    p.beatInfo = beatOf(p); p.propsInfo = propsOf(p); p.depthInfo = depthOf(p, P, B); p.motion = motionOf(p, B.motion);
    // two people: how the camera sees them
    if (p.actors.length === 2) { const c = p.cards, sp2 = c.find(x => x.id === p.speaker) || c[0], other = c.find(x => x !== sp2);
      const kind = c.every(x => x.viewDeg < B.geometry.flatViewDeg) ? 'flat' : c.every(x => x.viewDeg >= B.geometry.flatViewDeg && x.viewDeg <= B.checks.cardViewMaxDeg) ? '3/4' : (other.viewDeg > 90 && sp2.viewDeg <= B.checks.cardViewMaxDeg) || (sp2.viewDeg > 90 && other.viewDeg <= B.checks.cardViewMaxDeg) ? 'OTS' : 'other';
      p.viewInfo = { kind, speakerFaceVisible: sp2.visible && sp2.viewDeg <= B.checks.cardViewMaxDeg, degs: c.map(x => `${x.id} ${x.viewDeg}`).join(', ') }; } else p.viewInfo = null;
  }
  return { B, W, H, lines, panels, perLine };
}

export const fmt = (s, d = 1) => (+s).toFixed(d);

// ================= v2: light, acting beat, depth layers, props, subtitle zone, motion (all from board.json + data files, no browser) =================
const PRESET_MOD = await import(pathToFileURL(path.join(WHY, 'world/engine/light-presets.js')).href);
const CONST_MOD = await import(pathToFileURL(path.join(WHY, 'world/engine/constants.js')).href);
export const PRESETS = PRESET_MOD.PRESETS;
const placeCache = new Map();
export const placeSpec = n => placeCache.get(n) || (placeCache.set(n, rj(path.join(WHY, 'world', 'places', n, 'spec.json'))), placeCache.get(n));
export function lightOf(p, sp) {
  const pre = PRESETS[p.light]; if (!pre) return null;
  const sd = placeSpec(p.place).timeOfDay.sunDir, hz = Math.hypot(sd[0], sd[2]) || 1, el = pre.sunElevDeg * Math.PI / 180;
  return { name: p.light, elevDeg: pre.sunElevDeg, kelvin: pre.keyKelvin, sunDirection: [+(sd[0] / hz * Math.cos(el)).toFixed(3), +Math.sin(el).toFixed(3), +(sd[2] / hz * Math.cos(el)).toFixed(3)], exposure: +(sp.exposure * pre.exposure).toFixed(3) };
}
const faceManifest = rj(path.join(CHARS, 'faces', 'manifest.json')).items;
export const faceName = code => (faceManifest.find(f => f.code === code) || {}).name || '?';
const labelOf = k => { const m = /^(.+?)([+-][0-9.]+)?$/.exec(String(k)); return m ? { word: m[1], off: m[2] ? +m[2] : 0 } : { word: String(k), off: 0 }; };
export function beatOf(p) {
  const b = p.beat; if (!b) return { ok: false, why: 'panel has no beat' };
  const a = (p.actors || []).find(x => x.id === (b.actor || p.actors?.[0]?.id)); if (!a) return { ok: false, why: `beat actor ${b.actor} not in the panel` };
  const f = path.join(CHARS, a.acting); if (!fs.existsSync(f)) return { ok: false, why: `acting file ${a.acting} missing` };
  const act = rj(f), L = p.lineRow, word = b.word || (L.emphasis[0] || ''), emphT = L.emphFrac == null ? null : L.emphFrac * L.sec;
  let found = null; for (const [track, keys] of Object.entries(act.tracks)) for (const k of keys) if (Array.isArray(k) && k[0] === b.key) found = track;
  if (!found) return { ok: false, why: `pose key "${b.key}" is not in ${a.acting}` };
  const lb = labelOf(b.key);   // the pose may be keyed to another word ("counting") than the line's emphasis ("everyone"): the board's voice marks put both on the emphasis moment
  // face at the emphasis moment: last face key at or before it (labels resolve against the emphasis word)
  const ft = act.tracks.face || [], tOf = k => typeof k[0] === 'number' ? k[0] : emphT + labelOf(k[0]).off;
  let fv = ft.length ? ft[0][1] : null; for (const k of ft) if (tOf(k) <= emphT + 1e-6) fv = k[1];
  const code = typeof fv === 'object' && fv ? fv.cycle[0] : fv;
  return { ok: true, pose: b.pose, file: a.acting, key: b.key, track: found, word, offsetS: lb.off, emphT, faceCode: code, faceName: faceName(code), actor: a.id };
}
const colourOf = (e) => { if (e.colour) return e.colour; const f = path.join(CHARS, 'props', e.object + '.js'); if (!fs.existsSync(f) || !e.colourKey) return null; const m = /COLOURS\s*=\s*\{([^}]*)\}/.exec(fs.readFileSync(f, 'utf8')); if (!m) return null; const k = new RegExp(`${e.colourKey}\\s*:\\s*0x([0-9a-fA-F]{6})`).exec(m[1]); return k ? '#' + k[1].toLowerCase() : null; };
export function propsOf(p) {
  return (p.props || []).map(e => { const a = (p.actors || []).find(x => x.id === e.actor), act = a && a.acting && fs.existsSync(path.join(CHARS, a.acting)) ? rj(path.join(CHARS, a.acting)) : {};
    const hand = e.hand === 'world' ? 'world' : (a?.mount || act.mount) ? (e.hand || 'seat') : (act.propHand ?? e.hand ?? 'R');
    return { object: e.object, actor: e.actor, hand, colour: colourOf(e), declaredHand: e.hand }; });
}
export function depthOf(p, P, B) {
  const sp = placeSpec(p.place), E = sp.extent ? sp.extent.cm / 100 : CONST_MOD.DEPTH_BANDS.defaultExtentM, fr = sp.extent?.fractions || CONST_MOD.DEPTH_BANDS.fractions, foreM = E * fr[0], midM = E * fr[1];
  const bandKey = { FG: 'fore', MG: 'mid', BG: 'back' }, layers = { FG: [], MG: [], BG: [] }, bad = [];
  for (const o of p.depth || []) {
    if (o.at) { const s = P.project(o.at), inFrame = s.depth > 0 && s.x >= 0 && s.x <= P.W && s.y >= 0 && s.y <= P.H; if (!inFrame) { bad.push(`${o.name}: off frame`); continue; }
      const L = s.depth < foreM ? 'FG' : s.depth < midM ? 'MG' : 'BG'; if (o.layer && o.layer !== L) bad.push(`${o.name}: declared ${o.layer}, measured ${L} at ${s.depth.toFixed(1)} m`); layers[L].push(`${o.name} ${s.depth.toFixed(1)} m`); }
    else { const L = o.layer; if (!layers[L]) { bad.push(`${o.name}: no layer`); continue; } if (!(sp.bands[bandKey[L]] || []).includes(o.name)) { bad.push(`${o.name}: not in ${p.place} spec bands.${bandKey[L]}`); continue; } layers[L].push(`${o.name} (place spec)`); }
  }
  return { layers, foreM, midM, extentM: E, complete: ['FG', 'MG', 'BG'].every(k => layers[k].length), bad };
}
export function motionOf(p, M) {
  const k = p.camera.keys, u0 = Math.max(0, p.atFrac - M.windowU), u1 = Math.min(1, p.atFrac + M.windowU), a = cameraAt(k, u0), b = cameraAt(k, u1), d = (a.d + b.d) / 2;
  const mag = { dolly: Math.abs(b.d - a.d) / d, orbit: Math.abs(b.az - a.az), tilt: Math.abs(b.el - a.el), track: Math.hypot(...b.tg.map((v, i) => v - a.tg[i])) / d };
  const comps = []; if (mag.dolly > M.dollyMin) comps.push('dolly'); if (mag.orbit > M.orbitMinRad) comps.push('orbit'); if (mag.tilt > M.tiltMinRad) comps.push('tilt'); if (mag.track > M.trackMin) comps.push('track');
  return { comps, mag, window: [u0, u1] };
}
