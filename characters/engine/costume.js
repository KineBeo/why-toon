export const COSTUME_KINDS = ['hair', 'face', 'shirt', 'pants', 'belt', 'limbs', 'hands', 'feet', 'headwear', 'outerwear', 'accessory'];
export const PIECE_KINDS = ['headwear', 'outerwear', 'accessory'];
export const partKey = (kind, id) => `${kind}/${id}`;
export const partFile = (kind, id) => `parts/${kind}/${id}.json`;

export function castRefs(cast) {
  return COSTUME_KINDS.filter(kind => cast[kind]).map(kind => ({ kind, id: cast[kind].part, slots: cast[kind].slots || {}, params: cast[kind].params || {}, sizes: cast[kind].sizes || {} }));
}

export const sizeValues = sizes => Object.fromEntries(Object.entries(sizes).map(([k, v]) => [k, v.value]));

const slotNames = v => (Array.isArray(v) ? v : [v]);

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
    const slots = slotsOf(part, ref, defaults);
    for (const [name, v] of Object.entries(ref.sizes)) {
      const size = (part.sizes || {})[name];
      if (!size) out.push(`cast.${ref.kind}.sizes.${name}: part "${ref.id}" has no size "${name}"`);
      else if (v < size.range[0] || v > size.range[1]) out.push(`cast.${ref.kind}.sizes.${name} = ${v} is outside the range [${size.range.join(', ')}] of part "${ref.id}"`);
    }
    for (const [slot, v] of Object.entries(ref.slots)) if (!(slot in part.slots)) out.push(`cast.${ref.kind}.slots.${slot}: part "${ref.id}" has no slot "${slot}"`);
    for (const slot of Object.keys(defaults.slots[ref.kind] || {})) if (!(slot in part.slots)) out.push(`archetype default ${ref.kind}.${slot}: part "${ref.id}" has no slot "${slot}"`);
    for (const [slot, v] of Object.entries(slots)) for (const name of slotNames(v)) if (!(name in palette.colors)) out.push(`cast.${ref.kind}.${slot}: palette has no colour "${name}"`);
  }
  return out;
}

export function resolveCostume(palette, parts, cast, defaults = archetypeDefaults(null)) {
  const found = costumeFindings(palette, parts, cast, defaults);
  if (found.length) throw new Error(found[0]);
  const hex = v => (Array.isArray(v) ? v.map(hex) : palette.colors[v].value);
  const entries = {}, origin = {};
  for (const ref of castRefs(cast)) {
    const part = parts[partKey(ref.kind, ref.id)], slots = slotsOf(part, ref, defaults);
    entries[ref.kind] = { builder: part.builder, socket: part.socket, ...(part.sizes ? { sizes: { ...sizeValues(part.sizes), ...ref.sizes } } : {}), ...part.params, ...ref.params, ...Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, hex(v)])) };
    origin[ref.kind] = { part: ref.id, slots: Object.fromEntries(Object.keys(slots).map(k => [k, k in ref.slots ? `cast:${cast.id}` : defaults.origin[`${ref.kind}.${k}`] ?? `part:${ref.id}`])) };
  }
  const faceShape = faceShapeOf(cast, defaults);
  origin.faceShape = { name: faceShape, from: cast.face.shape ? `cast:${cast.id}` : defaults.faceShapeOrigin };
  const strip = (e, drop = []) => { const o = { ...e }; for (const k of ['builder', 'socket', ...drop]) delete o[k]; return o; };
  const look = {
    hair: { kind: entries.hair.builder, ...strip(entries.hair) },
    skin: entries.face.skin, faceDir: entries.face.decals, faceShape, defaultFace: entries.face.defaultFace,
    shirt: strip(entries.shirt), pants: strip(entries.pants), belt: entries.belt ? strip(entries.belt) : null,
    limbs: entries.limbs.color, hands: strip(entries.hands), feet: { kind: entries.feet.builder, ...strip(entries.feet) },
    pieces: PIECE_KINDS.filter(k => entries[k]).map(k => ({ kind: entries[k].builder, ...strip(entries[k]) })),
  };
  return { look, origin };
}
