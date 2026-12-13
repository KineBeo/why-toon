"""Write a patch cage (models/build/build.py format) for objects made of rounded slabs: a flat plate with rounded corners
in its plane, mirrored at x = 0. usage: python3 models/fit/slab.py <slabs.json> <cage.json>
slabs.json: {"params": {...build params...}, "parts": {...}, "prims": [...], "slabs": [{"name", "part", "centre": [x,y,z],
 "U": axis of the half width a (the mirror axis, x), "V": in-plane axis of the half length b, "W": thickness axis,
 "a", "b", "w": [w0, w1] (thickness range along W from the centre), "r": corner radius, "arcSegs", "n": [straight along U,
 straight along V, rows across the thickness]}]}. Each slab gives a top patch (w1), a bottom patch (w0) and three wall patches
 (front +V, side +U, back -V); the corner arcs are polylines of arcSegs knots that the subdivision smooths."""
import json, math, sys

S = json.load(open(sys.argv[1]))
pts, patches = {}, []
for s in S['slabs']:
    c, U, V, W = s['centre'], s['U'], s['V'], s['W']; a, b, r, k = s['a'], s['b'], s['r'], s['arcSegs']
    P3 = lambda u, v, w: [round(c[i] + u * U[i] + v * V[i] + w * W[i], 6) for i in range(3)]
    outline = [('F0', 0, b), ('Fs', a - r, b)]
    outline += [(f'fa{i}', a - r + r * math.cos(math.pi / 2 * (1 - i / k)), b - r + r * math.sin(math.pi / 2 * (1 - i / k))) for i in range(1, k)]
    outline += [('Q1', a, b - r), ('Q2', a, -(b - r))]
    outline += [(f'ra{i}', a - r + r * math.cos(-math.pi / 2 * i / k), -(b - r) + r * math.sin(-math.pi / 2 * i / k)) for i in range(1, k)]
    outline += [('Rs', a - r, -b), ('R0', 0, -b)]
    g = {}
    for lay, w in (('t', s['w'][1]), ('b', s['w'][0])):
        for nm, u, v in outline:
            g[f"{s['name']}.{lay}.{nm}"] = P3(u, v, w)
    pts[s['name']] = {'unit': 'm', 'src': s.get('src', 'models/fit/slab.py'), 'value': g}
    N = lambda lay, names: [f"{s['name']}.{lay}.{x}" for x in names]
    names = [o[0] for o in outline]
    A, C = names[:names.index('Q1') + 1], names[names.index('Q2'):]
    nu, nv, nw = s['n']
    neg = lambda x: [-q for q in x]
    for lay, face in (('t', W), ('b', neg(W))):
        patches.append({'name': f"{s['name']} {'top' if lay == 't' else 'bottom'}", 'part': s['part'], 'n': [nu + k, nv], 'facing': face,
                        'sides': [N(lay, A), N(lay, ['Q1', 'Q2']), N(lay, C), N(lay, ['R0', 'F0'])], 'crease': [1, 1, 1, 0]})
    for wn, side, face in (('front', A, V), ('side', ['Q1', 'Q2'], U), ('back', C, neg(V))):
        patches.append({'name': f"{s['name']} wall {wn}", 'part': s['part'], 'n': [nv if wn == 'side' else nu + k, nw], 'facing': face,
                        'sides': [N('t', side), N('t', side[-1:]) + N('b', side[-1:]), N('b', side[::-1]), N('b', side[:1]) + N('t', side[:1])], 'crease': [1, 0, 1, 0]})
cage = {'id': S.get('id', 'slab-cage'), 'about': 'written by models/fit/slab.py from ' + sys.argv[1].split('/')[-1] + '; do not edit by hand',
        'frame': S['frame'], 'levels': S['levels'], 'params': S['params'], 'points': pts, 'parts': S['parts'], 'patches': patches, 'prims': S.get('prims', [])}
json.dump(cage, open(sys.argv[2], 'w'), indent=1)
print('cage', sys.argv[2], 'patches', len(patches), 'points', sum(len(p['value']) for p in pts.values()))
