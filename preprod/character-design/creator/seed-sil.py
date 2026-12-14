# AC-6 silhouette maths for creator/seed-test.mjs. Masks: a pixel belongs to the figure when the render with the figure
# differs from the same render with the figure hidden (hero=0) by more than DIFF levels in any channel, then a 5 px opening drops shadow speckle.
#   seed-sil.py masks <spec.json> <out.json>   spec: {"cells":[{"id","with","without"}], "sheet", "blind", "order"}
import json, sys, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
DIFF = 36
def mask(a, b):
    A = np.asarray(Image.open(a).convert('RGB')).astype(int); B = np.asarray(Image.open(b).convert('RGB')).astype(int)
    m = Image.fromarray(((np.abs(A - B).max(axis=2) > DIFF) * 255).astype(np.uint8))
    return np.asarray(m.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))) > 127   # opening: drops shadow speckle
def iou(m, n): u = (m | n).sum(); return float((m & n).sum() / u) if u else 1.0
def sheet(masks, order, labels, out, pad=12):
    ys, xs = np.where(np.any(np.stack([masks[i] for i in order]), axis=0)); H, W = masks[order[0]].shape; y0, y1, x0, x1 = max(0, ys.min() - pad), min(H, ys.max() + pad), max(0, xs.min() - pad), min(W, xs.max() + pad)
    w, h = x1 - x0, y1 - y0; lab = 40 if labels else 0
    img = Image.new('RGB', (w * len(order), h + lab), 'white'); d = ImageDraw.Draw(img)
    try: font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 26)
    except Exception: font = ImageFont.load_default()
    for k, i in enumerate(order):
        cell = np.where(masks[i][y0:y1, x0:x1], 0, 255).astype(np.uint8); img.paste(Image.fromarray(cell).convert('RGB'), (k * w, 0))
        if labels: d.text((k * w + w // 2 - 10, h + 6), labels[k], fill='black', font=font)
    img.save(out)
if __name__ == '__main__':
    spec = json.load(open(sys.argv[2])); M = {c['id']: mask(c['with'], c['without']) for c in spec['cells']}
    for a, b in spec.get('clone', []): M[b] = M[a].copy()   # mutant: one role takes another's shape
    ids = [c['id'] for c in spec['cells']]
    pairs = [[a, b, round(iou(M[a], M[b]), 4)] for i, a in enumerate(ids) for b in ids[i + 1:]]
    area = {i: int(M[i].sum()) for i in ids}
    if spec.get('sheet'): sheet(M, ids, None, spec['sheet'])
    if spec.get('blind'): sheet(M, spec['order'], [str(k + 1) for k in range(len(ids))], spec['blind'])
    json.dump({'pairs': pairs, 'area': area}, open(sys.argv[3], 'w'), indent=1)
