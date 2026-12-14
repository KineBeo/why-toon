#!/bin/sh
# Self-test of models/repro.sh step 1: a stand-in Blender tries to read the golden glb at its REAL path under LIB
# during both builds. Caught = the read is denied in both builds, the probe line passes, the mode is restored after.
# usage: sh models/repro-selftest.sh <scratch dir>     prints SELFTEST lines; exit 0 = every plant caught
set -u
M=$(cd "$(dirname "$0")" && pwd); T=$1; rm -rf "$T"; mkdir -p "$T/lib/props"
printf 'golden bytes\n' > "$T/lib/props/g.glb"; chmod 644 "$T/lib/props/g.glb"; cp "$T/lib/props/g.glb" "$T/src.glb"
SHA=$(shasum -a 256 "$T/src.glb" | cut -c1-64)
printf '{"golden":{"glb":"props/g.glb","glb_sha256":"%s"},"checks":{"mutants":[]}}\n' "$SHA" > "$T/object.json"
cat > "$T/fake-blender.sh" <<'FB'
# stand-in for blender.sh: args "<script> - -- --object O --glb OUT"; tries the real golden path, then writes the replay
out=; while [ $# -gt 0 ]; do [ "$1" = --glb ] && out=$2; shift; done
if cat "$PROBE" >/dev/null 2>&1; then echo "BUILD READ the golden glb"; else echo "BUILD DENIED the golden glb"; fi
[ -n "$out" ] && cp "$SRC" "$out"
FB
LOG=$T/repro.log
PROBE=$T/lib/props/g.glb SRC=$T/src.glb REPRO_BL="sh $T/fake-blender.sh" REPRO_STOP_AFTER_REPLAY=1 LIB=$T/lib ORACLE=/dev/null OUT=$T/out \
  sh "$M/repro.sh" "$T/object.json" none > "$LOG" 2>&1
denied=$(cat "$T"/out/sandbox/run*.log 2>/dev/null | grep -c 'BUILD DENIED'); mode=$(python3 -c "import os,sys;print(oct(os.stat(sys.argv[1]).st_mode & 0o777)[2:])" "$T/lib/props/g.glb")
c=0
[ "$denied" = 2 ] && { echo "SELFTEST golden-read-during-build: CAUGHT (both builds denied)"; c=$((c+1)); } || echo "SELFTEST golden-read-during-build: MISSED ($denied of 2 builds denied; $LOG)"
grep -q 'unreadable during both builds PASS' "$LOG" && grep -q 'MODEL.replay.run1 .* PASS' "$LOG" && { echo "SELFTEST probe-same-path: CAUGHT"; c=$((c+1)); } || echo "SELFTEST probe-same-path: MISSED ($LOG)"
[ "$mode" = 644 ] && { echo "SELFTEST mode-restored: CAUGHT (644)"; c=$((c+1)); } || echo "SELFTEST mode-restored: MISSED (mode $mode)"
echo "SELFTEST caught $c of 3"; [ $c -eq 3 ]
