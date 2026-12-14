"""Edge density of a video or of still images.

Usage: python3 measure-edge.py <video-or-image> [more images ...]
Prints one line per input: `<path> edge_density_pct <x>`.

Math (same as the a1 factor measure): ffmpeg fps=1, scale 270:480, gray;
PIL FIND_EDGES; share of pixels > 40; mean over frames; x100; round 2.
"""
import subprocess
import sys

import numpy as np
from PIL import Image, ImageFilter

W, H = 270, 480
IMAGE_EXT = ('.png', '.jpg', '.jpeg', '.webp', '.bmp')


def frames(path):
    vf = 'scale=%d:%d,format=gray' % (W, H)
    if not path.lower().endswith(IMAGE_EXT):
        vf = 'fps=1,' + vf
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-vf', vf, '-f', 'rawvideo', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, H, W)


def edge_density_pct(path):
    edge = [float((np.array(Image.fromarray(a).filter(ImageFilter.FIND_EDGES)) > 40).mean()) for a in frames(path)]
    return round(100 * float(np.mean(edge)), 2)


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    for p in sys.argv[1:]:
        print(p, 'edge_density_pct', edge_density_pct(p))
