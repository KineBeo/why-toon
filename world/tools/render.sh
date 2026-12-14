#!/bin/sh
# Render one place through the engine at review size: sh my-styles/why-toon/world/tools/render.sh <place> [out.mp4]
# 480x854, 30 fps, the spec's duration, no sound. Runs from anywhere; output defaults to world/out/<place>.mp4.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); WORLD=$(dirname "$HERE"); LIB=$WORLD
while [ ! -f "$LIB/core/render/video.mjs" ]; do LIB=$(dirname "$LIB"); [ "$LIB" = / ] && { echo "no library root above $WORLD"; exit 2; }; done
P=${1:?usage: render.sh <place> [out.mp4]}; OUT=${2:-$WORLD/out/$P.mp4}; mkdir -p "$(dirname "$OUT")"
cd "$LIB"; node core/render/video.mjs "${WORLD#$LIB/}" --q "place=$P" --fps 30 --workers 4 --size 480x854 --out "$OUT"
echo "$OUT"
