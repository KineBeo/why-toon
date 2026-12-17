#!/usr/bin/env python3
"""Per-frame pixel difference of two folders of png frames (AC-look G190, G191, G75, G204).
Usage: pixdiff.py --max-mean N [--max-big-pct N] [--gate G75] FOLDER_A FOLDER_B
Frames are the .png files of A, matched by relative name in B. Prints per frame: mean abs difference (0 to 255) and the share of pixels whose largest channel differs by more than 24.
Exit 0 when the worst mean is <= --max-mean (and, if given, the worst big-difference share <= --max-big-pct); exit 1 with `FAIL <gate> <reason>` above the bound,
when A holds no png, or when a frame is missing in B. The bound comes from params.json; it has no default."""
import os, sys
if "--help" in sys.argv or "-h" in sys.argv:
    print(__doc__)
    sys.exit(0)
import numpy as np
from PIL import Image


def fail(gate, why):
    print(f"FAIL {gate} {why}")
    sys.exit(1)


def main(argv):
    if "--help" in argv or "-h" in argv:
        print(__doc__)
        return 0
    gate, max_mean, max_big, pos = "G75", None, None, []
    i = 0
    while i < len(argv):
        a = argv[i]
        if a in ("--max-mean", "--max-big-pct", "--gate"):
            if i + 1 >= len(argv):
                fail(gate, f"{a} needs a value")
            v = argv[i + 1]
            if a == "--gate":
                gate = v
            else:
                try: x = float(v)
                except ValueError: fail(gate, f"{a} needs a number, got {v}")
                if a == "--max-mean": max_mean = x
                else: max_big = x
            i += 2
        else:
            pos.append(a)
            i += 1
    if len(pos) != 2:
        fail(gate, "usage: pixdiff.py --max-mean N FOLDER_A FOLDER_B")
    if max_mean is None:
        fail(gate, "--max-mean is required (the bound comes from the key)")
    A, B = pos
    worst_mean, worst_big, worst_name, n = 0.0, 0.0, "", 0
    for d, _, fs in os.walk(A):
        for f in sorted(fs):
            if not f.lower().endswith(".png"):
                continue
            r = os.path.relpath(os.path.join(d, f), A)
            pb = os.path.join(B, r)
            if not os.path.exists(pb):
                fail(gate, f"{r} missing in {B}")
            a = np.asarray(Image.open(os.path.join(A, r)).convert("RGB"), float)
            b = np.asarray(Image.open(pb).convert("RGB"), float)
            if a.shape != b.shape:
                fail(gate, f"{r} size differs {a.shape} vs {b.shape}")
            m = np.abs(a - b)
            mean, big = float(m.mean()), float((m.max(2) > 24).mean() * 100)
            print(f"{r:24s} mean {mean:.3f}  px>24: {big:.3f}%")
            n += 1
            if mean > worst_mean:
                worst_mean, worst_name = mean, r
            worst_big = max(worst_big, big)
    if n == 0:
        fail(gate, f"no png frames in {A}")
    print(f"WORST mean {worst_mean:.3f} ({worst_name}) px>24 {worst_big:.3f}% over {n} frames")
    if worst_mean > max_mean:
        fail(gate, f"worst mean {worst_mean:.3f} above {max_mean} at {worst_name}")
    if max_big is not None and worst_big > max_big:
        fail(gate, f"worst px>24 share {worst_big:.3f}% above {max_big}%")
    return 0


sys.exit(main(sys.argv[1:]))
