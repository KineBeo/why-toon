"""Feature clearance measurement. Two modes.
  brows <outdir>: write brows-only decals (every row of style/expressions.json, every shape of style/face.json) to <outdir>/tex/<shape>/<code>.png and a manifest.
  measure <json>: for each code, the share of that code's brow ink that the costume covers (dressed head vs undressed head, face decal hidden in both)."""
import json, os, shutil, subprocess, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CHAR = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(CHAR, 'faces', 'src'))


def brows(out):
    import faces as F
    rows = F.load_rows()
    for shape in json.load(open(F.SHAPE_FILE))['shapes']:
        F.use_shape(shape)
        d = os.path.join(out, 'tex', shape); os.makedirs(d, exist_ok=True)
        for r in rows:
            doc = F.Doc()
            for name, side in F.SIDE_NAMES.items():
                F.BROW_KINDS[r['brows']['kind']](doc, side, **F._side_params(r['brows'], name))
            svg = os.path.join(d, r['code'] + '.svg'); open(svg, 'w').write(doc.svg())
            subprocess.run(['rsvg-convert', '-w', '1024', '-h', '1024', svg, '-o', os.path.join(d, r['code'] + '.png')], check=True)
            shutil.copy(os.path.join(d, r['code'] + '.png'), os.path.join(d, r['code'] + '_b.png')); os.remove(svg)
    open(os.path.join(out, 'manifest.json'), 'w').write(json.dumps({'items': [{'code': r['code'], 'key': r['key'], 'name': r['name'], 'file': r['code'] + '-' + r['key']} for r in rows]}))


def measure(spec):
    from PIL import Image
    load = lambda p: np.asarray(Image.open(p).convert('RGB')).astype(int)
    dressed, bare = load(spec['dressed']), load(spec['bare'])
    lum = lambda a: 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    covered = (np.abs(dressed - bare).max(2) > spec['diffLevels']) & (lum(dressed) < spec['coverLumaRatio'] * lum(bare))
    key = np.array([0, 255, 0])
    out = {}
    for code, path in spec['brows'].items():
        ink = np.abs(load(path) - key).max(2) > spec['inkLevels']
        n = int(ink.sum())
        out[code] = {'ink': n, 'covered': int((ink & covered).sum()), 'visible': 1.0 if n == 0 else float(1 - (ink & covered).sum() / n)}
    print(json.dumps(out))


def lab(rgb):
    c = rgb / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    m = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ m.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def skin(spec):
    """median CIELAB of the cheek skin of each head in a still: lower half of the head disc, features and shadows dropped by luma"""
    from PIL import Image
    im = np.asarray(Image.open(spec['image']).convert('RGB')).astype(float)
    H, W, _ = im.shape
    yy, xx = np.mgrid[0:H, 0:W]
    luma = 0.2126 * im[..., 0] + 0.7152 * im[..., 1] + 0.0722 * im[..., 2]
    out = []
    for h in spec['heads']:
        d = np.hypot(xx - h['x'], yy - h['y']) / h['r']
        band = (d < spec['discMax']) & (yy - h['y'] > spec['yMin'] * h['r']) & (yy - h['y'] < spec['yMax'] * h['r']) & (luma > spec['lumaMin'])
        n = int(band.sum())
        if n < spec['minPixels']:
            out.append({'pixels': n, 'L': None, 'a': None, 'b': None}); continue
        L = np.median(lab(im[band]), axis=0)
        out.append({'pixels': n, 'L': float(L[0]), 'a': float(L[1]), 'b': float(L[2])})
    print(json.dumps(out))



if __name__ == '__main__':
    if sys.argv[1] == 'brows': brows(sys.argv[2])
    elif sys.argv[1] == 'skin': skin(json.loads(sys.argv[2]))
    else: measure(json.loads(sys.argv[2]))
