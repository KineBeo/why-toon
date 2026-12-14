#!/bin/sh
# Clay renders of a hero: sh models/build/clay.sh <model.glb> <clay dir> [<golden glb>]
# <clay dir>/front.png, side.png, rear.png, three-quarter.png, turntable.mp4 (6 s, 30 fps, one turn, whole object in frame) and,
# with a golden glb, side-by-side.mp4 (this turntable left, the golden's right, same camera rule). Prints CLAY lines.
set -eu
M=$(cd "$(dirname "$0")/.." && pwd); G=$1; OUT=$2; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; mkdir -p "$OUT"
sh "$M/build/blender.sh" "$M/build/clay.py" - -- --glb "$G" --out "$T/a" 2>&1 | grep '^CLAY' || true
for v in front side rear three-quarter; do cp "$T/a/$v.png" "$OUT/"; done
ffmpeg -loglevel error -y -framerate 30 -i "$T/a/turn/%04d.png" -c:v libx264 -pix_fmt yuv420p "$OUT/turntable.mp4"
if [ $# -ge 3 ]; then
  sh "$M/build/blender.sh" "$M/build/clay.py" - -- --glb "$3" --out "$T/b" 2>&1 | grep '^CLAY' || true
  ffmpeg -loglevel error -y -framerate 30 -i "$T/a/turn/%04d.png" -framerate 30 -i "$T/b/turn/%04d.png" -filter_complex hstack -c:v libx264 -pix_fmt yuv420p "$OUT/side-by-side.mp4"
fi
for f in "$OUT"/*.mp4; do echo "CLAY.video $f seconds=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f")"; done
