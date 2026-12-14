export const COSTUME_KINDS = ['hair', 'face', 'shirt', 'pants', 'belt', 'limbs', 'hands', 'feet', 'headwear', 'outerwear', 'accessory', 'eyewear', 'facialhair'];
export const PIECE_KINDS = ['headwear', 'outerwear', 'accessory', 'eyewear', 'facialhair'];
export const partKey = (kind, id) => `${kind}/${id}`;
export const partFile = (kind, id) => `parts/${kind}/${id}.json`;

export function castRefs(cast) {
  return COSTUME_KINDS.filter(kind => cast[kind]).map(kind => ({ kind, id: cast[kind].part, slots: cast[kind].slots || {}, params: cast[kind].params || {}, sizes: cast[kind].sizes || {} }));
}

export const sizeValues = sizes => Object.fromEntries(Object.entries(sizes).map(([k, v]) => [k, v.value]));

const ALIAS = '=';
const isAlias = v => typeof v === 'string' && v.startsWith(ALIAS);
const slotNames = v => (Array.isArray(v) ? v : [v]).filter(x => !isAlias(x));

export function archetypeDefaults(body) {
  const slots = {}, origin = {};
  if (!body) return { slots, origin, faceShape: undefined, faceShapeOrigin: undefined };
  for (const [kind, bySlot] of Object.entries(body.params.partSlots || {})) for (const [slot, name] of Object.entries(bySlot)) {
    (slots[kind] ||= {})[slot] = name;
    origin[`${kind}.${slot}`] = `archetype:${body.origin[`partSlots.${kind}.${slot}`].value}`;
  }
  return { slots, origin, faceShape: body.params.faceShape, faceShapeOrigin: `archetype:${body.origin.faceShape.value}` };
}

export const faceShapeOf = (cast, defaults) => cast.face.shape ?? defaults.faceShape;

const slotsOf = (part, ref, defaults) => ({ ...part.slots, ...defaults.slots[ref.kind], ...ref.slots });

export function costumeFindings(palette, parts, cast, defaults = archetypeDefaults(null)) {
  const out = [];
  for (const ref of castRefs(cast)) {
    const part = parts[partKey(ref.kind, ref.id)];
    if (!part) { out.push(`cast.${ref.kind} names part "${ref.id}" that does not exist (${partFile(ref.kind, ref.id)})`); continue; }
    if (part.kind !== ref.kind) out.push(`cast.${ref.kind} names part "${ref.id}" that is a ${part.kind} part, not a ${ref.kind} part`);
    const slots = slotsOf(part, ref, defaults);
    for (const [name, v] of Object.entries(ref.sizes)) {
      const size = (part.sizes || {})[name];
      if (!size) out.push(`cast.${ref.kind}.sizes.${name}: part "${ref.id}" has no size "${name}"`);
      else if (v < size.range[0] || v > size.range[1]) out.push(`cast.${ref.kind}.sizes.${name} = ${v} is outside the range [${size.range.join(', ')}] of part "${ref.id}"`);
    }
    for (const [slot, v] of Object.entries(ref.slots)) if (!(slot in part.slots)) out.push(`cast.${ref.kind}.slots.${slot}: part "${ref.id}" has no slot "${slot}"`);
    for (const slot of Object.keys(defaults.slots[ref.kind] || {})) if (!(slot in part.slots)) out.push(`archetype default ${ref.kind}.${slot}: part "${ref.id}" has no slot "${slot}"`);
    for (const [slot, v] of Object.entries(slots)) if (isAlias(v) && !(v.slice(ALIAS.length) in slots)) out.push(`cast.${ref.kind}.${slot}: alias "${v}" names no slot of part "${ref.id}"`);
    for (const [slot, v] of Object.entries(slots)) for (const name of slotNames(v)) if (!(name in palette.colors)) out.push(`cast.${ref.kind}.${slot}: palette has no colour "${name}"`);
  }
  return out;
}

// AC-6 G9 head and face layering: style/layering.json says which slot covers which region and what it does to the slot under it.
// how "press": the covered slot (hair) lies flat on the scalp from the crown pole to the cover's line (look.hairPress, degrees);
// the line is the cover part's own size (line.size), else line.byPart, else line.byBuilder; crownFit.byPart grows that part's crown so it covers the head top (no bare scalp where hair was). how "hide": the covered slot is dropped.
// Cast ids in table.keep (approved casts that must not change) are left as they are. Part ids and builders live only in the table.
export function layerLook(table, entries, partOf, castId) {
  const out = { hairPress: null, hidden: [], sizes: {} };
  if (!table || (table.keep || []).includes(castId)) return out;
  // AC-7 v6 hat chop (table.hatChop, only for a headwear whose params.hatChop is true): the cut is the hat's own rim plane (style/layering.json hatChop); the press rule is skipped
  const chopSpec = entries.headwear?.hatChop && entries.hair ? table.hatChop?.builders?.[entries.headwear.builder] : null;
  if (chopSpec) {
    const Z = chopSpec.from ? entries.headwear[chopSpec.from] : entries.headwear.sizes, tilt = Z[chopSpec.tilt], c = Math.cos(tilt), s = Math.sin(tilt);
    const low = Object.entries(chopSpec.low).reduce((sum, [k, w]) => sum + w * Z[k], 0);
    out.hatLine = { c, s, k: low + Z[chopSpec.y] * c + (Z[chopSpec.z] ?? 0) * s, steps: table.hatChop.solveSteps, reachDeg: table.hatChop.reachDeg };
  }
  for (const rule of table.rules || []) {
    const by = entries[rule.cover.slot];
    if (!by || !entries[rule.hides] || (rule.cover.builder && by.builder !== rule.cover.builder)) continue;
    if (rule.how === 'hide') out.hidden.push(rule.hides);
    if (rule.how === 'press' && rule.hides === 'hair' && !chopSpec) {
      const L = rule.line, deg = L.byPart?.[partOf[rule.cover.slot]] ?? (L.size && by.sizes?.[L.size] !== undefined && !(L.ignoreAbove !== undefined && by.sizes[L.size] >= L.ignoreAbove) ? by.sizes[L.size] : undefined) ?? L.byBuilder?.[by.builder];
      const fit = rule.crownFit?.byPart?.[partOf[rule.cover.slot]];
      if (typeof deg === 'number' && fit) out.sizes[rule.cover.slot] = { ...out.sizes[rule.cover.slot], ...fit };
      if (typeof deg === 'number') out.hairPress = { lineDeg: Math.min(out.hairPress?.lineDeg ?? Infinity, deg), rampDeg: rule.rampDeg, radius: rule.radius };
    }
  }
  return out;
}

export function resolveCostume(palette, parts, cast, defaults = archetypeDefaults(null), layering = null) {
  const found = costumeFindings(palette, parts, cast, defaults);
  if (found.length) throw new Error(found[0]);
  const hex = v => (Array.isArray(v) ? v.map(hex) : palette.colors[v].value);
  const followed = slots => Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, isAlias(v) ? slots[v.slice(ALIAS.length)] : v]));
  const entries = {}, origin = {};
  for (const ref of castRefs(cast)) {
    const part = parts[partKey(ref.kind, ref.id)], slots = slotsOf(part, ref, defaults);
    entries[ref.kind] = { builder: part.builder, socket: part.socket, ...(part.sizes ? { sizes: { ...sizeValues(part.sizes), ...ref.sizes } } : {}), ...part.params, ...ref.params, ...Object.fromEntries(Object.entries(followed(slots)).map(([k, v]) => [k, hex(v)])) };
    origin[ref.kind] = { part: ref.id, slots: Object.fromEntries(Object.keys(slots).map(k => [k, k in ref.slots ? `cast:${cast.id}` : defaults.origin[`${ref.kind}.${k}`] ?? `part:${ref.id}`])) };
  }
  const layer = layerLook(layering, entries, Object.fromEntries(castRefs(cast).map(r => [r.kind, r.id])), cast.id);
  for (const [k, z] of Object.entries(layer.sizes)) if (entries[k]) entries[k].sizes = { ...entries[k].sizes, ...z };
  for (const k of layer.hidden) { delete entries[k]; origin[k] = { ...origin[k], hiddenBy: 'style/layering.json' }; }
  const faceShape = faceShapeOf(cast, defaults);
  origin.faceShape = { name: faceShape, from: cast.face.shape ? `cast:${cast.id}` : defaults.faceShapeOrigin };
  const strip = (e, drop = []) => { const o = { ...e }; for (const k of ['builder', 'socket', ...drop]) delete o[k]; return o; };
  const look = {
    hair: { kind: entries.hair.builder, ...strip(entries.hair) },
    skin: entries.face.skin, faceDir: entries.face.decals, faceShape, defaultFace: entries.face.defaultFace,
    shirt: strip(entries.shirt), pants: strip(entries.pants), belt: entries.belt ? strip(entries.belt) : null,
    limbs: entries.limbs.color, legs: entries.limbs.legs, hands: strip(entries.hands), feet: { kind: entries.feet.builder, ...strip(entries.feet) },
    pieces: PIECE_KINDS.filter(k => entries[k]).map(k => ({ kind: entries[k].builder, ...strip(entries[k]) })),
    ...(layer.hairPress ? { hairPress: layer.hairPress } : {}),
    ...(layer.hatLine ? { hatLine: layer.hatLine } : {}),
  };
  return { look, origin };
}
