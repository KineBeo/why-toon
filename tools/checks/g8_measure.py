#!/usr/bin/env python3
# G8 measure: per frame, the % of pixels that changed against the previous frame, with a horizontal band masked (the subtitles).
# Prints JSON {w,h,mask_rows,fps,frames,pct:[...]} (pct[i] = change between frame i-1 and i, pct[0] = 0).
import argparse, json, subprocess, sys
import numpy as np
ap = argparse.ArgumentParser()
ap.add_argument('--reel', required=True); ap.add_argument('--w', type=int, required=True); ap.add_argument('--h', type=int, required=True)
ap.add_argument('--mask-y0', type=int, required=True); ap.add_argument('--mask-y1', type=int, required=True)
ap.add_argument('--mask-ref-h', type=int, required=True)  # the frame height the band is given at: the band is scaled to --h
ap.add_argument('--thr', type=int, required=True); ap.add_argument('--fps', type=float, required=True)
a = ap.parse_args()
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', a.reel, '-vf', f'scale={a.w}:{a.h}', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], stdout=subprocess.PIPE)
y0, y1 = int(a.mask_y0 * a.h / a.mask_ref_h), int(np.ceil((a.mask_y1 + 1) * a.h / a.mask_ref_h)) - 1  # rows y0..y1 at --h
n = a.w * a.h; keep = np.ones((a.h, a.w), bool); keep[y0:y1 + 1, :] = False; k = int(keep.sum())
prev = None; pct = []
while True:
    b = p.stdout.read(n)
    if len(b) < n: break
    f = np.frombuffer(b, np.uint8).reshape(a.h, a.w).astype(np.int16)
    pct.append(0.0 if prev is None else float(((np.abs(f - prev) > a.thr) & keep).sum()) * 100.0 / k)
    prev = f
json.dump({'w': a.w, 'h': a.h, 'mask_rows': [y0, y1], 'fps': a.fps, 'frames': len(pct), 'pct': [round(x, 4) for x in pct]}, sys.stdout)
