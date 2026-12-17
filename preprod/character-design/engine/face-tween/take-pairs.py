#!/usr/bin/env python3
import argparse, glob, importlib.util, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def newest(d):
    vs = sorted(glob.glob(os.path.join(d, '06-polish', 'v*', 'curves.json')), key=lambda p: int(re.search(r'/v(\d+)/', p).group(1)))
    return vs[-1] if vs else None


def schedule(faces):
    out = []
    for f, code, _ in faces:
        if not out or out[-1][1] != code:
            out.append([f, code])
    return out


def pairs_of(curves, any_take):
    t = json.load(open(curves))
    if not any_take and not t.get('face_tween'):
        return []
    s = schedule(t.get('faces') or [])
    return [(a[1], b[1]) for a, b in zip(s, s[1:])]


def main():
    ap = argparse.ArgumentParser(description='list the face in-between pairs of takes and generate only the missing textures')
    ap.add_argument('targets', nargs='*', help='curves.json files, or acting dirs <shot>/<character>; default: --film')
    ap.add_argument('--film', help='film folder: every acting/*/*/06-polish/<newest> take with face_tween true')
    ap.add_argument('--any', action='store_true', help='also take --film takes whose face_tween is not true')
    ap.add_argument('--shape', default='adult')
    ap.add_argument('--list', action='store_true', help='print the pairs and which are missing, generate nothing')
    a = ap.parse_args()
    files, forced = [], set()
    if a.film:
        for d in sorted(glob.glob(os.path.join(a.film, 'production/animation/acting/*/*'))):
            c = newest(d)
            if c: files.append(c)
    for t in a.targets:
        c = t if t.endswith('.json') else newest(t)
        files.append(c); forced.add(c)
    pairs = []
    for c in files:
        ps = pairs_of(c, a.any or c in forced)
        pairs += ps
    pairs = list(dict.fromkeys(pairs))
    man = os.path.join(HERE, 'tex', a.shape, 'pairs.json')
    have = json.load(open(man))['pairs'] if os.path.exists(man) else {}
    missing = [p for p in pairs if f'{p[0]}-{p[1]}' not in have]
    print(f'{len(files)} takes, {len(pairs)} pairs, {len(missing)} missing')
    if a.list:
        for p in pairs: print(('MISSING ' if p in missing else 'have    ') + '-'.join(p))
        return
    spec = importlib.util.spec_from_file_location('face_tween', os.path.join(HERE, 'face-tween.py'))
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    n, out = m.generate(pairs, a.shape)
    print(f'generated {n} in-betweens -> {out}')


if __name__ == '__main__':
    main()
