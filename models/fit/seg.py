import numpy as np, sys, json
from PIL import Image, ImageDraw
from scipy import ndimage as nd
E = json.load(open('fit/mask-edits.json'))
for n, e in E['photos'].items():
    a = np.asarray(Image.open(f'ref/{n}.jpg').convert('RGB')).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx = np.maximum(np.maximum(r, g), b); mn = np.minimum(np.minimum(r, g), b)
    t = e.get('neutral', E['neutral']['value'])
    neut = ((mx - mn) <= t['chroma']) & (mx >= t['minV'])
    lab, _ = nd.label(neut)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    car = ~np.isin(lab, list(border))
    car = nd.binary_opening(car, iterations=t['open'])
    lab2, k = nd.label(car); sizes = nd.sum(car, lab2, range(1, k + 1)); car = lab2 == (1 + np.argmax(sizes))
    car = nd.binary_fill_holes(car)
    ig = Image.new('L', car.shape[::-1], 0); cf = Image.new('L', car.shape[::-1], 0); bg = Image.new('L', car.shape[::-1], 0)
    for poly in e.get('ignore', []): ImageDraw.Draw(ig).polygon([tuple(p) for p in poly], fill=255)
    for poly in e.get('car', []): ImageDraw.Draw(cf).polygon([tuple(p) for p in poly], fill=255)
    for poly in e.get('bg', []): ImageDraw.Draw(bg).polygon([tuple(p) for p in poly], fill=255)
    car = (car | (np.asarray(cf) > 127)) & ~(np.asarray(bg) > 127)
    ig = np.asarray(ig) > 127
    Image.fromarray((car * 255).astype(np.uint8)).save(f'work/mask-{n}.png'); Image.fromarray((ig * 255).astype(np.uint8)).save(f'work/ignore-{n}.png')
    o = a.copy(); o[~car] = (o[~car] * 0.3 + np.array([255, 0, 0]) * 0.7).astype(int); o[ig] = (o[ig] * 0.5 + np.array([0, 0, 255]) * 0.5).astype(int)
    Image.fromarray(o.astype(np.uint8)).save(f'work/maskov-{n}.png')
    print(n, round(car.mean(), 3))
