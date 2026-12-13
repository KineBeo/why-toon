"""Move cage knots a little to bring the zebra p95 of every region under the limit. Data-only fix: writes a new cage file.
usage: python3 models/fit/zebra_fit.py --object <object.json> --oracle <oracle.json> --out <new cage.json> --work <scratch dir>
       [--maxMoveM 0.02] [--stepM 0.005] [--rounds 4] [--jobs 6] [--points a,b,c]
Coordinate descent: each round tries +-step on x, y, z for every knot of the patches that touch a failing region, keeps the best
improving move per knot, never lets a knot drift more than maxMoveM from where the photo fit put it (silhouette and crease checks
rerun after). Each try rebuilds only the parts of the regions (build.py --parts) and runs checks/zebra.py."""
import json, os, sys, subprocess, shutil, copy, tempfile
from concurrent.futures import ThreadPoolExecutor

a = dict(zip(sys.argv[1::2], sys.argv[2::2]))
H = os.path.dirname(os.path.abspath(__file__)); M = os.path.dirname(H)
op = a['--object']; O = json.load(open(op)); work = a['--work']; os.makedirs(work, exist_ok=True)
cage0 = json.load(open(os.path.join(os.path.dirname(os.path.abspath(op)), O['cage'])))
Z = O['checks']['zebra']; parts = sorted({r['part'] for r in Z['regions'].values()})
maxm, step, rounds, jobs = float(a.get('--maxMoveM', 0.02)), float(a.get('--stepM', 0.005)), int(a.get('--rounds', 4)), int(a.get('--jobs', 6))


def where(D, k):
    return next(g for g in D['points'].values() if k in g['value'])['value']


def pt(D, k):
    return where(D, k)[k]


def evaluate(D):
    d = tempfile.mkdtemp(dir=work)
    o = dict(O, cage='cage.json'); json.dump(o, open(f'{d}/object.json', 'w')); json.dump(D, open(f'{d}/cage.json', 'w'))
    sh = os.path.join(M, 'build', 'blender.sh')
    B = json.load(open(os.path.join(M, 'build', 'blender.json')))['app']
    subprocess.run([B, '-b', '--factory-startup', '-noaudio', '-P', os.path.join(M, 'build', 'build.py'), '-P', os.path.join(M, 'checks', 'zebra.py'), '--',
                    '--object', f'{d}/object.json', '--parts', ','.join(parts), '--oracle', a['--oracle'], '--out', f'{d}/z.json'], capture_output=True, env=dict(os.environ, PYTHONHASHSEED='0'))
    r = json.load(open(f'{d}/z.json'))['regions']
    shutil.rmtree(d, ignore_errors=True)
    return round(sum(max(0.0, v['p95Deg'] - TARGET) for v in r.values()) + 0.01 * max(v['p95Deg'] for v in r.values()), 4), r


def knots(D, reg):
    if a.get('--points'):
        return a['--points'].split(',')
    P = {k: v for g in D['points'].values() for k, v in g['value'].items()}
    bad = [Z['regions'][rn] for rn, v in reg.items() if v['p95Deg'] > TARGET]
    near = lambda q, r: all(l - 0.1 <= c <= h + 0.1 for l, h, c in zip(r['lo'], r['hi'], q))
    return sorted({k for p in D['patches'] for r in bad if p['part'] == r['part'] and any(near(P[x], r) for s in p['sides'] for x in s)
                   for s in p['sides'] for k in s})


D = copy.deepcopy(cage0)
lim = next(t['value'] for t in json.load(open(a['--oracle']))['thresholds'] if t['id'] == 'ZEBRA')
TARGET = lim * 0.97  # aim 3 % under the limit so the fixed cage is not on the edge
best, reg = evaluate(D); print('start', best, reg, flush=True)
log = [{'round': 0, 'p95max': best, 'regions': reg}]
for rd in range(1, rounds + 1):
    if all(v['p95Deg'] <= TARGET for v in reg.values()):
        break
    tries = []
    for k in knots(D, reg):
        for ax in range(3):
            for sg in (-1, 1):
                v = list(pt(D, k)); v[ax] += sg * step
                if abs(v[ax] - pt(cage0, k)[ax]) > maxm + 1e-9 or (ax == 0 and abs(pt(cage0, k)[0]) < 1e-9):
                    continue
                tries.append((k, ax, sg, v))

    def run(t):
        E = copy.deepcopy(D); where(E, t[0])[t[0]] = t[3]; return t, evaluate(E)
    with ThreadPoolExecutor(jobs) as ex:
        out = list(ex.map(run, tries))
    gain = {}
    for t, (s, r) in out:
        if s < best - 1e-3 and (t[0] not in gain or s < gain[t[0]][1]):
            gain[t[0]] = (t, s)
    if not gain:
        print('round', rd, 'no improving move'); break
    # apply the best moves together, then keep them only if the joint result improves; else apply the single best
    E = copy.deepcopy(D)
    for t, s in gain.values():
        where(E, t[0])[t[0]] = t[3]
    s, r = evaluate(E)
    if s >= best:
        t, s1 = min(gain.values(), key=lambda g: g[1]); E = copy.deepcopy(D); where(E, t[0])[t[0]] = t[3]; s, r = evaluate(E)
    D, best, reg = E, s, r
    log.append({'round': rd, 'p95max': best, 'regions': r, 'moved': sorted(gain)})
    print('round', rd, best, r, flush=True)
moved = {k: [round(x - y, 4) for x, y in zip(pt(D, k), pt(cage0, k))] for g in D['points'].values() for k in g['value'] if pt(D, k) != pt(cage0, k)}
D['zebraFit'] = {'src': 'models/fit/zebra_fit.py: knots moved to bring the zebra p95 under the oracle ZEBRA limit; each move <= maxMoveM', 'maxMoveM': maxm, 'stepM': step, 'movedM': moved, 'log': log}
json.dump(D, open(a['--out'], 'w'), indent=1)
print('moved', moved)
