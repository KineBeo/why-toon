"""face decals v2, one set per face shape (style/face.json): faces/decals/<shape>/<code>-<key>.svg + 512 px PNG,
faces/tex/<shape>/<code>.png (1024 px) + blink variants <code>_b.png, faces/manifest.json (the same 29
expressions for every shape). Run: .venv/bin/python my-styles/why-toon/characters/faces/src/export.py"""
import os, subprocess, sys, json
sys.path.insert(0, os.path.dirname(__file__))
import faces as F

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHAR = os.path.dirname(HERE)

def rsvg(svg, png, size):
    subprocess.run(['rsvg-convert', '-w', str(size), '-h', str(size), svg, '-o', png], check=True)

MAN = os.path.join(HERE, 'manifest.json')
talk = {it['code'] for it in json.load(open(MAN))['items'] if it.get('talk')}
man = []
for shape in json.load(open(F.SHAPE_FILE))['shapes']:
    F.use_shape(shape)
    DEC = os.path.join(HERE, 'decals', shape); TEX = os.path.join(HERE, 'tex', shape)
    os.makedirs(DEC, exist_ok=True); os.makedirs(TEX, exist_ok=True)
    man = []
    for code, key, name, fn in F.EXPRESSIONS:
        base = f'{code}-{key}'
        p = os.path.join(DEC, base + '.svg'); open(p, 'w').write(fn())
        rsvg(p, os.path.join(DEC, base + '.png'), F.D)
        rsvg(p, os.path.join(TEX, code + '.png'), 1024)
        pb = os.path.join(DEC, '.blink.svg'); open(pb, 'w').write(fn(True)); rsvg(pb, os.path.join(TEX, code + '_b.png'), 1024); os.remove(pb)
        man.append(dict(code=code, key=key, name=name, file=base, **({'talk': True} if code in talk else {})))
    print('ok', shape, len(man))
open(MAN, 'w').write(json.dumps(dict(items=man), indent=1) + '\n')
