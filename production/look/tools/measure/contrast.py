#!/usr/bin/env python3
"""Contrast and static-run probe (AC-look G175, G209, G47). One mp4 per shot from argv.
Usage: contrast.py [--min N] [--max N] [--gate G175] SHOT.mp4 [SHOT2.mp4 ...]
Prints one JSON line per shot with the luma std median (8-bit luma std, frames sampled at 2 fps, 90x160) and the longest static run.
Exit 0 when every shot's luma std median is inside [min, max]; exit 1 with `FAIL <gate> <reason>` otherwise.
The key comes from params.json (look.s09.k03_value_contrast_per_shot.n1 and .n2); the defaults 38 and 56 are the SOP library values.
No mask, grade or focus measure here."""
import json, subprocess, sys
if "--help" in sys.argv or "-h" in sys.argv:
    print(__doc__)
    sys.exit(0)
import numpy as np

W, H = 90, 160


def usage_fail(gate, why):
    print(f"FAIL {gate} {why}")
    sys.exit(1)


def main(argv):
    if "--help" in argv or "-h" in argv:
        print(__doc__)
        return 0
    lo, hi, gate, files = 38.0, 56.0, "G175", []
    i = 0
    while i < len(argv):
        a = argv[i]
        if a in ("--min", "--max", "--gate"):
            if i + 1 >= len(argv):
                usage_fail(gate, f"{a} needs a value")
            v = argv[i + 1]
            try:
                if a == "--min": lo = float(v)
                elif a == "--max": hi = float(v)
                else: gate = v
            except ValueError:
                usage_fail(gate, f"{a} needs a number, got {v}")
            i += 2
        else:
            files.append(a)
            i += 1
    if not files:
        usage_fail(gate, "no mp4 given")
    bad = []
    for v in files:
        r = subprocess.run(["ffmpeg", "-v", "error", "-i", v, "-vf", f"fps=2,scale={W}:{H},format=gray", "-f", "rawvideo", "-"], capture_output=True)
        if r.returncode != 0 or not r.stdout:
            usage_fail(gate, f"cannot decode {v}")
        g = np.frombuffer(r.stdout, np.uint8).reshape(-1, H, W).astype(float)
        std = g.std((1, 2))
        med = float(np.median(std))
        d = np.abs(np.diff(g, axis=0)).mean((1, 2)) if len(g) > 1 else np.zeros(0)
        best = cur = 0
        for s in (d < 1.0):
            cur = cur + 1 if s else 0
            best = max(best, cur)
        print(json.dumps(dict(v=v, dur=len(g) / 2, luma_std_med=round(med, 1), longest_static_s=best / 2)))
        if not (lo <= med <= hi):
            bad.append(f"{v} luma std median {med:.1f} outside {lo} to {hi}")
    if bad:
        usage_fail(gate, "; ".join(bad))
    return 0


sys.exit(main(sys.argv[1:]))
