"""Patch cage from triangulated landmarks and curves (step 6 of the hero path; the cage format of templates/README.md).

usage: python fit/patches.py --build <build dir> [--topology patches.json] [--out cage.json] [--partial 1]

--partial 1: a patch whose landmark or curve is missing (refused, or seen on too few photos in a photo-count run) is left out
instead of stopping the run; the count left out is printed (checks/photo_curve.sh uses it).

Input <build>/patches.json: the topology only, never a coordinate:
  {"about", "levels", "params", "parts": {name: {...}},
   "patches": [{"name", "part", "n": [rows, cols], "crease": [4 weights], "sides": [side0, side1, side2, side3], ...}]}
A side is a list of tokens, joined in order (a repeated knot at a join is kept once):
  "lm:<landmark>"            one knot at the triangulated landmark (points3d.json)
  "cv:<curve>"               every point of the curve, start to end (curves3d.json)
  "cv:<curve>[i:j]"          points i..j of the curve, both included; i > j runs backwards
A curve end pinned to a landmark (curves2d.json start/end) is the landmark's knot, so curves that share a landmark join.
Any other patch key (facing, recess, level, spline, bulge) is copied as it is.
Writes cage.json with "points" (+x half; build.py mirrors at x = 0) and "provenance" (one entry per knot, checks/provenance.py).
Coons patches bounded by the traced curves; flat plates keep fit/slab.py.
"""
import json, os, re, sys

TOK = re.compile(r'^(lm|cv):([a-z0-9_]+)(?:\[(\d+):(\d+)\])?$')


def main():
    a = dict(zip(sys.argv[1::2], sys.argv[2::2])); b = a['--build']
    T = json.load(open(os.path.join(b, a.get('--topology', 'patches.json'))))
    P = json.load(open(f'{b}/points3d.json'))['points']
    CV = json.load(open(f'{b}/curves3d.json'))['curves'] if os.path.exists(f'{b}/curves3d.json') else {}
    knots, prov = {}, {}

    partial = a.get('--partial') == '1'

    class Missing(Exception):
        pass

    def stop(msg):
        if partial: raise Missing(msg)
        sys.exit(msg)

    def lm(n):
        if n not in P: stop(f'MODEL.patches landmark {n} not in points3d.json FAIL')
        knots[n] = P[n]['value']; prov[n] = {'from': 'landmark', 'name': n}
        return n

    def cvk(c, i):
        C = CV[c]; last = len(C['points']) - 1
        if i == 0 and C.get('start'): return lm(C['start'].removesuffix('_m'))
        if i == last and C.get('end'): return lm(C['end'].removesuffix('_m'))
        k = f'{c}_{i}'; knots[k] = C['points'][i]; prov[k] = {'from': 'curve', 'name': c, 'index': i}
        return k

    def side(tokens):
        out = []
        for t in tokens:
            m = TOK.match(t)
            if not m: sys.exit(f'MODEL.patches bad token {t!r} (lm:<name>, cv:<name>, cv:<name>[i:j]) FAIL')
            kind, name, i, j = m.groups()
            if kind == 'lm': ks = [lm(name)]
            else:
                if name not in CV: stop(f'MODEL.patches curve {name} not in curves3d.json (refused or not solved) FAIL')
                n = len(CV[name]['points']) - 1
                i, j = (0, n) if i is None else (int(i), int(j))
                if max(i, j) > n: sys.exit(f'MODEL.patches {t}: curve has points 0..{n} FAIL')
                rng = range(i, j + 1) if i <= j else range(i, j - 1, -1)
                ks = [cvk(name, q) for q in rng]
            for k in ks:
                if not out or out[-1] != k: out.append(k)
        return out

    patches = []; left = []
    for p in T['patches']:
        q = {k: v for k, v in p.items() if k != 'sides'}
        kn, pv = dict(knots), dict(prov)
        try:
            q['sides'] = [side(s) for s in p['sides']]
        except Missing as e:
            left.append(p['name']); knots.clear(); knots.update(kn); prov.clear(); prov.update(pv); continue
        for s0, s1 in zip(q['sides'], q['sides'][1:] + q['sides'][:1]):
            if s0[-1] != s1[0]:
                sys.exit(f"MODEL.patches patch {p['name']}: a side ends at {s0[-1]} but the next starts at {s1[0]} FAIL")
        patches.append(q)
    neg = [k for k, v in knots.items() if v[0] < -0.002]
    if neg: sys.exit(f'MODEL.patches knots on the -x half {neg[:5]} (pick the +x landmark; build.py mirrors) FAIL')
    C = {'id': T.get('id', 'cage'), 'about': T.get('about', ''), 'cage_src': 'fit/patches.py from patches.json, points3d.json, curves3d.json',
         'frame': T.get('frame', {'value': {'x': 'left', 'y': 'up', 'z': 'forward'}, 'unit': 'axes', 'src': 'object frame'}),
         'levels': T['levels'], 'params': T['params'], 'parts': T['parts'],
         'points': {'landmarks': {'unit': 'm', 'src': 'fit/ba.py points3d.json (bundle adjustment)', 'value': {k: v for k, v in knots.items() if prov[k]['from'] == 'landmark'}},
                    'curves': {'unit': 'm', 'src': 'fit/curves.py curves3d.json (triangulated traces)', 'value': {k: v for k, v in knots.items() if prov[k]['from'] == 'curve'}}},
         'patches': patches, 'prims': [], 'provenance': prov}
    out = a.get('--out', f'{b}/cage.json'); json.dump(C, open(out, 'w'), indent=1)
    if left: print(f'MODEL.patches left out {len(left)} patches (missing landmark or curve): {left[:8]}')
    print(f"MODEL.patches patches={len(patches)} left_out={len(left)} knots={len(knots)} landmarks={sum(1 for v in prov.values() if v['from'] == 'landmark')} curve_points={sum(1 for v in prov.values() if v['from'] == 'curve')} -> {out} PASS")


if __name__ == '__main__':
    main()
