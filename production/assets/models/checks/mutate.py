"""Write a mutant copy of an object (object.json + cage.json) from one entry of object.checks.mutants.
usage: python3 models/checks/mutate.py --object <object.json> --id <mutant id> --out <dir>
ops: drop.patches / drop.prims (by name) / drop.parts (every patch and prim of a part), move {knot: [dx, dy, dz]}, params {name: value}, scale [sx, sy, sz] on the whole object: every knot, every prim
(its centre "at" and its "half" sizes) and every cylinder centre in object.json (wheels move with the body; a radius stays,
since a stretched body keeps its tyres),
plain true (every patch recess removed and every part above the primary level dropped: a plain loft-like shell, no recess),
provenance {knot: entry} (the knot's provenance replaced, e.g. {"from": "plane_lift"} = a one-view knot; a "move" with it lifts the knot),
remove_lines true (check.sh scores this mutant with lines.json removed from a copy of the photo folder).
Writes object.json with "mutant_of" = the mutant id."""
import sys, json, os

a = dict(zip(sys.argv[1::2], sys.argv[2::2]))
op = a['--object']; O = json.load(open(op))
D = json.load(open(os.path.join(os.path.dirname(os.path.abspath(op)), O['cage'])))
m = next(x for x in O['checks']['mutants'] if x['id'] == a['--id'])
dp, dr = set(m.get('drop', {}).get('patches', [])), set(m.get('drop', {}).get('prims', []))
for part in m.get('drop', {}).get('parts', []):
    if part not in D['parts']:
        raise SystemExit(f'mutant {m["id"]}: unknown part {part}')
    dp |= {p['name'] for p in D['patches'] if p['part'] == part}; dr |= {p.get('name') for p in D.get('prims', []) if p['part'] == part}
miss = (dp - {p['name'] for p in D['patches']}) | (dr - {p.get('name') for p in D.get('prims', [])})
if miss:
    raise SystemExit(f'mutant {m["id"]}: unknown names {sorted(miss)}')
D['patches'] = [p for p in D['patches'] if p['name'] not in dp]
D['prims'] = [p for p in D.get('prims', []) if p.get('name') not in dr]
for g in D['points'].values():
    for k, v in g['value'].items():
        if k in m.get('move', {}):
            g['value'][k] = [x + d for x, d in zip(v, m['move'][k])]
        if 'scale' in m:
            g['value'][k] = [x * s for x, s in zip(g['value'][k], m['scale'])]
if 'scale' in m:
    sc = m['scale']
    for pr in D.get('prims', []):
        for key in ('at', 'half'):
            if key in pr: pr[key] = [x * s for x, s in zip(pr[key], sc)]
    for c in O.get('cylinders', {}).get('items', []):
        c['at'] = [x * s for x, s in zip(c['at'], sc)]
if m.get('plain'):
    lv = D['levels']['value'] if isinstance(D['levels'], dict) else D['levels']
    keep = {n for n, p in D['parts'].items() if p['level'] == lv[0]}
    D['patches'] = [{k: v for k, v in p.items() if k != 'recess'} for p in D['patches'] if p['part'] in keep and p.get('level', lv[0]) == lv[0]]
    D['prims'] = [p for p in D.get('prims', []) if p['part'] in keep]
    D['parts'] = {n: p for n, p in D['parts'].items() if n in keep}
for k, e in m.get('provenance', {}).items():
    D.setdefault('provenance', {})[k] = e
for k, v in m.get('params', {}).items():
    D['params'][k]['value'] = v
    for p in D['parts'].values():
        p.get('params', {}).pop(k, None)
os.makedirs(a['--out'], exist_ok=True)
json.dump(dict(O, cage='cage.json', mutant_of=m['id']), open(f"{a['--out']}/object.json", 'w'), indent=1)
json.dump(D, open(f"{a['--out']}/cage.json", 'w'))
print('MUTANT', m['id'], m['kills'])
