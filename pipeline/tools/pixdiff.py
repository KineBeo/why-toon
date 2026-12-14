# pixdiff.py A B MEAN_MAX PX_THR PCT_MAX : AC-13 {NOISE} per image. Lists BOTH folders: a frame missing in B or extra in B fails.
# Each image: mean |diff| <= MEAN_MAX and share of pixels off by > PX_THR <= PCT_MAX %.
import sys, os, numpy as np
from PIL import Image
A, B = sys.argv[1], sys.argv[2]; MM, THR, PM = float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5])
ls = lambda d: sorted(os.path.relpath(os.path.join(r, f), d) for r, _, fs in os.walk(d) for f in fs if f.lower().endswith(('.jpg', '.jpeg', '.png')))
a, b = ls(A), ls(B); bad = 0; worst = (0.0, 0.0, '')
for r in sorted(set(a) - set(b)): print(f"MISSING in B {r}"); bad += 1
for r in sorted(set(b) - set(a)): print(f"EXTRA in B {r}"); bad += 1
for r in sorted(set(a) & set(b)):
    x = np.asarray(Image.open(os.path.join(A, r)).convert('RGB'), float); y = np.asarray(Image.open(os.path.join(B, r)).convert('RGB'), float)
    if x.shape != y.shape: print(f"OVER {r} size {x.shape} vs {y.shape}"); bad += 1; continue
    m = abs(x - y); mean = m.mean(); big = (m.max(2) > THR).mean() * 100; over = mean > MM or big > PM
    print(f"{'OVER ' if over else ''}{r:24s} mean {mean:.3f}  px>{THR:g}: {big:.3f}%"); bad += over; worst = max(worst, (mean, big, r))
print(f"PIXDIFF {'FAIL' if bad else 'PASS'} A {len(a)} files, B {len(b)} files, {bad} bad, worst mean {worst[0]:.3f} px {worst[1]:.3f}% ({worst[2]})")
sys.exit(1 if bad or not a else 0)
