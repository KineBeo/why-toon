// Minimal JSON Schema subset (type, enum, const, required, properties, additionalProperties,
// items, minItems, minLength, pattern, if/then, allOf, anyOf). No dependencies, so the codebase-shape
// layer of the pyramid runs before anything else is installed.
import fs from 'node:fs';
import path from 'node:path';

const typeOf = v => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
const typeOk = (want, v) => [].concat(want).some(t => t === typeOf(v) || (t === 'number' && typeof v === 'number'));

export function validate(schema, data, at = '$', out = []) {
  if (schema.type && !typeOk(schema.type, data)) { out.push(`${at}: type ${typeOf(data)}, want ${schema.type}`); return out; }
  if (schema.enum && !schema.enum.includes(data)) out.push(`${at}: ${JSON.stringify(data)} not in enum`);
  if ('const' in schema && data !== schema.const) out.push(`${at}: not ${JSON.stringify(schema.const)}`);
  if (typeof data === 'string') {
    if (schema.minLength && data.length < schema.minLength) out.push(`${at}: shorter than ${schema.minLength}`);
    if (schema.pattern && !new RegExp(schema.pattern).test(data)) out.push(`${at}: does not match ${schema.pattern}`);
  }
  if (Array.isArray(data)) {
    if (schema.minItems && data.length < schema.minItems) out.push(`${at}: fewer than ${schema.minItems} items`);
    if (schema.items) data.forEach((v, i) => validate(schema.items, v, `${at}[${i}]`, out));
  }
  if (typeOf(data) === 'object') {
    for (const k of schema.required || []) if (!(k in data)) out.push(`${at}: missing ${k}`);
    for (const [k, v] of Object.entries(data)) {
      if (schema.properties && schema.properties[k]) validate(schema.properties[k], v, `${at}.${k}`, out);
      else if (schema.additionalProperties === false) out.push(`${at}: unknown key ${k}`);
      else if (typeof schema.additionalProperties === 'object') validate(schema.additionalProperties, v, `${at}.${k}`, out);
    }
  }
  if (schema.if && validate(schema.if, data, at, []).length === 0 && schema.then) validate(schema.then, data, at, out);
  for (const s of schema.allOf || []) validate(s, data, at, out);
  if (schema.anyOf && !schema.anyOf.some(s => validate(s, data, at, []).length === 0)) out.push(`${at}: matches none of anyOf`);
  return out;
}

// Schemas in <core>/schemas name the files they govern in "x-files" (paths relative to the film or core root).
export function schemasFor(coreDir, rel) {
  const dir = path.join(coreDir, 'schemas');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(n => n.endsWith('.schema.json'))
    .map(n => ({ name: n, schema: JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')) }))
    .filter(s => (s.schema['x-files'] || []).includes(rel));
}
