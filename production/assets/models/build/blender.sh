#!/bin/sh
# usage: sh models/build/blender.sh <script.py> [blend file or -] -- <script args>
# Runs the pinned Blender headless (factory startup, fixed hash seed). Refuses a different Blender build.
set -e
H=$(cd "$(dirname "$0")" && pwd)
PIN=$H/blender.json
B=${BLENDER:-$(python3 -c "import json;print(json.load(open('$PIN'))['app'])")}
WANT=$(python3 -c "import json;print(json.load(open('$PIN'))['hash'])")
"$B" --version 2>/dev/null | grep -q "$WANT" || { echo "BLENDER FAIL: $B is not the pinned build $WANT"; exit 3; }
S=$1; shift; F=$1; shift
export PYTHONHASHSEED=0
if [ "$F" = "-" ]; then exec "$B" -b --factory-startup -noaudio -P "$S" "$@"; else exec "$B" -b --factory-startup -noaudio "$F" -P "$S" "$@"; fi
