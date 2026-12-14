"""Write a patch cage (models/build/build.py format) for objects made of rounded slabs: a flat plate with rounded corners
in its plane, mirrored at x = 0. usage: python3 models/fit/slab.py <slabs.json> <cage.json>
slabs.json: {"params": {...build params...}, "parts": {...}, "prims": [...], "slabs": [{"name", "part", "centre": [x,y,z],
 "u_axis": axis of the half width a (the mirror axis, x), "v_axis": in-plane axis of the half length b, "w_axis": thickness axis,
 "a", "b", "w": [w0, w1] (thickness range along w_axis from the centre), "r": corner radius, "arc_segs", "n": [straight along U,
 straight along V, rows across the thickness], "round": optional radius (m) of a rounded bottom edge}]}. Each slab gives a top patch (w1), a bottom patch (w0) and three wall patches
 (front +V, side +U, back -V); the corner arcs are polylines of arc_segs knots that the subdivision smooths.
"keyboards": [{"name", "part", "x": [left edge, right edge] (m), "z0": back edge (m), "y": [key bottom, key top] (m), "gap": m between caps,
 "rows": [{"pitch": row depth (m), "keys": [width in units | [width, h0, h1(, advance 0|1)] = a key over the fraction h0..h1 of the row, 0 = front; advance 0 = the next key shares its column]}]}]
 expands into one box prim per key; the unit is the keyboard width over the widest row's unit count."""
import json, math, sys, re


def kn(x):  # knot names are snake_case: the key rule (lower, _ at case changes), '.' and '-' become '_'
    x = re.sub(r'(?<=[a-z0-9])(?=[A-Z])', '_', x.replace('IoU', 'Iou')); x = re.sub(r'(?<=[A-Z])(?=[A-Z][a-z])', '_', x)
    return x.lower().replace('.', '_').replace('-', '_')


S = json.load(open(sys.argv[1]))
pts, patches = {}, []
for s in S['slabs']:
    c, U, V, W = s['centre'], s['u_axis'], s['v_axis'], s['w_axis']; a, b, r, k = s['a'], s['b'], s['r'], s['arc_segs']
    P3 = lambda u, v, w: [round(c[i] + u * U[i] + v * V[i] + w * W[i], 6) for i in range(3)]
    def ring(a, b, r):
        o = [('F0', 0, b), ('Fs', a - r, b)]
        o += [(f'fa{i}', a - r + r * math.cos(math.pi / 2 * (1 - i / k)), b - r + r * math.sin(math.pi / 2 * (1 - i / k))) for i in range(1, k)]
        o += [('Q1', a, b - r), ('Q2', a, -(b - r))]
        o += [(f'ra{i}', a - r + r * math.cos(-math.pi / 2 * i / k), -(b - r) + r * math.sin(-math.pi / 2 * i / k)) for i in range(1, k)]
        return o + [('Rs', a - r, -b), ('R0', 0, -b)]
    outline = ring(a, b, r); e = s.get('round', 0)
    g = {}
    lays = [('t', s['w'][1], outline), ('b', s['w'][0], ring(a - e, b - e, max(r - e, r / 4)) if e else outline)]
    if e:  # quarter circle from the wall foot (m) to the bottom (b) through arc_segs - 1 rings
        lays.append(('m', s['w'][0] + e, outline))
        for i in range(1, k):
            f = math.pi / 2 * i / k; d = e * (1 - math.cos(f))
            lays.append((f'c{i}', s['w'][0] + e * (1 - math.sin(f)), ring(a - d, b - d, r - d)))
    for lay, w, ol in lays:
        for nm, u, v in ol:
            g[kn(f"{s['name']}.{lay}.{nm}")] = P3(u, v, w)
    pts[s['name']] = {'unit': 'm', 'src': s.get('src', 'models/fit/slab.py'), 'value': g}
    N = lambda lay, names: [kn(f"{s['name']}.{lay}.{x}") for x in names]
    names = [o[0] for o in outline]
    A, C = names[:names.index('Q1') + 1], names[names.index('Q2'):]
    nu, nv, nw = s['n']
    neg = lambda x: [-q for q in x]
    for lay, face in (('t', W), ('b', neg(W))):
        patches.append({'name': f"{s['name']} {'top' if lay == 't' else 'bottom'}", 'part': s['part'], 'n': [nu + k, nv], 'facing': face,
                        'sides': [N(lay, A), N(lay, ['Q1', 'Q2']), N(lay, C), N(lay, ['R0', 'F0'])], 'crease': [0, 0, 0, 0] if e and lay == 'b' else [1, 1, 1, 0]})
    lo = 'm' if e else 'b'; arc = ['m'] + [f'c{i}' for i in range(1, k)] + ['b']
    for wn, side, face in (('front', A, V), ('side', ['Q1', 'Q2'], U), ('back', C, neg(V))):
        nn = nv if wn == 'side' else nu + k
        patches.append({'name': f"{s['name']} wall {wn}", 'part': s['part'], 'n': [nn, nw], 'facing': face,
                        'sides': [N('t', side), N('t', side[-1:]) + N(lo, side[-1:]), N(lo, side[::-1]), N(lo, side[:1]) + N('t', side[:1])], 'crease': [1, 0, 0 if e else 1, 0]})
        if e:  # the rounded bottom edge: a quarter-circle band from the wall foot (m) to the inset bottom (b)
            patches.append({'name': f"{s['name']} round {wn}", 'part': s['part'], 'n': [nn, k], 'facing': [x - y for x, y in zip(face, W)],
                            'sides': [N('m', side), [N(L, side[-1:])[0] for L in arc], N('b', side[::-1]), [N(L, side[:1])[0] for L in arc[::-1]]], 'crease': [0, 0, 0, 0]})
prims = list(S.get('prims', []))
for kb in S.get('keyboards', []):
    x0, x1 = kb['x']; y0, y1 = kb['y']; g = kb['gap']
    K = lambda k: (k, 0, 1, 1) if isinstance(k, (int, float)) else (list(k) + [1])[:4]
    u = (x1 - x0) / max(sum(K(k)[0] * K(k)[3] for k in r['keys']) for r in kb['rows'])
    z = kb['z0']
    for i, r in enumerate(kb['rows']):
        x = x0
        for j, k in enumerate(r['keys']):
            w, h0, h1, adv = K(k)
            za, zb = z + r['pitch'] * (1 - h1) + g / 2, z + r['pitch'] * (1 - h0) - g / 2
            prims.append({'name': f"{kb['name']} r{i}k{j}", 'type': 'box', 'part': kb['part'], 'at': [round(x + w * u / 2, 6), (y0 + y1) / 2, round((za + zb) / 2, 6)],
                          'half': [round(w * u / 2 - g / 2, 6), (y1 - y0) / 2, round((zb - za) / 2, 6)], 'src': f"keyboards.{kb['name']} row {i} key {j}"})
            x += w * u * adv
        z += r['pitch']
cage = {'id': S.get('id', 'slab-cage'), 'about': 'written by models/fit/slab.py from ' + sys.argv[1].split('/')[-1] + '; do not edit by hand',
        'frame': S['frame'], 'levels': S['levels'], 'params': S['params'], 'points': pts, 'parts': S['parts'], 'patches': patches, 'prims': prims}
json.dump(cage, open(sys.argv[2], 'w'), indent=1)
print('cage', sys.argv[2], 'patches', len(patches), 'points', sum(len(p['value']) for p in pts.values()))
