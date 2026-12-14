#!/bin/sh
# Render one shot at review size: sh my-styles/why-toon/characters/tools/render.sh <shot> [out.mp4]
# 480x854, 30 fps, the shot's duration; a shot with a "mix" gets its sound mixed and muxed. Output defaults to $OUT_DIR/<shot>.mp4 (tools/paths.json).
set -e
HERE=$(cd "$(dirname "$0")" && pwd); CHAR=$(dirname "$HERE")
OUT_DIR=$(node "$HERE/paths.mjs"); LIB=$(node "$HERE/paths.mjs" lib)
P=${1:?usage: render.sh <shot> [out.mp4]}; OUT=${2:-$OUT_DIR/$P.mp4}; mkdir -p "$(dirname "$OUT")" "$OUT_DIR"
PY=python3; [ -x "$LIB/.venv/bin/python" ] && PY="$LIB/.venv/bin/python"
VID="$OUT_DIR/$P.video.mp4"
cd "$LIB"; node core/render/video.mjs "${CHAR#$LIB/}" --q "shot=$P" --fps 30 --workers 3 --size 480x854 --out "$VID"
MIX=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$CHAR/shots/$P.json','utf8')).mix||'')")
if [ -n "$MIX" ]; then
  mkdir -p "$OUT_DIR/$P.mix"; GATE_OUT="$OUT_DIR/$P.mix" "$PY" "$CHAR/$MIX"
  sh core/render/mux.sh "$VID" "$OUT_DIR/$P.mix/mix.wav" "$OUT" 30 0
else cp "$VID" "$OUT"; fi
echo "$OUT"
