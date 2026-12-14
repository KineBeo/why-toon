import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

shown, hidden, noink, lx, ly, mask_thr = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]), float(sys.argv[5]), int(sys.argv[6])
P = json.loads(sys.argv[7])
a = np.asarray(Image.open(shown).convert('RGB')).astype(int)
b = np.asarray(Image.open(hidden).convert('RGB')).astype(int)
luma = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
mask = np.abs(a - b).max(2) > mask_thr
mask = ndi.binary_opening(mask, iterations=1)
c = np.asarray(Image.open(noink).convert('RGB')).astype(int)
inkpix = ndi.binary_opening(np.abs(a - c).max(2) > mask_thr, iterations=0) if False else (np.abs(a - c).max(2) > mask_thr)
H, W = mask.shape
soft = ndi.gaussian_filter(mask.astype(float), 2.0)
gy, gx = np.gradient(soft)
edge = mask & ~ndi.binary_erosion(mask, iterations=1)
m = P['edgeMarginPx']
edge[:m, :] = edge[-m:, :] = False
edge[:, :m] = edge[:, -m:] = False
ys, xs = np.nonzero(edge)
L = np.array([lx, -ly]) / (np.hypot(lx, ly) + 1e-9)
lit, shadow = [], []
for y, x in zip(ys, xs):
    n = np.array([-gx[y, x], -gy[y, x]])
    nn = np.hypot(*n)
    if nn < P['minGradient']:
        continue
    n /= nn
    t = 0
    for s in range(1, P['searchPx']):
        px, py = int(round(x - n[0] * s)), int(round(y - n[1] * s))
        if not (0 <= px < W and 0 <= py < H) or not inkpix[py, px]:
            break
        t += 1
    d = float(n @ L)
    if d > P['litCosine']:
        lit.append(t)
    elif d < -P['litCosine']:
        shadow.append(t)
ratio = (np.mean(shadow) / max(np.mean(lit), P['minLitMeanPx'])) if lit and shadow else 0.0
print(json.dumps(dict(mean_luma=float(luma.mean()), luma_std=float(luma.std()), subject_share=float(mask.mean()),
                      ink_ratio=float(ratio), lit_px=len(lit), shadow_px=len(shadow), lit_mean=float(np.mean(lit)) if lit else 0, shadow_mean=float(np.mean(shadow)) if shadow else 0)))
