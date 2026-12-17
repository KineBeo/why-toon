"""Face in-betweens (morph-target interpolation for the decal faces).

Given expressions A and B (codes in why-toon/characters/style/expressions.json), make N in-between rows and
draw each with faces.py (imported, not modified) into tex/<shape>/<A>-<B>-<k>.png (1024 px, like the engine's tex).

How a pair is interpolated, with eased t = 0.5 - 0.5 cos(pi * k/(N+1)) (slow at both ends, fast in the middle):
- same kind: every numeric param is lerped; a param missing on one side takes the draw function's default.
- brows: always the same kind, per-side dy/inner/arch lerped.
- eyes, kinds differ: A's eyes shrink toward their rest size (t 0-0.35), eyes shut (a blink hides the swap) for
  t 0.35-0.65, then B's eyes grow from their rest size (t 0.65-1).
- mouth, kinds differ: A's mouth shrinks toward its rest shape (t 0-0.35), a neutral dash mouth whose width
  slides from A's rest width to B's (t 0.35-0.65), then B's mouth grows from its rest shape (t 0.65-1).
- extras: a kind in both is lerped; a kind in one side only appears / disappears at t = 0.5.
- non-numeric params (side, teeth booleans): A's until t 0.5, then B's.

Frames: one new in-between per frame. 6 for a pair whose parts share kinds; 8 (--big) when the eyes or the mouth
switch kind (a big change of mood), so each sub-phase still gets 2-3 frames. pairs.json lists each pair's count.
Inside a sub-phase the progress is linear in the already-eased t (no double easing).
Run: python3 face-tween.py [--shape adult] [--frames 6] [--big 8] [--pairs R02-R07,R07-R04 | --s1]
"""
import argparse, inspect, json, math, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
CORE = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
SRC = os.path.join(CORE, 'characters', 'faces', 'src')
sys.path.insert(0, SRC)
import faces as F  # noqa: E402

# S1 engineer face keys, copied (read only) from preprod/previs/v3/world-free-c/cast.js "FREE ACTING c" FACES
S1_FACES = ['R02', 'R07', 'R04', 'R18', 'R22', 'R19', 'R05', 'R04', 'R23', 'R03', 'R06']
NEUTRAL_W = 46  # R02's dash width
# rest shape of each mouth kind: the small, nearly closed version it shrinks to before a kind switch
MOUTH_REST = {'smile': {'w': 46, 'h': 6}, 'frown': {'w': 46, 'h': 4}, 'grin': {'w': 70, 'h': 18, 'lift': 4},
              'open': {'w': 50, 'h': 16}, 'o': {'rx': 9, 'ry': 7}, 'box': {'w': 50, 'h': 16}, 'talk': {'w': 50, 't': 18},
              'smirk': {'w': 46, 'dx': 4}, 'wavy': {'w': 46, 'amp': 2}, 'dash': {'w': NEUTRAL_W}}


EYE_REST = {'ring': {'r': 22, 'pup': 8}, 'plain': {'s': 0.45}, 'lidded': {'drop': 18}, 'slit': {'w': 40}}
EYE_DEFAULTS = {'ring': {'r': F.RING_R, 'pup': F.RING_PUP / F.EYE_S}}  # draw defaults that are None in the signature


def ease(x):
    return 0.5 - 0.5 * math.cos(math.pi * x)


def defaults(fn):
    return {k: p.default for k, p in inspect.signature(fn).parameters.items() if p.default is not inspect.Parameter.empty}


def num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def lerp_params(pa, pb, fn, t):
    d = {**defaults(fn), **EYE_DEFAULTS.get(fn.__name__.replace('eye_', ''), {})}
    out = {}
    for k in set(pa) | set(pb):
        a, b = pa.get(k, d.get(k)), pb.get(k, d.get(k))
        if a is None: a = b
        if b is None: b = a
        out[k] = a + (b - a) * t if num(a) and num(b) else (a if t < 0.5 else b)
    return out


def side_params(part, side):
    return {**part.get('params', {}), **part.get('perSide', {}).get(side, {})}


def lerp_sided(A, B, fn, t):
    """a part with params + perSide: lerp each side, written back as perSide"""
    return {'kind': A['kind'], 'params': {},
            'perSide': {s: lerp_params(side_params(A, s), side_params(B, s), fn, t) for s in ('left', 'right')}}


def eyes_at(A, B, t):
    if A['kind'] == B['kind']:
        e = lerp_sided(A, B, F.EYE_KINDS[A['kind']], t)
        if A.get('blink') == 'keep' or B.get('blink') == 'keep': e['blink'] = 'keep'
        return e
    fa, fb = F.EYE_KINDS[A['kind']], F.EYE_KINDS[B['kind']]
    if t < 0.35: return lerp_sided(A, rest_eye(A), fa, t / 0.35)
    if t > 0.65: return lerp_sided(rest_eye(B), B, fb, (t - 0.65) / 0.35)
    return {'kind': 'shut', 'params': {}, 'blink': 'keep'}


def rest_eye(E):
    """the small, nearly closed version of an eye kind, for a kind switch"""
    r = {'kind': E['kind'], 'params': dict(E.get('params', {})), 'perSide': {s: dict(v) for s, v in E.get('perSide', {}).items()}}
    rest = EYE_REST.get(E['kind'], {})
    r['params'].update(rest)
    for v in r['perSide'].values(): v.update(rest)
    return r


def mouth_at(A, B, t):
    ka, kb = A['kind'], B['kind']
    if ka == kb:
        return {'kind': ka, 'params': lerp_params(A['params'], B['params'], F.MOUTH_KINDS[ka], t)}
    rest = lambda M: {**M['params'], **MOUTH_REST.get(M['kind'], {})}
    if t < 0.35:
        return {'kind': ka, 'params': lerp_params(A['params'], rest(A), F.MOUTH_KINDS[ka], t / 0.35)}
    if t > 0.65:
        return {'kind': kb, 'params': lerp_params(rest(B), B['params'], F.MOUTH_KINDS[kb], (t - 0.65) / 0.35)}
    u = (t - 0.35) / 0.3
    wa, wb = rest(A).get('w', NEUTRAL_W), rest(B).get('w', NEUTRAL_W)
    return {'kind': 'dash', 'params': {'w': wa + (wb - wa) * u, 't': 16, 'dy': 4}}


def extras_at(A, B, t):
    ea, eb = {x['kind']: x for x in A}, {x['kind']: x for x in B}
    out = []
    for k in list(ea) + [k for k in eb if k not in ea]:
        if k in ea and k in eb:
            out.append({'kind': k, 'params': lerp_params(ea[k]['params'], eb[k]['params'], F.EXTRA_KINDS[k], t)})
        elif (k in ea and t < 0.5) or (k in eb and t >= 0.5):
            out.append(ea.get(k) or eb[k])
    return out


def tween_row(A, B, t):
    return {'code': f"{A['code']}-{B['code']}", 'eyes': eyes_at(A['eyes'], B['eyes'], t),
            'brows': lerp_sided(A['brows'], B['brows'], F.BROW_KINDS['brow'], t),
            'mouth': mouth_at(A['mouth'], B['mouth'], t), 'extras': extras_at(A['extras'], B['extras'], t)}


def generate(pairs, shape='adult', frames=6, big=8, only_missing=True):
    F.use_shape(shape)
    rows = {r['code']: r for r in F.load_rows()}
    out = os.path.join(HERE, 'tex', shape); os.makedirs(out, exist_ok=True)
    man = os.path.join(out, 'pairs.json')
    old = json.load(open(man)) if os.path.exists(man) else {'pairs': {}}
    pairs = list(dict.fromkeys(pairs))
    tmp = tempfile.mkdtemp(prefix='face-tween-')
    n = 0
    counts = {}
    for A, B in pairs:
        ra, rb = rows[A], rows[B]
        isbig = ra['eyes']['kind'] != rb['eyes']['kind'] or ra['mouth']['kind'] != rb['mouth']['kind']
        N = counts[f'{A}-{B}'] = big if isbig else frames
        if only_missing and old['pairs'].get(f'{A}-{B}') == N and all(os.path.exists(os.path.join(out, f'{A}-{B}-{k}.png')) for k in range(1, N + 1)):
            continue
        for k in range(1, N + 1):
            t = ease(k / (N + 1))
            svg = os.path.join(tmp, f'{A}-{B}-{k}.svg')
            open(svg, 'w').write(F.draw_row(tween_row(rows[A], rows[B], t)))
            subprocess.run(['rsvg-convert', '-w', '1024', '-h', '1024', svg, '-o', os.path.join(out, f'{A}-{B}-{k}.png')], check=True)
            os.remove(svg); n += 1
    os.rmdir(tmp)
    old['pairs'] = dict(sorted({**old['pairs'], **counts}.items()))
    json.dump(old, open(man, 'w'), indent=1)
    return n, out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--shape', default='adult')
    ap.add_argument('--frames', type=int, default=6)
    ap.add_argument('--big', type=int, default=8)
    ap.add_argument('--pairs', default='')
    ap.add_argument('--s1', action='store_true', help='every face change of the engineer S1 acting')
    ap.add_argument('--force', action='store_true')
    a = ap.parse_args()
    pairs = [tuple(p.split('-')) for p in a.pairs.split(',') if p]
    if a.s1: pairs += [(x, y) for x, y in zip(S1_FACES, S1_FACES[1:])]
    n, out = generate(pairs, a.shape, a.frames, a.big, not a.force)
    print(f'ok {len(set(pairs))} pairs, {n} in-betweens -> {out}')


if __name__ == '__main__':
    main()
