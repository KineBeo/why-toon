import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import * as acorn from '../vendor/acorn.mjs';

const FORMAT_METHODS = new Set(['toFixed', 'toExponential', 'padEnd', 'padStart', 'slice', 'substring', 'splice']);

function walk(node, fn, anc = []) {
  fn(node, anc);
  for (const k of Object.keys(node)) {
    const v = node[k];
    if (v && typeof v.type === 'string') walk(v, fn, [...anc, node]);
    else if (Array.isArray(v)) for (const c of v) if (c && typeof c.type === 'string') walk(c, fn, [...anc, node]);
  }
}

function tableName(anc) {
  for (const a of anc) {
    if (/Function/.test(a.type)) return null;
    if (a.type === 'VariableDeclarator' && a.id.type === 'Identifier') return a.id.name;
  }
  return null;
}

function functionName(anc) {
  for (let i = anc.length - 1; i >= 0; i--) {
    const a = anc[i];
    if (!/Function/.test(a.type)) continue;
    const holder = anc[i - 1];
    const name = a.id?.name || (holder?.type === 'VariableDeclarator' && holder.init === a ? holder.id.name : null) || (holder?.type === 'Property' && holder.value === a ? holder.key.name ?? holder.key.value : null);
    if (name) return name;
  }
  return anc.some(a => /Function/.test(a.type)) ? '(anonymous)' : '(module)';
}

export function jsLiterals(rel, src) {
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
  const out = [];
  walk(ast, (n, anc) => {
    if (n.type !== 'Literal' || typeof n.value !== 'number') return;
    const parent = anc[anc.length - 1];
    const neg = parent && parent.type === 'UnaryExpression' && parent.operator === '-' && parent.argument === n;
    const node = neg ? parent : n, value = neg ? -n.value : n.value, outer = anc[anc.length - (neg ? 2 : 1)];
    const stmt = [...anc].reverse().find(a => /Statement|Declaration$/.test(a.type) || a.type === 'Property' || a.type === 'VariableDeclarator') || ast;
    const fnName = functionName(anc);
    let context = 'expr';
    if (outer?.type === 'MemberExpression' && outer.computed && outer.property === node) context = 'index';
    const callee = outer?.type === 'CallExpression' && outer.callee.type === 'MemberExpression' ? outer.callee : null;
    if (callee && FORMAT_METHODS.has(callee.property.name)) context = callee.property.name;
    if (callee && callee.object.name === 'process' && callee.property.name === 'exit') context = 'exit';
    if (outer?.type === 'Property' && outer.key.name === 'ecmaVersion') context = 'ecmaVersion';
    const key = outer?.type === 'Property' ? (outer.key.name ?? outer.key.value) : outer?.type === 'VariableDeclarator' ? outer.id.name : outer?.type === 'AssignmentExpression' && outer.left.type === 'MemberExpression' ? outer.left.property.name : null;
    out.push({ file: rel, line: n.loc.start.line, value, key, fn: fnName, table: tableName(anc), context, expr: src.slice(stmt.start, Math.min(stmt.end, stmt.start + 160)).replace(/\s+/g, ' ') });
  });
  return out;
}

const PY_SCANNER = `
import ast, json, sys
src = open(sys.argv[1]).read(); tree = ast.parse(src); lines = src.splitlines(); out = []
def walk(n, parents):
    if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)) and not isinstance(n.value, bool):
        v = n.value; par = parents[-1] if parents else None
        if isinstance(par, ast.UnaryOp) and isinstance(par.op, ast.USub): v = -v; par = parents[-2] if len(parents) > 1 else None
        fn = next((p.name for p in reversed(parents) if isinstance(p, ast.FunctionDef)), '(module)')
        table = None
        for p in parents:
            if isinstance(p, ast.FunctionDef): break
            if isinstance(p, ast.Assign) and isinstance(p.targets[0], ast.Name): table = p.targets[0].id; break
        out.append(dict(line=n.lineno, value=v, fn=fn, table=table, context='index' if isinstance(par, ast.Subscript) else 'expr', expr=lines[n.lineno - 1].strip()[:160]))
    for c in ast.iter_child_nodes(n): walk(c, parents + [n])
walk(tree, [])
print(json.dumps(out))`;

export function pyLiterals(root, rel) {
  return JSON.parse(execFileSync('python3', ['-I', '-c', PY_SCANNER, path.join(root, rel)], { encoding: 'utf8' })).map(o => ({ file: rel, key: null, ...o }));
}

export function classify(l, rules, overrides = rules.overrides) {
  const ov = overrides.find(o => o.file === l.file && ((o.fn === undefined && !o.fns) || o.fn === l.fn || (o.fns || []).includes(l.fn)) && (o.table === undefined || o.table === l.table) && (o.key === undefined || o.key === l.key) && (o.value === undefined || o.value === l.value));
  const isMath = rules.mathContexts.includes(l.context) || rules.mathValues.includes(l.value);
  if (ov && ov.class === 'DATA' && isMath) return { cls: 'MATH', why: 'unit or identity constant' };
  if (ov) return { cls: ov.class, why: ov.why, declared: true };
  if (rules.geometryModules[l.file]) return { cls: 'GEOMETRY', why: rules.geometryModules[l.file] };
  if (rules.mathContexts.includes(l.context)) return { cls: 'MATH', why: `context ${l.context}` };
  if (rules.mathValues.includes(l.value)) return { cls: 'MATH', why: 'unit or identity constant' };
  return { cls: 'RULE', why: 'a number that is not a unit constant' };
}

export function scan(root, rules, overrides) {
  const all = [];
  for (const rel of rules.scope.js) if (fs.existsSync(path.join(root, rel))) all.push(...jsLiterals(rel, fs.readFileSync(path.join(root, rel), 'utf8')));
  for (const rel of rules.scope.py) if (fs.existsSync(path.join(root, rel))) all.push(...pyLiterals(root, rel));
  return all.map(l => ({ ...l, ...classify(l, rules, overrides) }));
}
