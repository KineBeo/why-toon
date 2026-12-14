#!/bin/sh
# Three levels of detail in one grey clay glb: sh models/build/lods.sh <object.json> <model.glb>
# LOD n = build.py at object.lod[n].level with subsurf = cage subsurf - object.lod[n].subsurf_drop (at least 1; it overrides part subsurf values);
# subsurf_drop 0 keeps the cage's own subsurf and every part's override, so LOD 0 equals the checked build.
# Default when object.json has no "lod": tertiary/0, secondary/1, primary/1 (every level of the cage, finest first).
# Then build/lods.py joins them under the nodes <name>-lod-0, -lod-1, -lod-2, gives every part one grey material slot named
# after the part (step 9a: named parts, material slots, no colour) and writes the glb. Prints LODS lines.
set -eu
M=$(cd "$(dirname "$0")/.." && pwd); O=$(cd "$(dirname "$1")" && pwd)/$(basename "$1"); OUT=$2
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
python3 - "$O" > "$T/plan" <<'PY'
import json, os, sys
O = json.load(open(sys.argv[1])); C = json.load(open(os.path.join(os.path.dirname(sys.argv[1]), O['cage'])))
s = C['params']['subsurf']; s = s['value'] if isinstance(s, dict) else s
L = O.get('lod', {}).get('levels') or [{'level': 'tertiary', 'subsurf_drop': 0}, {'level': 'secondary', 'subsurf_drop': 1}, {'level': 'primary', 'subsurf_drop': 1}]
for i, l in enumerate(L): print(i, l['level'], max(1, s - l['subsurf_drop']) if l.get('subsurf_drop') else 'cage')   # drop 0: the cage's own subsurf, part overrides kept
PY
while read -r i lv ss; do
  SS=; [ "$ss" = cage ] || SS="--subsurf $ss"
  sh "$M/build/blender.sh" "$M/build/build.py" - -- --object "$O" --level "$lv" $SS --glb "$T/lod-$i.glb" > "$T/lod-$i.log" 2>&1 || { tail -5 "$T/lod-$i.log"; exit 1; }
  echo "LODS.build lod-$i level=$lv subsurf=$ss"
done < "$T/plan"
NAME=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['name'])" "$O")
sh "$M/build/blender.sh" "$M/build/lods.py" - -- --name "$NAME" --dir "$T" --glb "$OUT" 2>&1 | grep '^LODS' || true
[ -f "$OUT" ] && echo "LODS.out $OUT sha256=$(shasum -a 256 "$OUT" | cut -c1-64)"
