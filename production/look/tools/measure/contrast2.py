#!/usr/bin/env python3
"""Contrast probe on the top 60 % of the frame (AC-look G175, G187). One mp4 per shot from argv.
Usage: contrast2.py [--max-still SECONDS] [--gate G187] SHOT.mp4 [SHOT2.mp4 ...]
Prints one JSON line per shot: the share of still samples, the longest still run in the top 60 % (2 fps, mean abs change < 2.0 of 255), where it starts.
Exit 0 when no still run is longer than --max-still (default 3.0 s); exit 1 with `FAIL <gate> <reason>` otherwise."""
import json, subprocess, sys
if "--help" in sys.argv or "-h" in sys.argv:
    print(__doc__)
    sys.exit(0)
import numpy as np

W, H = 90, 160


def fail(gate, why):
    print(f"FAIL {gate} {why}")
    sys.exit(1)


def main(argv):
    if "--help" in argv or "-h" in argv:
        print(__doc__)
        return 0
    key, gate, files = 3.0, "G187", []
    i = 0
    while i < len(argv):
        a = argv[i]
        if a in ("--max-still", "--gate"):
            if i + 1 >= len(argv):
                fail(gate, f"{a} needs a value")
            v = argv[i + 1]
            if a == "--gate":
                gate = v
            else:
                try: key = float(v)
                except ValueError: fail(gate, f"{a} needs a number, got {v}")
            i += 2
        else:
            files.append(a)
            i += 1
    if not files:
        fail(gate, "no mp4 given")
    bad = []
    for v in files:
        r = subprocess.run(["ffmpeg", "-v", "error", "-i", v, "-vf", f"fps=2,scale={W}:{H},format=gray", "-f", "rawvideo", "-"], capture_output=True)
        if r.returncode != 0 or not r.stdout:
            fail(gate, f"cannot decode {v}")
        g = np.frombuffer(r.stdout, np.uint8).reshape(-1, H, W).astype(float)
        top = g[:, : int(H * 0.6)]
        d = np.abs(np.diff(top, axis=0)).mean((1, 2)) if len(g) > 1 else np.zeros(0)
        st = d < 2.0
        best = cur = bs = 0
        for k, s in enumerate(st):
            cur = cur + 1 if s else 0
            if cur > best:
                best, bs = cur, k - cur + 1
        print(json.dumps(dict(v=v, still_frac=round(float(st.mean()), 3) if len(st) else 0.0, longest_still_s=best / 2, at=bs / 2)))
        if best / 2 > key:
            bad.append(f"{v} still run {best / 2}s from {bs / 2}s is longer than {key}s")
    if bad:
        fail(gate, "; ".join(bad))
    return 0


sys.exit(main(sys.argv[1:]))
