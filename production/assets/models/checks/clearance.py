"""Fit check for a locked part brought into a build (a cabin shell another lane owns and froze): every vertex of the locked
part must lie inside the body's shell, at least --min metres from it.
usage: python models/checks/clearance.py --body <body.obj> --locked <locked.obj> [--min 0]
Both OBJ files in the object frame (build.py --obj exports the built body; export the locked part the same way, unchanged).
Inside test: a ray cast along +y counts body crossings (odd = inside); clearance = distance to the nearest body vertex.
PASS when every locked vertex is inside and the smallest clearance is at least --min."""
import os, sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'fit'))
from cam import load_obj
from scipy.spatial import cKDTree

a = dict(zip(sys.argv[1::2], sys.argv[2::2])); mn = float(a.get('--min', 0))
VB, FB = load_obj(a['--body']); VL, _ = load_obj(a['--locked'])
T = VB[FB]; A, Bv, Cv = T[:, 0], T[:, 1], T[:, 2]


def inside(p):  # crossings of the ray p + t * (0, 1, 0), t > 0, with the body triangles (2D barycentric test in x, z)
    d = (Bv[:, 2] - Cv[:, 2]) * (A[:, 0] - Cv[:, 0]) + (Cv[:, 0] - Bv[:, 0]) * (A[:, 2] - Cv[:, 2])
    ok = np.abs(d) > 1e-12; d = np.where(ok, d, 1)
    l1 = ((Bv[:, 2] - Cv[:, 2]) * (p[0] - Cv[:, 0]) + (Cv[:, 0] - Bv[:, 0]) * (p[2] - Cv[:, 2])) / d
    l2 = ((Cv[:, 2] - A[:, 2]) * (p[0] - Cv[:, 0]) + (A[:, 0] - Cv[:, 0]) * (p[2] - Cv[:, 2])) / d
    l3 = 1 - l1 - l2; hit = ok & (l1 >= 0) & (l2 >= 0) & (l3 >= 0)
    y = l1 * A[:, 1] + l2 * Bv[:, 1] + l3 * Cv[:, 1]
    return (hit & (y > p[1])).sum() % 2 == 1


out = sum(1 for p in VL if not inside(p + np.array([1.234e-6, 0, 2.345e-6]))); gap = float(cKDTree(VB).query(VL)[0].min())
ok = out == 0 and gap >= mn
print('MODEL.locked_fit', 'PASS' if ok else 'FAIL', f'{len(VL)} locked vertices, outside the body {out}, smallest clearance {gap:.4f} m (min {mn})')
sys.exit(0 if ok else 1)
