import fs from 'fs';
import path from 'path';
import { GATE_DIR, readJson } from './specs.mjs';
import { scan } from './literals.mjs';

const leaves = (o, out = []) => {
  if (Array.isArray(o)) o.forEach(v => leaves(v, out));
  else if (o && typeof o === 'object') Object.values(o).forEach(v => leaves(v, out));
  else if (o !== null && o !== undefined) out.push(o);
  return out;
};
const keysDeep = (o, out = []) => {
  if (Array.isArray(o)) o.forEach(v => keysDeep(v, out));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { out.push(k); keysDeep(v, out); }
  return out;
};
const sig = n => String(Math.abs(n)).replace(/^0\.0*|\./g, '').replace(/^0+/, '').length;

export function specStyleRuleKeys(S, T) {
  const rules = new Set(T.lint.styleRuleKeys), found = [];
  for (const [label, o] of [['cast', S.cast], ['acting', S.acting], ['prop', S.prop]]) for (const k of keysDeep(o)) if (rules.has(k)) found.push(`${label}: key "${k}" is a style rule; it belongs in thresholds.json`);
  return found;
}

const vocabulary = () => {
  const words = new Set();
  for (const f of fs.readdirSync(path.join(GATE_DIR, '..', 'style', 'schemas'))) JSON.stringify(JSON.parse(fs.readFileSync(path.join(GATE_DIR, '..', 'style', 'schemas', f), 'utf8')), (k, v) => { if (k === 'enum') v.forEach(w => words.add(String(w).toLowerCase())); return v; });
  return words;
};

export function engineHardcode(root, S, T, extraSpecs = []) {
  const vocab = vocabulary();
  const values = [...leaves(S.cast), ...leaves(S.prop), ...Object.keys(S.prop.sockets), ...Object.keys(S.prop.derivedSockets || {}), ...extraSpecs.flatMap(s => leaves(s))];
  const strings = new Set(values.filter(v => typeof v === 'string' && v.length >= 4 && !/^[a-z]+$/.test(v) && !vocab.has(v.toLowerCase())).map(v => v.toLowerCase()));
  const numbers = new Set(values.filter(v => typeof v === 'number' && sig(v) >= 3).map(v => String(v)));
  const rules = literalRules();
  const found = [];
  for (const rel of rules.engineFiles) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    for (const h of src.match(/#[0-9a-fA-F]{6}\b/g) || []) found.push(`${rel}: colour literal ${h} lives in a cast spec, not in engine code`);
    for (const s of strings) if (src.toLowerCase().includes(`'${s}'`) || src.toLowerCase().includes(`"${s}"`)) found.push(`${rel}: spec value "${s}" is written in engine code`);
    for (const n of numbers) if (new RegExp(`(?<![\\w.])${n.replace('.', '\\.')}(?![\\w.])`).test(src)) found.push(`${rel}: spec number ${n} is written in engine code`);
  }
  return found;
}

export const literalRules = () => readJson(path.join(GATE_DIR, 'literal-rules.json'));

export function literalFindings(root) {
  const rules = literalRules(), engine = new Set(rules.engineFiles);
  return scan(root, rules).filter(l => l.cls !== 'MATH' && l.cls !== 'GEOMETRY' && (engine.has(l.file) || !l.declared)).map(l => `${l.file}:${l.line} ${l.cls} literal ${l.value} in ${l.fn}: ${l.expr.slice(0, 60)}`);
}

export function thresholdSources(T) {
  const found = [];
  for (const [k, v] of Object.entries(T)) {
    if (k.startsWith('_')) continue;
    if (!v || typeof v.src !== 'string' || v.src.trim().length < T.lint.minSrcChars) found.push(`thresholds.${k}: no src that says where it was measured`);
    else if (typeof v.guards !== 'string' || !v.guards.trim()) found.push(`thresholds.${k}: no guards that names the style parameter it protects`);
  }
  return found;
}

export function l1Rows(root, S, T) {
  const rows = [
    ['no style-rule number in cast, acting or props', specStyleRuleKeys(S, T)],
    ['no character-specific value in engine code', [...engineHardcode(root, S, T), ...literalFindings(root)]],
    ['every threshold carries a src', thresholdSources(T)],
  ];
  return rows.map(([name, found]) => ({ layer: 'L1', check: name, value: found.length, bar: '0', pass: found.length === 0, detail: found.slice(0, 3).join('; ') }));
}
