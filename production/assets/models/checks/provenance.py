"""Where every cage knot comes from (AC G3 NO-SILHOUETTE-SHAPE).

usage: python checks/provenance.py --cage <cage.json> [--build <dir with points3d.json, curves3d.json>] [--out <json>]

PASS only when 100% of the cage knots carry a provenance entry (cage.json "provenance", written by fit/patches.py) that holds:
  {"from": "landmark", "name": n}            n is in points3d.json, seen on >= 2 photos, not a fixed3d point, same position (<= 1 mm)
  {"from": "curve", "name": c, "index": i}   c is in curves3d.json, solved from >= 2 photos, point i at the same position (<= 1 mm)
A knot with no entry, or any other source (a mask contour, a one-view plane lift, a hand number, a blueprint) is FAIL.
The position test is mirror aware: a knot on the -x half matches the mirrored source point.
"""
import json, os, sys
import numpy as np

MIR = np.array([-1.0, 1, 1])
TOL = 0.001


def main():
    a = dict(zip(sys.argv[1::2], sys.argv[2::2])); cp = a['--cage']; b = a.get('--build', os.path.dirname(os.path.abspath(cp)))
    C = json.load(open(cp))
    K = {k: np.array(v, float) for g in C['points'].values() for k, v in g['value'].items()}
    used = {k for p in C.get('patches', []) for s in p['sides'] for k in s}
    PV = C.get('provenance', {})
    P = json.load(open(f'{b}/points3d.json'))['points'] if os.path.exists(f'{b}/points3d.json') else {}
    CV = json.load(open(f'{b}/curves3d.json'))['curves'] if os.path.exists(f'{b}/curves3d.json') else {}
    bad = {}

    def near(x, y):
        return min(np.linalg.norm(x - y), np.linalg.norm(x - y * MIR)) <= TOL

    kinds = {'landmark': 0, 'curve': 0}
    for k in sorted(K):
        e = PV.get(k)
        if not e:
            bad[k] = 'no provenance (unsourced knot)'; continue
        f = e.get('from')
        if f == 'landmark':
            p = P.get(e.get('name'))
            if not p: bad[k] = f"landmark {e.get('name')} not in points3d.json"
            elif p.get('fixed'): bad[k] = f"landmark {e['name']} is a fixed3d number, not triangulated"
            elif len({v.removesuffix('_m') for v in p['views']}) < 2: bad[k] = f"landmark {e['name']} seen on {p['views']} (< 2 photos)"
            elif not near(K[k], np.array(p['value'])): bad[k] = f"landmark {e['name']} moved {np.linalg.norm(K[k] - np.array(p['value'])):.4f} m from its triangulated position"
            else: kinds['landmark'] += 1
        elif f == 'curve':
            c = CV.get(e.get('name'))
            if not c: bad[k] = f"curve {e.get('name')} not in curves3d.json"
            elif len({v.removesuffix('_m') for v in c['views']}) < 2: bad[k] = f"curve {e['name']} solved from {c['views']} (< 2 photos)"
            elif not (0 <= e.get('index', -1) < len(c['points'])): bad[k] = f"curve {e['name']} has no point {e.get('index')}"
            elif not near(K[k], np.array(c['points'][e['index']])): bad[k] = f"curve {e['name']} point {e['index']} moved {np.linalg.norm(K[k] - np.array(c['points'][e['index']])):.4f} m"
            else: kinds['curve'] += 1
        else:
            bad[k] = f'source "{f}" is not a triangulated landmark or curve'
    for k, why in list(bad.items())[:20]:
        print(f'MODEL.provenance.{k} {why} FAIL')
    n = len(K); ok = n > 0 and not bad
    unused = sorted(set(K) - used)
    res = {'pass': ok, 'knots': n, 'landmark': kinds['landmark'], 'curve': kinds['curve'], 'bad': bad, 'unused': unused}
    if a.get('--out'): json.dump(res, open(a['--out'], 'w'), indent=1)
    print(f"MODEL.provenance knots={n} from_landmarks={kinds['landmark']} from_curves={kinds['curve']} unsourced_or_wrong={len(bad)} "
          f"({100 * (n - len(bad)) / max(n, 1):.1f}% triangulated) {'PASS' if ok else 'FAIL'}")
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
