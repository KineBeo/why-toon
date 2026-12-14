import json, sys, colorsys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

D, P = sys.argv[1], json.loads(sys.argv[2])
def img(n): return np.asarray(Image.open(f'{D}/{n}.png').convert('RGB')).astype(float) / 255
def lin(a): return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def lum(a): return lin(a) @ [0.2126, 0.7152, 0.0722]
def car(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return ndi.binary_erosion(~((g > P['keyG']) & (g > r * P['keyRatio']) & (g > b * P['keyRatio'])), iterations=P['erodePx'])
out = {}

on, off, nog = img('side_on'), img('side_off'), img('side_nogaps')
m = car(on); cols = np.where(m.any(0))[0]; carLen = int(cols[-1] - cols[0] + 1)
seam = ndi.binary_dilation(np.abs(on - nog).max(2) > P['diffThr'], iterations=P['seamPadPx'])
streak = m & (lum(on) - lum(off) > P['streakLum'])
out['M1'] = {'carPx': int(m.sum()), 'streakPx': int(streak.sum()), 'share': float(streak.sum() / m.sum())}
band = ndi.binary_closing(streak & ~seam, structure=np.ones((1, P['bridgePx'])))
lab, n = ndi.label(band); best = (0, 0.0)
for i in range(1, n + 1):
    ys, xs = np.where(lab == i); ext = int(xs.max() - xs.min() + 1); thick = len(xs) / ext
    if thick >= P['bandMinThickPx'] and ext > best[0]: best = (ext, thick)
out['M3'] = {'carLengthPx': carLen, 'bandLengthPx': best[0], 'bandThickPx': round(best[1], 2), 'share': best[0] / carLen, 'seamPxMasked': int((streak & seam).sum())}

c_on, c_nog = img('close_on'), img('close_nogaps')
gap = car(c_on) & (np.abs(c_on - c_nog).max(2) > P['diffThr'])
lab, n = ndi.label(gap); widths = []
dt = ndi.distance_transform_edt(gap)
ridge = gap & (dt >= ndi.maximum_filter(dt, size=3))
for i in range(1, n + 1):
    ys, xs = np.where(lab == i)
    if len(xs) < P['gapMinAreaPx']: continue
    pts = np.stack([xs, ys], 1).astype(float); pts -= pts.mean(0)
    ev, evec = np.linalg.eigh(np.cov(pts.T)); ax = pts @ evec[:, -1]
    if ax.max() - ax.min() + 1 < P['gapMinLenPx']: continue
    widths.append(float(2 * np.median(dt[ridge & (lab == i)]) - 1))
out['S6'] = {'gaps': len(widths), 'widthsPx': [round(w, 2) for w in widths], 'minPx': min(widths) if widths else 0}

q = img('q_on'); mq = car(q)
hsv = np.array([colorsys.rgb_to_hsv(*p) for p in q[mq]])
paint = (hsv[:, 1] >= P['paintSatMin']) & ((hsv[:, 0] * 360 <= P['paintHue'][1]) & (hsv[:, 0] * 360 >= P['paintHue'][0]))
h, v = hsv[paint, 0], hsv[paint, 2]; lo, hi = np.quantile(v, [P['valueQ'], 1 - P['valueQ']])
def mh(sel): a = h[sel] * 2 * np.pi; return float(np.degrees(np.arctan2(np.sin(a).mean(), np.cos(a).mean())) % 360)
lit, sh = mh(v >= hi), mh(v <= lo); shift = (sh - lit + 180) % 360 - 180
out['C2'] = {'paintPx': int(paint.sum()), 'litHue': round(lit, 1), 'shadowHue': round(sh, 1), 'shiftDeg': round(shift, 1)}
print(json.dumps(out))
