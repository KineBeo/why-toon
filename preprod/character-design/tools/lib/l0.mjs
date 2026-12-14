import fs from 'fs';
import path from 'path';
import { validate } from './schema.mjs';
import { GATE_DIR, readJson, resolveTime, STYLE_FILES } from './specs.mjs';
import { rangeFindings, resolveFaceShape, resolveRules } from '../../engine/resolve.js';
import { loadEngine } from './sim.mjs';
import { compositionFindings } from '../../engine/compose.js';
import { actorFindings } from '../../engine/actors.js';
import { pathToFileURL } from 'url';

const schema = n => readJson(path.join(GATE_DIR, '..', 'style', 'schemas', `${n}.schema.json`));
const JOINTS = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'];
const timeOrderTracks = (acting, marks) => {
  const out = [];
  for (const [name, keys] of Object.entries(acting.tracks)) {
    if (name === 'blinks') continue;
    let prev = -Infinity;
    keys.forEach((k, i) => { const t = resolveTime(k[0], marks); if (t !== null && t < prev) out.push(`tracks.${name}[${i}] goes back in time`); if (t !== null) prev = t; });
  }
  return out;
};

export function schemaFindings(S) {
  const all = [
    ['cast', S.cast, 'cast'], ['acting', S.acting, 'acting'], ...(S.hasProp ? [['prop', S.prop, 'prop']] : []), ['voice', S.voice, 'voice'],
    ...(S.hasCamera ? [['camera', S.camera, 'camera']] : []), ['shot', S.shotFile, 'shot'], ['faces', S.manifest, 'faces'],
    ...STYLE_FILES.map(n => [`style/${n}`, S.style[n], `style-${n}`]),
    ...Object.entries(S.parts).map(([key, part]) => [`part ${key}`, part, 'part']),
    ...(S.worldProps || []).flatMap((w, i) => w ? [[`worldProps[${i}]`, w, 'world-prop']] : []),
  ].flatMap(([label, value, name]) => validate(schema(name), value).map(f => ({ ...f, label })));
  const fmt = f => `${f.label}${f.at.slice(1)}: ${f.msg}`;
  const props = all.filter(f => f.label === 'prop' && f.kind === 'required' && /realSize|gripPoints|length|axis/.test(f.at));
  const bad = [...(S.bodyError ? [`cast.archetype: ${S.bodyError}`] : []), ...S.costumeProblems];
  const composition = S.body ? compositionFindings({ cast: S.cast, height: S.body.params.scales.height, acting: S.acting, actingName: S.shot.acting, prop: S.hasProp ? S.prop : null, propName: S.shot.prop, parts: S.parts, body: S.body.params }) : [];
  const outside = S.body ? rangeFindings(S.body).map(f => `body.${f.path} = ${f.value} is outside [${f.range.join(', ')}] of archetype "${S.cast.archetype}" (value from ${f.origin.value}, range from ${f.origin.range})`) : [];
  const ruleRanges = ['look', 'camera', 'audio', 'acting'].flatMap(n => rangeFindings(resolveRules(S.style, n)).map(f => `style/${n}.${f.path} = ${f.value} is outside its range [${f.range.join(', ')}]`));
  const shapeRanges = Object.keys(S.style.face.shapes).flatMap(n => rangeFindings(resolveFaceShape(S.style, n)).map(f => `style/face.${n}.${f.path} = ${f.value} is outside its range [${f.range.join(', ')}]`));
  const partRanges = Object.entries(S.parts).flatMap(([key, part]) => Object.entries(part.sizes || {}).filter(([, v]) => v.value < v.range[0] || v.value > v.range[1]).map(([name, v]) => `part ${key} sizes.${name} = ${v.value} is outside its range [${v.range.join(', ')}]`));
  const reversed = [];
  const walkRanges = (t, at) => { if (t && typeof t === 'object' && !Array.isArray(t)) { if (Array.isArray(t.range) && typeof t.range[0] === 'number' && t.range[0] > t.range[1]) reversed.push(`${at}.range runs backwards`); for (const [k, v] of Object.entries(t)) walkRanges(v, `${at}.${k}`); } };
  for (const n of STYLE_FILES) walkRanges(S.style[n], `style/${n}`);
  return {
    unknownNames: [...all.filter(f => f.kind === 'unknown').map(fmt), ...bad],
    unitsTypes: [...composition, ...all.filter(f => ['type', 'range', 'enum', 'pattern'].includes(f.kind) || (f.kind === 'required' && !props.includes(f))).map(fmt), ...outside, ...ruleRanges, ...partRanges, ...reversed],
    propSizeGrip: props.map(fmt),
    shapeRanges,
  };
}

const names = o => Object.keys(o);

export function faceShapeFindings(S, root) {
  if (!S.body) return [];
  const name = S.faceShape, table = S.style.face.shapes;
  if (!(name in table)) return [`cast face shape "${name}" is not in style/face.json (${names(table).join(', ')})`];
  const missing = ['', '_b'].flatMap(sfx => S.manifest.items.map(it => `${it.code}${sfx}`)).filter(c => !fs.existsSync(path.join(root, S.faceDir, 'tex', name, `${c}.png`)));
  return missing.map(c => `face shape ${name} has no texture ${S.faceDir}tex/${name}/${c}.png`);
}
const faceCodes = acting => acting.tracks.face.flatMap(k => typeof k[1] === 'string' ? [k[1]] : k[1].cycle || []);
const sockets = prop => new Set([...names(prop.sockets), ...names(prop.derivedSockets || {})]);

export function crossFindings(S, root) {
  const marks = S.voice.marks, A = S.acting, out = { timeOrder: [], faceDecal: [], voiceMark: [], reference: [], propSizeGrip: [], marksOrder: [] };
  out.timeOrder.push(...timeOrderTracks(A, marks));
  const camKeys = S.hasCamera ? S.camera[S.shot.cameraKey].keys : [];
  camKeys.forEach((k, i, a) => { const t = resolveTime(k.t, marks), p = i ? resolveTime(a[i - 1].t, marks) : -Infinity; if (t !== null && t < p) out.timeOrder.push(`camera.keys[${i}] goes back in time`); });
  names(marks).forEach((k, i, a) => { if (i && marks[k] < marks[a[i - 1]]) out.marksOrder.push(`voice mark ${a[i - 1]} then ${k} goes back in time`); });
  const timeFields = [];
  for (const [name, keys] of Object.entries(A.tracks)) keys.forEach((k, i) => timeFields.push([`tracks.${name}[${i}]`, name === 'blinks' ? k : k[0]]));
  A.events.forEach((e, i) => timeFields.push([`events[${i}]`, e.t]));
  A.intent.contacts.forEach((c, i) => { timeFields.push([`intent.contacts[${i}].from`, c.from], [`intent.contacts[${i}].to`, c.to]); });
  A.intent.plants.forEach((c, i) => { timeFields.push([`intent.plants[${i}].from`, c.from], [`intent.plants[${i}].to`, c.to]); });
  for (const list of ['seats', 'surfaces', 'touches']) (A.intent[list] || []).forEach((c, i) => { timeFields.push([`intent.${list}[${i}].from`, c.from], [`intent.${list}[${i}].to`, c.to]); });
  camKeys.forEach((k, i) => timeFields.push([`camera.keys[${i}]`, k.t]));
  for (const [where, v] of timeFields) if (typeof v === 'string' && resolveTime(v, marks) === null) out.voiceMark.push(`${where}: "${v}" names no voice mark`);
  const eventTypes = new Set(A.events.map(e => e.type));
  for (const [i, s] of A.intent.sync.entries()) {
    if (!(s.mark in marks)) out.voiceMark.push(`intent.sync[${i}]: mark "${s.mark}" does not exist`);
    if (!eventTypes.has(s.event)) out.reference.push(`intent.sync[${i}]: no event of type "${s.event}"`);
  }
  for (const t of [...A.intent.snapEvents, ...A.intent.sounds]) if (!eventTypes.has(t)) out.reference.push(`intent: event type "${t}" is not in the clip`);
  const codes = new Set(S.manifest.items.map(i => i.code));
  const decal = c => !S.body || fs.existsSync(path.join(root, S.faceDir, 'tex', S.faceShape, `${c}.png`));
  for (const c of new Set([...faceCodes(A), S.defaultFace])) {
    if (!codes.has(c)) out.faceDecal.push(`face code ${c} is not in ${S.faceDir}manifest.json`);
    else if (!decal(c)) out.faceDecal.push(`face code ${c} has no decal ${S.faceDir}tex/${S.faceShape}/${c}.png`);
  }
  const soc = sockets(S.prop);
  for (const tr of ['handL', 'handR', 'footR', 'footL']) for (const k of A.tracks[tr] || []) if (typeof k[1] === 'string' && !soc.has(k[1])) out.reference.push(`tracks.${tr} names prop point "${k[1]}" that the prop does not have`);
  if (A.mount && !soc.has(A.mount)) out.reference.push(`acting.mount names prop point "${A.mount}" that the prop does not have`);
  for (const [k, part] of Object.entries(S.prop.socketParts || {})) if (!soc.has(k) || !(part === 'body' || (part === 'steeringWheel' && S.prop.vehicle?.steeringWheel) || S.prop.vehicle?.pivots?.[part] || /^wheel/.test(part) && S.prop.vehicle?.wheels?.[part.slice('wheel'.length)])) out.reference.push(`prop.socketParts ${k}: "${part}" is not a part of the prop`);
  const heldSockets = new Set((S.held || []).flatMap(h => names(h.spec.sockets).map(k => `${h.spec.id}.${k}`)));
  (A.intent.touches || []).forEach((c, i) => { for (const k of ['tool', 'target']) if (typeof c[k] === 'string' && !soc.has(c[k]) && !heldSockets.has(c[k])) out.reference.push(`intent.touches[${i}].${k} names point "${c[k]}" that no prop has`); });
  if (A.propGrip && !soc.has(A.propGrip)) out.reference.push(`acting.propGrip names prop point "${A.propGrip}" that the prop does not have`);
  A.intent.contacts.forEach((c, i) => { if (!soc.has(c.point)) out.reference.push(`intent.contacts[${i}] names prop point "${c.point}" that the prop does not have`); });
  (S.shot.worldProps || []).forEach((w, i) => { if (!S.worldProps[i]) out.reference.push(`worldProps[${i}].prop names "${w.prop}", which does not exist`); else if (!fs.existsSync(path.join(root, w.prop.replace(/\.json$/, '.js')))) out.reference.push(`worldProps[${i}] has no geometry module ${w.prop.replace(/\.json$/, '.js')}`);
    for (const [k, v] of [['fallAt', w.fell?.fallAt], ...(w.fell?.notch || []).map((n, j) => [`notch[${j}]`, n[0]]), ...(w.fell?.sway.on || []).map((n, j) => [`sway.on[${j}]`, n])]) if (typeof v === 'string' && resolveTime(v, marks) === null) out.voiceMark.push(`worldProps[${i}].fell.${k}: "${v}" names no voice mark`); });
  if (S.shot.chopFx) for (const k of ['hitEvent', 'landEvent']) if (!eventTypes.has(S.shot.chopFx[k])) out.reference.push(`chopFx.${k}: event type "${S.shot.chopFx[k]}" is not in the clip`);
  S.prop.gripPoints.forEach(g => { if (!(g in S.prop.sockets)) out.propSizeGrip.push(`gripPoints names "${g}" which is not a socket`); });
  for (const c of S.prop.collision || []) for (const k of [c.from, c.to]) if (!(k in S.prop.sockets)) out.reference.push(`prop.collision names point "${k}" that the prop does not have`);
  A.intent.contacts.forEach((c, i) => { if (!S.prop.gripPoints.includes(c.point)) out.propSizeGrip.push(`intent.contacts[${i}] holds "${c.point}" which is not a grip point`); });
  return out;
}

// a prop that declares occupants: the cabin fits them (from the files alone), and this cast with this acting may sit in it
async function occupantFindings(S, root) {
  if (!S.prop.occupants) return [];
  const imp = rel => import(pathToFileURL(path.join(root, rel)).href), out = [];
  const { occupantEnvelopes, seatFindings } = await imp('engine/occupants.js');
  const env = await occupantEnvelopes(S.prop, { read: async f => readJson(path.join(root, f)), style: S.style });
  for (const o of S.prop.occupants) out.push(...(await imp(o.fit)).occupantFit(S.prop, env));
  if (S.acting.mount && S.body) {
    out.push(...seatFindings(S.prop, S.shot.cast, S.acting));
    const L = S.prop.occupants.find(o => o.socket === S.acting.mount)?.bodyLimits, p = S.body.params, H = p.scales.height, R = p.proportions.headRadius * H * p.scales.headSize;
    if (L && (H < L.heightM.value[0] || H > L.heightM.value[1] || R < L.headRadiusM.value[0] || R > L.headRadiusM.value[1])) out.push(`the body (height ${H} m, head radius ${R.toFixed(3)} m) is outside the limits the cabin was fitted for (${L.heightM.value.join(' to ')} m, ${L.headRadiusM.value.join(' to ')} m)`);
  }
  return out;
}

export async function l0Rows(S, root) {
  const s = schemaFindings(S), c = crossFindings(S, root);
  if (S.body) {
    const sockets = Object.keys((await loadEngine(root)).makeRig(S.body.params).attach);
    for (const [key, part] of Object.entries(S.parts)) if (!sockets.includes(part.socket)) c.reference.push(`part ${key} attaches to socket "${part.socket}" that the rig does not have (${sockets.join(', ')})`);
  }
  const rows = [
    ['unknown track, field, part or palette names', s.unknownNames],
    ['wrong units or types', s.unitsTypes],
    ['keys out of time order', [...c.timeOrder, ...c.marksOrder]],
    ['face code without a decal', [...c.faceDecal, ...faceShapeFindings(S, root), ...s.shapeRanges]],
    ['time names a voice mark that does not exist', c.voiceMark],
    ['socket or contact names a point that does not exist', c.reference],
    ['prop without declared size and grip points', [...s.propSizeGrip, ...c.propSizeGrip]],
    ...(S.prop.occupants ? [['occupants: the cabin is fitted to its occupants and this cast and acting sit in it', await occupantFindings(S, root)]] : []),
  ];
  return rows.map(([name, found]) => ({ layer: 'L0', check: name, value: found.length, bar: '0', pass: found.length === 0, detail: found.slice(0, 3).join('; ') }));
}

export function actorRows(S, root) {
  const found = actorFindings(S.shotFile, rel => fs.existsSync(path.join(root, rel)), rel => readJson(path.join(root, rel)));
  return [{ layer: 'L0', check: 'actors: unique ids, every actor file exists, no supporting actor on a mount', value: found.length, bar: '0', pass: found.length === 0, detail: found.slice(0, 3).join('; ') }];
}
