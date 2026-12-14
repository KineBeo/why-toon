"""Check style/expressions.json against style/schemas/style-expressions.schema.json and faces.py.
  .venv/bin/python <characters>/faces/src/check_expressions.py            check the real file (exit 1 on any finding)
  .venv/bin/python <characters>/faces/src/check_expressions.py --file X   check another file
  .venv/bin/python <characters>/faces/src/check_expressions.py --mutants  run the built-in bad rows: every one must FAIL
Checks: schema (kind known, every number inside its range, no unknown field), the schema's own numbers all carry a unit and
a range, the kinds in the schema equal the kinds faces.py can draw, codes and keys are unique, a code is never reused for a
different key (manifest), and the file draws (every row, every shape, normal and blink)."""
import copy, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import faces as F

STYLE = os.path.join(HERE, '..', '..', 'style')
SCHEMA = json.load(open(os.path.join(STYLE, 'schemas', 'style-expressions.schema.json')))
DEFS = SCHEMA['definitions']
TYPES = {'object': dict, 'array': list, 'string': str, 'boolean': bool}


def is_type(v, t):
    if t == 'number': return isinstance(v, (int, float)) and not isinstance(v, bool)
    return isinstance(v, TYPES[t])


def validate(v, sch, path, out):
    if '$ref' in sch: sch = DEFS[sch['$ref'].split('/')[-1]]
    if 'oneOf' in sch:
        kinds = [b['properties']['kind']['const'] for b in sch['oneOf']]
        k = v.get('kind') if isinstance(v, dict) else None
        if k not in kinds: out.append(f'{path}: unknown kind {k!r} (known: {", ".join(kinds)})'); return
        return validate(v, sch['oneOf'][kinds.index(k)], path, out)
    if 'const' in sch:
        if v != sch['const']: out.append(f'{path}: {v!r} is not {sch["const"]!r}')
        return
    t = sch.get('type')
    if t and not is_type(v, t): out.append(f'{path}: expected {t}, got {type(v).__name__} {v!r}'); return
    if 'enum' in sch and v not in sch['enum']: out.append(f'{path}: {v!r} not in {sch["enum"]}')
    if t == 'number':
        if v < sch['minimum'] or v > sch['maximum']: out.append(f'{path}: {v} is outside its range [{sch["minimum"]}, {sch["maximum"]}] ({sch["unit"]})')
    if t == 'string':
        if 'pattern' in sch:
            import re
            if not re.search(sch['pattern'], v): out.append(f'{path}: {v!r} does not match {sch["pattern"]}')
        if len(v) < sch.get('minLength', 0): out.append(f'{path}: too short')
    if t == 'array':
        if len(v) < sch.get('minItems', 0): out.append(f'{path}: needs at least {sch["minItems"]} item(s)')
        for i, x in enumerate(v): validate(x, sch['items'], f'{path}[{i}]', out)
    if t == 'object':
        for r in sch.get('required', []):
            if r not in v: out.append(f'{path}: missing "{r}"')
        for k, x in v.items():
            if k in sch.get('properties', {}): validate(x, sch['properties'][k], f'{path}.{k}', out)
            elif sch.get('additionalProperties') is False: out.append(f'{path}: unknown field "{k}"')


def schema_findings():
    out = []
    def walk(s, p):
        if isinstance(s, dict):
            if s.get('type') == 'number' and not all(k in s for k in ('unit', 'minimum', 'maximum')): out.append(f'schema {p}: a number needs unit, minimum and maximum')
            for k, x in s.items(): walk(x, f'{p}/{k}')
        elif isinstance(s, list):
            for i, x in enumerate(s): walk(x, f'{p}[{i}]')
    walk(SCHEMA, '#')
    for group, reg in (('eye', F.EYE_KINDS), ('brow', F.BROW_KINDS), ('mouth', F.MOUTH_KINDS), ('extra', F.EXTRA_KINDS)):
        sk = {b['properties']['kind']['const'] for b in DEFS[group]['oneOf']}
        if sk != set(reg): out.append(f'{group}: schema kinds {sorted(sk)} differ from faces.py kinds {sorted(reg)}')
    return out


def findings(doc):
    out = []
    validate(doc, SCHEMA, 'expressions', out)
    if out: return out
    rows = doc['rows']
    for key in ('code', 'key'):
        seen = {}
        for r in rows:
            if r[key] in seen: out.append(f'duplicate {key} {r[key]} (rows {seen[r[key]]} and {r["code"]})')
            seen[r[key]] = r['code']
    mf = os.path.join(HERE, '..', 'manifest.json')
    if os.path.exists(mf):
        old = {i['code']: i['key'] for i in json.load(open(mf))['items']}
        out += [f'{r["code"]} was key {old[r["code"]]!r} in the manifest, now {r["key"]!r}' for r in rows if r['code'] in old and old[r['code']] != r['key']]
    if out: return out
    shapes = json.load(open(F.SHAPE_FILE))['shapes']
    for shape in shapes:
        F.use_shape(shape)
        for r in rows:
            for blink in (False, True):
                try: svg = F.draw_row(r, blink)
                except Exception as e: out.append(f'{r["code"]} on {shape}{" (blink)" if blink else ""} does not draw: {type(e).__name__}: {e}')
                else:
                    if not svg.startswith('<svg') or 'nan' in svg.lower(): out.append(f'{r["code"]} on {shape} drew a broken SVG')
    F.use_shape('adult')
    return out


def mutants(doc):
    def mut(fn):
        d = copy.deepcopy(doc); fn(d['rows'][5]); return d
    return {
        'unknown eye kind': mut(lambda r: r['eyes'].update(kind='googly')),
        'unknown mouth kind': mut(lambda r: r['mouth'].update(kind='fangs')),
        'number out of range (brow dy -500)': mut(lambda r: r['brows']['perSide']['left'].update(dy=-500)),
        'number out of range (mouth w 9000)': mut(lambda r: r['mouth']['params'].update(w=9000)),
        'unknown param': mut(lambda r: r['mouth']['params'].update(wobble=3)),
        'wrong type (side 7)': mut(lambda r: r['mouth']['params'].update(side=7)),
        'duplicate code': mut(lambda r: r.update(code='R01')),
    }


if __name__ == '__main__':
    args = sys.argv[1:]
    path = args[args.index('--file') + 1] if '--file' in args else F.EXPRESSION_FILE
    doc = json.load(open(path))
    bad = schema_findings()
    if '--mutants' in args:
        survived = 0
        for name, d in mutants(json.load(open(F.EXPRESSION_FILE))).items():
            f = findings(d)
            print(('FAIL (caught)  ' if f else 'PASS (MISSED)  ') + name + (f'  -> {f[0]}' if f else ''))
            survived += not f
        print('mutants: %d caught, %d missed' % (len(mutants(doc)) - survived, survived))
        sys.exit(1 if survived or bad else 0)
    bad += findings(doc)
    for b in bad: print('FAIL', b)
    print(('FAIL' if bad else 'PASS') + f': {path} ({len(doc["rows"])} rows)')
    sys.exit(1 if bad else 0)
