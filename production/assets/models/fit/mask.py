"""Object mask from one photo: python3 models/fit/mask.py --photo build/<stem>.jpg --seeds build/seeds-<stem>.json --out build
  [--ref <hand mask png>] [--preview <png>] [--method grabcut|graphcut] [--iters 4] [--work 640]
Writes <out>/mask-<stem>.png (white = object) and <out>/ignore-<stem>.png (white = pixels no check scores).
seeds-<stem>.json, in photo pixels:
  {"rect": [x0, y0, x1, y1],          the object lies inside; every pixel outside is background
   "fg": [[[x, y], ...], ...],        optional polylines (one point is a dot) surely on the object: tyres, dark trim, windows
   "fg_areas": [[[x, y], ...], ...],  optional filled polygons surely on the object: each tyre, a dark bumper, a black grille
   "bg": [[[x, y], ...], ...],        optional polylines surely not on the object: a car behind, a hedge line
   "bg_areas": [[[x, y], ...], ...],  optional filled polygons surely not on the object: the road shadow under the body and
                                      between the wheels (dark like the tyres, so a line is not enough), white wall behind white paint
   "ignore": [[[x, y], ...], ...],    optional polygons scored by no check: a sign the model lacks, a person in front
   "outline": [[x, y], ...],          optional hand trace of the object's outline: a trimap, the trace shrunk by "band" px
   "band": 8}                         is sure object, the trace grown by "band" px is the edge of sure background; GrabCut
                                      decides only the band (white paint on a white studio, floor shadows under the sill)
Method: GrabCut (Rother et al. 2004, "GrabCut: interactive foreground extraction using iterated graph cuts", SIGGRAPH).
--method grabcut (default) uses OpenCV's cv2.grabCut and stops with the install line when OpenCV is missing;
graphcut is the same loop in numpy and scipy (5-component colour GMMs per side, 8-neighbour contrast edges, min cut by
scipy.sparse.csgraph.maximum_flow), kept only for a machine without OpenCV: it loses dark lower bodies more often.
After the cut, holes inside the object are filled (windows that show the sky stay object), the bg seeds are applied again
(so a hole fill never swallows them), and only the parts that touch an fg seed, or else the largest part, are kept. --ref prints the IoU against a hand mask, ignore pixels excluded."""
import json, os, sys, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage, sparse
from scipy.cluster.vq import kmeans2
from scipy.sparse.csgraph import maximum_flow, breadth_first_order

a = dict(zip(sys.argv[1::2], sys.argv[2::2]))
photo, out = a['--photo'], a['--out']
stem = os.path.splitext(os.path.basename(photo))[0]
S = json.load(open(a['--seeds']))
im = Image.open(photo).convert('RGB'); W, H = im.size


def draw(shapes, poly, size, scale, width=1):
    m = Image.new('L', size, 0); d = ImageDraw.Draw(m)
    for s in shapes:
        pts = [(x * scale, y * scale) for x, y in s]
        if poly and len(pts) > 2: d.polygon(pts, fill=255)
        elif len(pts) == 1: d.ellipse([pts[0][0] - width, pts[0][1] - width, pts[0][0] + width, pts[0][1] + width], fill=255)
        else: d.line(pts, fill=255, width=width)
    return np.asarray(m) > 127


ignore_full = draw(S.get('ignore', []), True, (W, H), 1.0)
Image.fromarray((ignore_full * 255).astype(np.uint8)).save(f'{out}/ignore-{stem}.png')

k = min(1.0, float(a.get('--work', 640)) / max(W, H)); w, h = max(1, round(W * k)), max(1, round(H * k))
img = np.asarray(im.resize((w, h), Image.BILINEAR)).astype(float)
x0, y0, x1, y1 = [v * k for v in S['rect']]
inrect = np.zeros((h, w), bool); inrect[max(0, int(y0)):int(np.ceil(y1)), max(0, int(x0)):int(np.ceil(x1))] = True
fg = (draw(S.get('fg', []), False, (w, h), k, 3) | draw(S.get('fg_areas', []), True, (w, h), k)) & inrect
bg = draw(S.get('bg', []), False, (w, h), k, 3) | draw(S.get('bg_areas', []), True, (w, h), k) | ~inrect
if S.get('outline'):
    ol = draw([S['outline']], True, (w, h), k); bd = max(1, int(round(S.get('band', 8) * k)))
    fg |= ndimage.binary_erosion(ol, iterations=bd); bg |= ~ndimage.binary_dilation(ol, iterations=bd)
fg &= ~bg
method = a.get('--method', 'grabcut'); iters = int(a.get('--iters', 4))
if method == 'grabcut':
    try: import cv2
    except ImportError: raise SystemExit('mask.py: OpenCV missing. Install it: uv pip install --python <venv python> opencv-python-headless')

if method == 'grabcut':
    import cv2
    gc = np.full((h, w), cv2.GC_PR_FGD, np.uint8); gc[bg] = cv2.GC_BGD; gc[fg] = cv2.GC_FGD
    bgm, fgm = np.zeros((1, 65)), np.zeros((1, 65))
    cv2.grabCut(img[:, :, ::-1].astype(np.uint8), gc, None, bgm, fgm, iters, cv2.GC_INIT_WITH_MASK)
    lab = (gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD)
else:
    X = img.reshape(-1, 3)

    def gmm(px, n=5):
        px = px[np.random.default_rng(0).choice(len(px), min(len(px), 20000), replace=False)]
        _, lab_ = kmeans2(px, n, minit='++', seed=0)
        comps = []
        for c in range(n):
            q = px[lab_ == c]
            if len(q) < 10: continue
            cov = np.cov(q.T) + np.eye(3) * 4.0
            comps.append((len(q) / len(px), q.mean(0), np.linalg.inv(cov), np.log(np.linalg.det(cov))))
        return comps

    def nll(comps):
        ll = np.stack([np.log(wt) - 0.5 * (ld + np.einsum('ij,jk,ik->i', X - mu, ic, X - mu)) for wt, mu, ic, ld in comps])
        m = ll.max(0); return -(m + np.log(np.exp(ll - m).sum(0)))

    # n-links: 8 neighbours, weight gamma * exp(-beta |dz|^2) / dist (Rother et al. 2004, eq. 11, gamma 50)
    idx = np.arange(h * w).reshape(h, w); rows, cols, wts, diffs = [], [], [], []
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        A = img[0:h - dy, max(0, -dx):w - max(0, dx)]; B = img[dy:h, max(0, dx):w - max(0, -dx)]
        ia = idx[0:h - dy, max(0, -dx):w - max(0, dx)].ravel(); ib = idx[dy:h, max(0, dx):w - max(0, -dx)].ravel()
        d2 = ((A - B) ** 2).sum(-1).ravel(); diffs.append((ia, ib, d2, np.hypot(dy, dx)))
    beta = 1.0 / (2 * np.mean(np.concatenate([d[2] for d in diffs])) + 1e-9)
    for ia, ib, d2, dist in diffs:
        wv = 50.0 * np.exp(-beta * d2) / dist; rows += [ia, ib]; cols += [ib, ia]; wts += [wv, wv]
    N = h * w; s_, t_ = N, N + 1; INF = 10 ** 7; SC = 100
    lab = inrect.copy()
    for it in range(iters):
        Df, Db = nll(gmm(X[(lab & ~bg).ravel()])), nll(gmm(X[(~lab | bg).ravel()]))
        cs = np.where(fg.ravel(), INF, np.where(bg.ravel(), 0, Db * SC)).astype(np.int64)  # source side = object
        ct = np.where(bg.ravel(), INF, np.where(fg.ravel(), 0, Df * SC)).astype(np.int64)
        m = np.minimum(cs, ct); cs, ct = cs - m, ct - m  # same cut, smaller numbers
        pix = np.arange(N)
        r = np.concatenate(rows + [np.full(N, s_), pix]); c = np.concatenate(cols + [pix, np.full(N, t_)])
        v = np.concatenate([(x * SC).astype(np.int64) for x in wts] + [cs, ct])
        keep = v > 0
        C = sparse.csr_matrix((np.minimum(v[keep], INF).astype(np.int32), (r[keep], c[keep])), shape=(N + 2, N + 2))
        C.sum_duplicates()
        F = maximum_flow(C, s_, t_).flow
        R = (C - F).tocsr(); R.data = (R.data > 0).astype(np.int8); R.eliminate_zeros()
        reach = breadth_first_order(R, s_, directed=True, return_predecessors=False)
        new = np.zeros(N + 2, bool); new[reach] = True; new = new[:N].reshape(h, w)
        changed = (new != lab).mean(); lab = new
        print(f'graphcut iter {it + 1}: object {lab.mean():.3f} of the frame, changed {changed:.4f}')
        if changed < 0.001: break

lab = ndimage.binary_fill_holes(lab) & ~bg
cc, n = ndimage.label(lab)
if n > 1:
    hit = set(np.unique(cc[fg & lab])) - {0}
    keep = list(hit) if hit else [1 + int(np.argmax(ndimage.sum(lab, cc, range(1, n + 1))))]
    lab = np.isin(cc, keep)
full = np.asarray(Image.fromarray((lab * 255).astype(np.uint8)).resize((W, H), Image.BILINEAR)) > 127
Image.fromarray((full * 255).astype(np.uint8)).save(f'{out}/mask-{stem}.png')
print(f'mask {out}/mask-{stem}.png method {method} object {full.mean():.3f} of the frame; ignore {out}/ignore-{stem}.png {ignore_full.mean():.3f}')
if '--ref' in a:
    ref = np.asarray(Image.open(a['--ref']).convert('L')) > 127; ok = ~ignore_full
    print(f'IoU vs {os.path.basename(a["--ref"])}: {(full & ref & ok).sum() / (((full | ref) & ok).sum() or 1):.4f}')
if '--preview' in a:
    o = np.asarray(im).astype(float); o[~full] *= 0.35
    edge = full ^ ndimage.binary_erosion(full, iterations=2); o[edge] = [255, 0, 0]
    Image.fromarray(o.astype(np.uint8)).save(a['--preview'])
