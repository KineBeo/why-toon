const isObject = o => o !== null && typeof o === 'object' && !Array.isArray(o);
export const isLeaf = o => isObject(o) && ('value' in o || 'mul' in o || ('src' in o && 'range' in o));

export function chainOf(table, name, what) {
  const chain = [], seen = new Set();
  for (let id = name; id !== undefined; id = table[id].extends) {
    if (!(id in table)) throw new Error(`${what} "${id}" does not exist`);
    if (seen.has(id)) throw new Error(`${what} chain loops: ${[...chain, id].join(' -> ')}`);
    seen.add(id); chain.unshift(id);
  }
  return chain;
}

export const archetypeChain = (body, name) => chainOf(body.archetypes, name, 'archetype');

function mergeLeaf(base, over) {
  const out = { ...(base || {}), ...over };
  delete out.mul;
  if ('mul' in over) out.value = base.value * over.mul;
  return out;
}

function mergeTree(base, over, layer, pathKey, origin) {
  if (!isObject(over)) return base;
  if (isLeaf(over)) {
    const merged = mergeLeaf(isLeaf(base) ? base : null, over);
    const was = origin[pathKey] || {};
    origin[pathKey] = { value: ('value' in over || 'mul' in over) ? layer : was.value, range: 'range' in over ? layer : was.range, src: 'src' in over ? layer : was.src };
    return merged;
  }
  const out = isObject(base) && !isLeaf(base) ? { ...base } : {};
  for (const [k, v] of Object.entries(over)) if (k !== 'extends' && k !== 'src' && k !== 'measured') out[k] = mergeTree(out[k], v, layer, pathKey ? `${pathKey}.${k}` : k, origin);
  return out;
}

const valuesOf = t => isLeaf(t) ? t.value : isObject(t) ? Object.fromEntries(Object.entries(t).map(([k, v]) => [k, valuesOf(v)])) : t;

export function resolveLayers(layers) {
  const origin = {};
  let tree = {};
  for (const [name, layer] of layers) tree = mergeTree(tree, layer, name, '', origin);
  return { tree, params: valuesOf(tree), origin };
}

export function resolveBody(style, cast) {
  const chain = archetypeChain(style.body, cast.archetype);
  const layers = chain.map(id => [id, style.body.archetypes[id]]);
  const castLayer = { scales: Object.fromEntries(Object.entries(cast.body || {}).map(([k, v]) => [k, { value: v }])), proportions: Object.fromEntries(Object.entries(cast.proportions || {}).map(([k, v]) => [k, { value: v }])) };
  const r = resolveLayers([...layers, [`cast:${cast.id}`, castLayer]]);
  return { params: r.params, tree: r.tree, origin: r.origin, chain, archetype: cast.archetype };
}

export function resolveLook(style, cast) {
  const r = resolveLayers([['style', style.look], [`cast:${cast.id}`, cast.look || {}]]);
  return { params: r.params, tree: r.tree, origin: r.origin };
}

export function resolveFaceShape(style, name) {
  const chain = chainOf(style.face.shapes, name, 'face shape');
  const r = resolveLayers(chain.map(id => [id, style.face.shapes[id]]));
  return { params: r.params.params, tree: r.tree, origin: r.origin, chain };
}

export function resolveRules(style, name) {
  const r = resolveLayers([['style', style[name]]]);
  return { params: r.params, tree: r.tree, origin: r.origin };
}

export function rangeFindings(resolved) {
  const out = [];
  const walk = (t, path) => {
    if (isLeaf(t)) {
      const v = t.value, r = t.range;
      if (typeof v === 'number' && Array.isArray(r) && r.length === 2 && typeof r[0] === 'number' && (v < r[0] || v > r[1])) out.push({ path, value: v, range: r, origin: resolved.origin[path] });
    } else if (isObject(t)) for (const [k, v] of Object.entries(t)) walk(v, path ? `${path}.${k}` : k);
  };
  walk(resolved.tree, '');
  return out;
}

export function scaleCorners(style, cast) {
  const base = resolveBody(style, cast), names = Object.keys(base.tree.scales);
  const out = [];
  for (let mask = 0; mask < 2 ** names.length; mask++) {
    const body = Object.fromEntries(names.map((n, i) => [n, base.tree.scales[n].range[(mask >> i) & 1]]));
    out.push({ label: names.map((n, i) => `${n}=${body[n]}`).join(' '), params: resolveBody(style, { ...cast, id: `${cast.id}-corner${mask}`, body }).params });
  }
  return out;
}

export function archetypeBase(style, cast) {
  return resolveBody(style, { id: `${cast.archetype}-base`, archetype: cast.archetype, body: {}, proportions: {} }).params;
}
