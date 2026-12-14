"""Patch cage check (AC G4 PATCH-CAGE).

usage: python checks/cage.py --cage <cage.json> [--out <json>]

PASS when:
  - the surface is Coons patches (>= 1), the cage was not written by a loft tool, every side's knots exist and the 4 sides close;
  - every knot carries a triangulated provenance (landmark or curve; checks/provenance.py checks the positions);
  - patches that share a side get equal point counts: the shared-side counts of build.py settle and each patch's opposite sides
    have the same number of points;
  - 0 T-junctions: no knot sits inside another patch's side segment (<= 1 mm off it), and no side jumps over a knot that a
    neighbour patch has on the same run (a b on one side, a k b on the other).
"""
import json, sys
import numpy as np


def seg_key(a, b):
    return (a, b) if a < b else (b, a)


def side_alloc(names, n, P):
    if len(names) == 2:
        return [n]
    pts = [P[k] for k in names]; segs = len(pts) - 1; n = max(n, segs)
    L = [np.linalg.norm(pts[i + 1] - pts[i]) for i in range(segs)]; tot = sum(L) or 1
    c = [max(1, round(n * l / tot)) for l in L]
    while sum(c) > n:
        i = max(range(segs), key=lambda i: c[i] - n * L[i] / tot); c[i] -= 1
    while sum(c) < n:
        i = max(range(segs), key=lambda i: n * L[i] / tot - c[i]); c[i] += 1
    return c


def shared_counts(patches, P, cap):   # same rule as build/build.py shared_counts
    segs = {}
    for pt in patches:
        for side, n in zip(pt['sides'], [pt['n'][0], pt['n'][1], pt['n'][0], pt['n'][1]]):
            for (a, b), c in zip(zip(side, side[1:]), side_alloc(side, n, P)):
                k = seg_key(a, b); segs[k] = max(segs.get(k, 1), c)
    for _ in range(cap):
        moved = False
        for pt in patches:
            s = pt['sides']
            for x, y in ((s[0], s[2]), (s[1], s[3])):
                cx = sum(segs[seg_key(a, b)] for a, b in zip(x, x[1:])); cy = sum(segs[seg_key(a, b)] for a, b in zip(y, y[1:]))
                if cx == cy:
                    continue
                lo = x if cx < cy else y
                k = max((seg_key(a, b) for a, b in zip(lo, lo[1:])), key=lambda k: np.linalg.norm(P[k[0]] - P[k[1]]) / segs[k])
                segs[k] += 1; moved = True
        if not moved:
            return segs, True
    return segs, False


def main():
    a = dict(zip(sys.argv[1::2], sys.argv[2::2])); C = json.load(open(a['--cage']))
    P = {k: np.array(v, float) for g in C['points'].values() for k, v in g['value'].items()}
    pats = C.get('patches', []); bad = []
    if 'loft' in C.get('cage_src', ''):
        bad.append(f"cage written by a loft tool ({C.get('cage_src')}): station cross sections, not patches")
    if not pats:
        bad.append('no Coons patches')
    for p in pats:
        miss = [k for s in p['sides'] for k in s if k not in P]
        if miss: bad.append(f"patch {p['name']}: unknown knots {miss[:4]}")
        if len(p['sides']) != 4: bad.append(f"patch {p['name']}: {len(p['sides'])} sides (a Coons patch has 4)")
        for s0, s1 in zip(p['sides'], p['sides'][1:] + p['sides'][:1]):
            if s0[-1] != s1[0]: bad.append(f"patch {p['name']}: side ends {s0[-1]}, next starts {s1[0]}")
    if bad:
        for b in bad: print(f'MODEL.cage {b} FAIL')
        print(f'MODEL.cage patches={len(pats)} FAIL'); sys.exit(1)
    prov = C.get('provenance', {})
    used = {k for p in pats for s in p['sides'] for k in s}
    unsourced = sorted(k for k in used if prov.get(k, {}).get('from') not in ('landmark', 'curve'))
    if unsourced: bad.append(f'{len(unsourced)} side knots not from a triangulated landmark or curve: {unsourced[:5]}')
    cap = C['params'].get('shared_side_iters', {}); cap = int(cap['value'] if isinstance(cap, dict) else cap or 200)
    segs, settled = shared_counts(pats, P, cap)
    if not settled: bad.append('shared side counts did not settle')
    uneven = []
    for p in pats:
        s = p['sides']
        for x, y in ((s[0], s[2]), (s[1], s[3])):
            cx = sum(segs[seg_key(u, v)] for u, v in zip(x, x[1:])); cy = sum(segs[seg_key(u, v)] for u, v in zip(y, y[1:]))
            if cx != cy: uneven.append(f"{p['name']} {cx}!={cy}")
    if uneven: bad.append(f'opposite sides with different point counts: {uneven[:4]}')
    # T-junctions
    runs = [s for p in pats for s in p['sides']]
    tj = set()
    pos = {}
    for i, s in enumerate(runs):
        for j, k in enumerate(s): pos.setdefault(k, []).append((i, j))
    for p in pats:
        for s in p['sides']:
            for u, v in zip(s, s[1:]):
                for (i, j) in pos[u]:
                    r = runs[i]
                    if v in r:
                        jv = r.index(v)
                        if abs(jv - j) > 1:
                            tj.add(f"{p['name']} side {u}-{v} skips {r[min(j, jv) + 1]}")
                A, B = P[u], P[v]; d = B - A; L2 = d @ d
                if L2 < 1e-12:
                    continue
                for k in used:
                    if k in (u, v): continue
                    t = (P[k] - A) @ d / L2
                    if 0.01 < t < 0.99 and np.linalg.norm(A + d * t - P[k]) < 0.001 and k not in s:
                        tj.add(f"{p['name']} side {u}-{v} passes through {k}")
    if tj: bad.append(f'{len(tj)} T-junctions: {sorted(tj)[:4]}')
    for b in bad: print(f'MODEL.cage {b} FAIL')
    ok = not bad
    res = {'pass': ok, 'patches': len(pats), 'knots': len(used), 'shared_segments': len(segs), 't_junctions': sorted(tj), 'uneven': uneven, 'unsourced': unsourced}
    if a.get('--out'): json.dump(res, open(a['--out'], 'w'), indent=1)
    print(f"MODEL.cage coons_patches={len(pats)} knots={len(used)} shared_counts={'settled' if settled else 'unsettled'} uneven_sides={len(uneven)} t_junctions={len(tj)} unsourced={len(unsourced)} {'PASS' if ok else 'FAIL'}")
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
