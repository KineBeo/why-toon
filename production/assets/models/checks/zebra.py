# Blender script: p95 dihedral angle (deg) between neighbour faces of the evaluated mesh, per region of the object data.
# usage: sh models/build/blender.sh models/checks/zebra.py <built.blend> -- --object <object.json> --oracle <oracle.json> --out <json>
import bpy, bmesh, sys, json, math
ARGV = sys.argv[sys.argv.index('--') + 1:]
arg = lambda k: ARGV[ARGV.index(k) + 1]
O = json.load(open(arg('--object')))
Z = O['checks']['zebra']
lim = next(t for t in json.load(open(arg('--oracle')))['thresholds'] if t['id'] == 'ZEBRA')
dg = bpy.context.evaluated_depsgraph_get()
res = {'check': 'zebra', 'limitDeg': lim['value'], 'limitSrc': lim['source'], 'regions': {}}
ok = True
for rn, r in sorted(Z['regions'].items()):
    ob = bpy.data.objects[r['part']]
    ev = ob.evaluated_get(dg); me = ev.to_mesh()
    bm = bmesh.new(); bm.from_mesh(me); bm.normal_update()
    lo, hi = r['lo'], r['hi']
    ins = lambda co: all(l <= c <= h for l, h, c in zip(lo, hi, (co.x, co.z, -co.y)))
    d = sorted(math.degrees(e.link_faces[0].normal.angle(e.link_faces[1].normal, 0)) for e in bm.edges
               if len(e.link_faces) == 2 and ins(e.verts[0].co) and ins(e.verts[1].co))
    d = [a for a in d if a <= Z['creaseDeg']]
    n = len(d)
    p95 = d[min(n - 1, int(round(0.95 * (n - 1))))] if n else None
    if n:  # numpy-style linear percentile
        k = 0.95 * (n - 1); f = int(k); p95 = d[f] + (d[min(f + 1, n - 1)] - d[f]) * (k - f)
    passed = n >= Z['minEdges'] and p95 is not None and p95 <= lim['value']
    ok = ok and passed
    res['regions'][rn] = {'edges': n, 'p95Deg': round(p95, 3) if p95 is not None else None, 'pass': passed}
    bm.free(); ev.to_mesh_clear()
res['samples'] = len(res['regions']); res['expected'] = len(Z['regions'])
res['pass'] = ok and res['samples'] >= res['expected']
for rn, r in res['regions'].items():
    print(f"MODEL.zebra.{rn} n={r['edges']} p95={r['p95Deg']} limit={lim['value']} {'PASS' if r['pass'] else 'FAIL'}")
json.dump(res, open(arg('--out'), 'w'), indent=1)
