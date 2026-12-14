// The creator's data model: pure functions over a cast object. Runs in the browser and in node (test.mjs).
// Everything the panel shows comes from data: part files (kinds, slots, sizes, ranges), style/palette.json, style/body.json.
import { COSTUME_KINDS, costumeFindings, archetypeDefaults, castRefs, partKey } from '../engine/costume.js';
import { resolveBody, rangeFindings } from '../engine/resolve.js';

export const REQUIRED_KINDS = ['face', 'hair', 'shirt', 'pants', 'limbs', 'hands', 'feet'];
export const KINDS = COSTUME_KINDS;
export const BODY_GROUPS = ['scales', 'proportions'];
const CAST_KEY = { scales: 'body', proportions: 'proportions' };
export const GLOSS = {
  hair: 'tóc', face: 'mặt', shirt: 'áo', pants: 'quần', belt: 'thắt lưng', limbs: 'tay chân', hands: 'bàn tay', feet: 'giày',
  headwear: 'mũ', outerwear: 'áo khoác', accessory: 'phụ kiện', eyewear: 'kính', facialhair: 'râu',
  scales: 'tỉ lệ thân', proportions: 'tỉ lệ chi tiết', height: 'chiều cao', girth: 'độ đẫy', headSize: 'cỡ đầu', armScale: 'dài tay',
  archetype: 'dáng gốc', adult: 'người lớn', child: 'trẻ em', elder: 'người già', baby: 'em bé',
};
export const caps = s => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ').toUpperCase();

export const clone = o => JSON.parse(JSON.stringify(o));
export const exportText = cast => JSON.stringify(cast, null, 1);
const round = v => +(+v).toPrecision(6);
const fitIn = (range, v) => Math.min(range[1], Math.max(range[0], round(v)));

// ---- ranges and clamp (G3) ----
export function clampTo(range, v) {
  const x = +v;
  if (!Number.isFinite(x)) return { value: range[0], blocked: `not a number: "${v}"` };
  if (x < range[0]) return { value: range[0], blocked: `${round(x)} is below the range [${range.join(', ')}]: held at ${range[0]}` };
  if (x > range[1]) return { value: range[1], blocked: `${round(x)} is above the range [${range.join(', ')}]: held at ${range[1]}` };
  return { value: x, blocked: null };
}

export function bodyControls(style, cast) {
  const tree = resolveBody(style, cast).tree, out = [];
  for (const g of BODY_GROUPS) for (const [name, leaf] of Object.entries(tree[g] || {})) if (typeof leaf?.value === 'number' && Array.isArray(leaf.range))
    out.push({ group: g, name, value: leaf.value, range: leaf.range, unit: leaf.unit || '', set: name in (cast[CAST_KEY[g]] || {}) });
  return out;
}

export function sizeControls(parts, cast, kind) {
  const ref = cast[kind]; if (!ref) return [];
  const part = parts[partKey(kind, ref.part)];
  return Object.entries(part?.sizes || {}).map(([name, s]) => ({ name, value: ref.sizes?.[name] ?? s.value, range: s.range, unit: s.unit || '', set: name in (ref.sizes || {}) }));
}

// ---- edits: each edit returns a new cast; never mutates ----
const ordered = (cast, key, val) => {   // keep the file's key order, append new keys at the end
  const out = {}; let put = false;
  for (const [k, v] of Object.entries(cast)) { if (k === key) { if (val !== undefined) out[k] = val; put = true; } else out[k] = v; }
  if (!put && val !== undefined) out[key] = val;
  return out;
};
export function setBody(style, cast, group, name, v) {
  const c = bodyControls(style, cast).find(x => x.group === group && x.name === name);
  if (!c) throw new Error(`no body size ${group}.${name}`);
  const r = clampTo(c.range, v), key = CAST_KEY[group];
  return { cast: ordered(cast, key, { ...(cast[key] || {}), [name]: fitIn(c.range, r.value) }), blocked: r.blocked };
}
export function setSize(parts, cast, kind, name, v, { symmetry = false } = {}) {
  const ctl = sizeControls(parts, cast, kind), c = ctl.find(x => x.name === name);
  if (!c) throw new Error(`no size ${kind}.${name}`);
  const r = clampTo(c.range, v), sizes = { ...(cast[kind].sizes || {}), [name]: fitIn(c.range, r.value) };
  const twin = symmetry ? mirrorOf(name, ctl.map(x => x.name)) : null;
  if (twin) { const t = ctl.find(x => x.name === twin); sizes[twin] = fitIn(t.range, clampTo(t.range, r.value).value); }
  return { cast: ordered(cast, kind, { ...cast[kind], sizes }), blocked: r.blocked, twin };
}
export function setSlot(palette, cast, kind, slot, color) {
  if (!(color in palette.colors)) return { cast, blocked: `palette has no colour "${color}"` };
  return { cast: ordered(cast, kind, { ...cast[kind], slots: { ...(cast[kind].slots || {}), [slot]: color } }), blocked: null };
}
// Hat params that follow the hat (Kai: fix A). Set once by the app from layers.json hatParams + style/layering.json hatChop.builders; unset (node tests) = no params, as before.
let HAT_RULES = null;
export const useHatRules = (layers, layering) => { HAT_RULES = layers?.hatParams ? { ...layers.hatParams, builders: Object.keys(layering?.hatChop?.builders || {}) } : null; };
export function hatParams(part, id) {
  const R = HAT_RULES; if (!R || !part) return null;
  if (R.noLiner.includes(id)) return { linerFaceOpen: R.linerFaceOpen, noLiner: true };
  if ((R.noChop || []).includes(id)) return null;
  return R.builders.includes(part.builder) ? { linerFaceOpen: R.linerFaceOpen, hatChop: true } : null;
}
export function setPart(parts, cast, kind, id) {
  if (id == null) {
    if (REQUIRED_KINDS.includes(kind)) return { cast, blocked: `${kind} is required: every cast wears one` };
    return { cast: ordered(cast, kind, undefined), blocked: null };
  }
  const part = parts[partKey(kind, id)];
  if (!part) return { cast, blocked: `no part ${kind}/${id}` };
  const keepSlots = Object.fromEntries(Object.entries(cast[kind]?.slots || {}).filter(([s]) => s in (part.slots || {})));
  const params = kind === 'headwear' ? hatParams(part, id) : null;
  return { cast: ordered(cast, kind, { part: id, ...(Object.keys(keepSlots).length ? { slots: keepSlots } : {}), ...(params ? { params } : {}) }), blocked: null };
}
export function setArchetype(style, cast, name) {
  if (!(name in style.body.archetypes)) return { cast, blocked: `no archetype "${name}"` };
  return { cast: ordered(cast, 'archetype', name), blocked: null };
}

// ---- symmetry (G5): twin sizes are found by name, Left<->Right and a trailing L<->R ----
export function mirrorOf(name, names) {
  const swaps = [[/Left/g, 'Right'], [/Right/g, 'Left'], [/L$/, 'R'], [/R$/, 'L'], [/^left/, 'right'], [/^right/, 'left']];
  for (const [re, to] of swaps) if (re.test(name)) { re.lastIndex = 0; const t = name.replace(re, to); if (t !== name && names.includes(t)) return t; }
  return null;
}
export const mirrorPairs = names => names.map(n => [n, mirrorOf(n, names)]).filter(([a, b]) => b && a < b);

// ---- morph target influence (G4): a 0-1 blend of the resolved sizes of two archetypes ----
export const archetypes = style => Object.keys(style.body.archetypes).filter(k => !k.startsWith('test'));
export function morph(style, cast, A, B, w) {
  const t = Math.max(0, Math.min(1, +w)), base = t < 0.5 ? A : B;
  const tA = resolveBody(style, { id: 'mA', archetype: A, body: {}, proportions: {} }).tree, tB = resolveBody(style, { id: 'mB', archetype: B, body: {}, proportions: {} }).tree, tBase = t < 0.5 ? tA : tB;
  const out = { ...cast, archetype: base }, notes = [];
  for (const g of BODY_GROUPS) {
    const vals = {};
    for (const [name, leaf] of Object.entries(tBase[g] || {})) {
      if (typeof leaf?.value !== 'number' || !Array.isArray(leaf.range)) continue;
      const a = tA[g]?.[name]?.value ?? leaf.value, b = tB[g]?.[name]?.value ?? leaf.value;
      const r = clampTo(leaf.range, t === 0 ? a : t === 1 ? b : a + (b - a) * t);
      if (r.blocked) notes.push(`${g}.${name}: ${r.blocked}`);
      vals[name] = t === 0 || t === 1 ? r.value : fitIn(leaf.range, r.value);
    }
    out[CAST_KEY[g]] = vals;
  }
  return { cast: ordered(ordered(ordered(cast, 'archetype', base), 'body', out.body), 'proportions', out.proportions), notes };
}

// ---- validation (G2): schema + the engine's own costume and range checks ----
export function findings(style, parts, cast, schemaCheck) {
  const out = [];
  if (schemaCheck) out.push(...schemaCheck(cast).map(e => `schema ${e.at}: ${e.msg}`));
  try {
    const body = resolveBody(style, cast);
    out.push(...rangeFindings(body).map(f => `body ${f.path} = ${f.value} outside [${f.range.join(', ')}]`));
    const used = Object.fromEntries(castRefs(cast).map(r => [partKey(r.kind, r.id), parts[partKey(r.kind, r.id)]]).filter(([, p]) => p));
    out.push(...costumeFindings(style.palette, used, cast, archetypeDefaults(body)));
  } catch (e) { out.push(String(e.message || e)); }
  return out;
}

// ---- randomize (G7): seeded; parts, colours, archetype and body scales, all inside the data ----
export function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function partsByKind(parts) { const o = {}; for (const [k, p] of Object.entries(parts)) (o[p.kind] ||= []).push(k.split('/')[1]); for (const v of Object.values(o)) v.sort(); return o; }
export function randomCast(style, parts, seed, base = null) {
  const R = rng(seed), pick = a => a[Math.floor(R() * a.length)], byKind = partsByKind(parts), colors = Object.keys(style.palette.colors).sort();
  let cast = { id: `random-${seed}`, name: `Random #${seed}`, archetype: pick(['adult', 'adult', 'elder']), body: {} };
  for (const kind of KINDS) {
    const ids = byKind[kind]; if (!ids?.length) continue;
    if (!REQUIRED_KINDS.includes(kind) && R() < 0.5) continue;
    const id = pick(ids), part = parts[partKey(kind, id)], slots = {};
    for (const s of Object.keys(part.slots || {})) if (typeof part.slots[s] === 'string' && !part.slots[s].startsWith('=') && R() < 0.6) slots[s] = pick(colors);
    cast[kind] = { part: id, ...(Object.keys(slots).length ? { slots } : {}) };
  }
  for (const c of bodyControls(style, cast).filter(c => c.group === 'scales')) cast = setBody(style, cast, 'scales', c.name, c.range[0] + R() * (c.range[1] - c.range[0])).cast;
  if (base) cast = { ...cast, id: base.id, name: base.name };
  return cast;
}

// Random from a role (Kai 12/12): start from one role's dress, vary 1-2 parts of the same kind and some colours; never a bare torso, no mask over the eyes, no crown outside the ruler
const ROLE_WORDS = ['ruler', 'soldier', 'farmer', 'worker', 'mechanic', 'engineer', 'scholar', 'merchant', 'driver'];
export function randomRoleCast(style, parts, seed, roles, base = null) {
  const R = rng(seed), pick = a => a[Math.floor(R() * a.length)], byKind = partsByKind(parts), colors = Object.keys(style.palette.colors).sort(), role = pick(Object.values(roles));
  let cast = roleCast(role); const ok = id => !/mask/.test(id) && ROLE_WORDS.every(w => !id.startsWith(w) || w === role.id);
  const kinds = ['hair', 'headwear', 'eyewear', 'facialhair', 'feet', 'pants'].filter(k => byKind[k]?.length);
  for (let n = 1 + Math.floor(R() * 2), tries = 0; n > 0 && tries < 20; tries++) { const k = pick(kinds), ids = byKind[k].filter(ok), id = ids.length ? pick(ids) : null; if (!id || cast[k]?.part === id) continue; cast = setPart(parts, cast, k, id).cast; n--; }
  for (const k of KINDS) { const ref = cast[k], part = ref && parts[partKey(k, ref.part)]; if (!part || R() < 0.5) continue;
    const slots = { ...(ref.slots || {}) }; for (const s of Object.keys(part.slots || {})) if (typeof part.slots[s] === 'string' && !part.slots[s].startsWith('=') && R() < 0.5) slots[s] = pick(colors); cast = { ...cast, [k]: { ...ref, slots } }; }
  if (base) cast = { ...cast, id: base.id, name: base.name };
  return cast;
}

// ---- history (G8) ----
export function makeHistory(start, limit = 500) {
  const past = [], future = []; let now = start;
  return {
    get now() { return now; }, get past() { return past; }, get future() { return future; },
    push(next, label) { if (exportText(next) === exportText(now)) return now; past.push({ cast: now, label }); if (past.length > limit) past.shift(); future.length = 0; now = next; return now; },
    undo() { if (!past.length) return now; const p = past.pop(); future.push({ cast: now, label: p.label }); now = p.cast; return now; },
    redo() { if (!future.length) return now; const f = future.pop(); past.push({ cast: now, label: f.label }); now = f.cast; return now; },
    reset(c) { past.length = 0; future.length = 0; now = c; return now; },
  };
}

// AC-6 roles: a role file (roles/<id>.json) names one part per slot under `set`; the creator lists every file it finds, sorted by `order`.
export const roleList = roles => Object.values(roles || {}).sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.id.localeCompare(b.id));
export const roleCast = role => ({ id: `role-${role.id}`, name: `${role.name} (role, ${role.era})`, ...clone(role.set) });

// AC-6 G4 hero overlays: roles/overlays/<hero>.json = a base role + the slots the hero replaces (`replace`), drops (`unset`), and the approved file's key order (`order`).
// overlayCast(roles, o) gives the hero's approved cast; JSON.stringify(cast, null, 1) equals the approved casts/<hero>.json parsed and printed the same way.
export const overlayList = overlays => Object.values(overlays || {}).sort((a, b) => a.id.localeCompare(b.id));
export function overlayCast(roles, o) {
  const role = roles[o.base]; if (!role) throw new Error(`overlay ${o.id}: no base role ${o.base}`);
  const flat = { id: o.id, name: o.name, ...clone(role.set), ...clone(o.replace || {}) };
  for (const k of o.unset || []) delete flat[k];
  const keys = [...(o.order || []).filter(k => k in flat), ...Object.keys(flat).filter(k => !(o.order || []).includes(k))];
  return Object.fromEntries(keys.map(k => [k, flat[k]]));
}

// ---- AC-7 creator layers C1-C28 (creator/layers.json): the options of every layer, read from its data source ----
// D = { STYLE (body, palette, look, wear, gait, skin, layering), EXPRESSIONS, IDX (parts, roles, overlays, acting, props, moves, casts) }
const ownSlots = p => Object.entries(p?.slots || {}).filter(([, v]) => typeof v === 'string' && !v.startsWith('='));
export const wornKinds = cast => KINDS.filter(k => cast[k]);
export function layerOptions(layer, D, cast) {
  const { STYLE, EXPRESSIONS, IDX } = D, byKind = partsByKind(IDX.parts);
  switch (layer.control) {
    case 'body': return archetypes(STYLE).map(a => ({ value: a, label: GLOSS[a] || a }));
    case 'part': return (byKind[layer.kind] || []).map(id => ({ value: id, label: id }));
    case 'expression': return EXPRESSIONS.rows.map(r => ({ value: r.code, label: r.name || r.key }));
    case 'skin': return Object.keys(STYLE.skin.kinds).map(k => ({ value: k, label: k }));
    case 'prop': return Object.entries(IDX.props).map(([id, p]) => ({ value: id, label: p.name }));
    case 'colours': return Object.keys(STYLE.palette.colors).sort().map(c => ({ value: c, label: c }));
    case 'material': return Object.keys(STYLE.look.ramps || {}).filter(k => k !== 'head').map(k => ({ value: k, label: k }));
    case 'wear': return Object.keys(STYLE.wear.states).map(s => ({ value: s, label: s }));
    case 'hide': return STYLE.layering.rules.map(r => ({ value: r.id, label: `${r.cover.slot} → ${r.hides}` }));
    case 'secondary': return cast ? secondaryKinds(IDX.parts, cast).map(k => ({ value: k, label: k })) : Object.entries(IDX.parts).filter(([, p]) => p.params?.secondary).map(([k]) => ({ value: k, label: k }));
    case 'moves': return IDX.moves.map(m => ({ value: `${m.role || '*'}:${m.id}`, label: m.label, has: m.has, clip: m.clip, role: m.role }));
    case 'gait': return Object.keys(STYLE.gait.styles).map(s => ({ value: s, label: s }));
    case 'acting': return IDX.acting.map(f => ({ value: f, label: f.replace(/^acting\/|\.json$/g, '') }));
    case 'roles': return roleList(IDX.roles).map(r => ({ value: r.id, label: r.label || r.id }));
    case 'overlays': return overlayList(IDX.overlays).map(o => ({ value: o.id, label: o.id }));
    case 'files': return Object.keys(IDX.casts).filter(k => k.startsWith('creator/')).map(k => ({ value: k, label: k }));
    default: throw new Error(`layer ${layer.id}: no control "${layer.control}"`);
  }
}
export const secondaryKinds = (parts, cast) => wornKinds(cast).filter(k => parts[partKey(k, cast[k].part)]?.params?.secondary);
const withParams = (cast, kind, patch) => { const ref = cast[kind]; const params = { ...(ref.params || {}), ...patch }; for (const [k, v] of Object.entries(patch)) if (v === undefined) delete params[k];
  const { params: _, ...rest } = ref; return ordered(cast, kind, Object.keys(params).length ? { ...rest, params } : rest); };
export function setMaterial(look, cast, kind, ramp) {
  if (!cast[kind]) return { cast, blocked: `${kind} is not worn` };
  if (ramp && !(ramp in (look.ramps || {}))) return { cast, blocked: `style/look.json has no ramp "${ramp}"` };
  return { cast: withParams(cast, kind, { material: ramp || undefined }), blocked: null };
}
export function setSecondary(parts, cast, kind, on) {
  if (!secondaryKinds(parts, cast).includes(kind)) return { cast, blocked: `${kind} has no params.secondary` };
  return { cast: withParams(cast, kind, { secondary: on ? undefined : null }), blocked: null };
}
export function setWear(wear, cast, state, amount) {
  if (state && !(state in wear.states)) return { cast, blocked: `style/wear.json has no state "${state}"` };
  if (!state) return { cast: ordered(cast, 'wear', undefined), blocked: null };
  const a = amount ?? cast.wear?.amount ?? 1;
  return { cast: ordered(cast, 'wear', { state, ...(a !== 1 ? { amount: Math.min(2, Math.max(0, +a)) } : {}) }), blocked: null };
}
export function setGait(gait, cast, style) {
  if (style && !(style in gait.styles)) return { cast, blocked: `style/gait.json has no style "${style}"` };
  return { cast: ordered(cast, 'gait', style || undefined), blocked: null };
}
// a skin mark goes to a spot on the open cheeks and chin, one spot per kind in the order of style/skin.json
export const skinSpot = (skin, kind) => { const i = Object.keys(skin.kinds).indexOf(kind); return [[0.72, 0.38], [0.3, 0.42], [0.5, 0.22], [0.28, 0.3]][i % 4]; };
export function toggleSkin(skin, cast, kind) {
  if (!(kind in skin.kinds)) return { cast, blocked: `style/skin.json has no kind "${kind}"` };
  const marks = (cast.skin || []).filter(m => m.kind !== kind);
  if (marks.length === (cast.skin || []).length) marks.push({ kind, at: skinSpot(skin, kind) });
  return { cast: ordered(cast, 'skin', marks.length ? marks : undefined), blocked: null };
}
// the hide rules a preview switches off (C17): a copy of style/layering.json without them; the file itself is never changed
export const layeringWithout = (table, off) => off?.length ? { ...table, rules: table.rules.filter(r => !off.includes(r.id)) } : table;
