const typeOf = v => v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v;
const isType = (v, t) => t === 'number' ? typeof v === 'number' && Number.isFinite(v) : t === 'integer' ? Number.isInteger(v) : typeOf(v) === t;

export function validate(schema, value, at = '$') {
  const out = [];
  const bad = (kind, msg) => out.push({ kind, at, msg });
  if (schema.oneOf) {
    const tries = schema.oneOf.map(s => validate(s, value, at));
    if (tries.some(t => !t.length)) return out;
    const best = tries.reduce((a, b) => (a.length <= b.length ? a : b));
    return best.length ? best : [{ kind: 'type', at, msg: 'matches no alternative' }];
  }
  if (schema.type) {
    const types = [].concat(schema.type);
    if (!types.some(t => isType(value, t))) { bad('type', `expected ${types.join('|')}, got ${typeOf(value)}`); return out; }
  }
  if (schema.enum && !schema.enum.includes(value)) bad('enum', `"${value}" is not one of ${schema.enum.join(', ')}`);
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) bad('range', `${value} < ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) bad('range', `${value} > ${schema.maximum}`);
  }
  if (typeof value === 'string' && schema.pattern && !new RegExp(schema.pattern).test(value)) bad('pattern', `"${value}" does not match ${schema.pattern}`);
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) bad('range', `${value.length} items < ${schema.minItems}`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) bad('range', `${value.length} items > ${schema.maxItems}`);
    if (schema.prefixItems) {
      value.forEach((v, i) => { const s = schema.prefixItems[i] || schema.items; if (s) out.push(...validate(s, v, `${at}[${i}]`)); else bad('unknown', `unexpected item ${i}`); });
    } else if (schema.items) value.forEach((v, i) => out.push(...validate(schema.items, v, `${at}[${i}]`)));
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const k of schema.required || []) if (!(k in value)) out.push({ kind: 'required', at: `${at}.${k}`, msg: `missing "${k}"` });
    for (const [k, v] of Object.entries(value)) {
      const s = schema.properties?.[k] ?? schema.patternProperties?.find?.(p => new RegExp(p.pattern).test(k))?.schema ?? (schema.additionalProperties && typeof schema.additionalProperties === 'object' ? schema.additionalProperties : null);
      if (s) out.push(...validate(s, v, `${at}.${k}`));
      else if (schema.additionalProperties === false || (schema.properties && schema.additionalProperties === undefined && schema.closed)) out.push({ kind: 'unknown', at: `${at}.${k}`, msg: `unknown field "${k}"` });
    }
  }
  return out;
}
