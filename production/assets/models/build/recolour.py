"""Recolour mode (for the look lane, not the asset lane): copy a finished grey model.glb with a colour per material slot.
usage: python models/build/recolour.py --glb <model.glb> --colours '{"paint": [r, g, b]}' --out <caller's folder>/<name>.glb
Colours are linear 0..1 base colours set on the named slots; every other slot, the geometry and the node names stay as they are.
Never write into the model's version folder. Check: the output's material slot names equal the input's, in the same order;
a colour for a slot the model lacks is an error."""
import json, os, struct, sys

a = dict(zip(sys.argv[1::2], sys.argv[2::2])); col = json.loads(a['--colours'])
if os.path.dirname(os.path.abspath(a['--out'])) == os.path.dirname(os.path.abspath(a['--glb'])):
    sys.exit('recolour.py: --out must be in the caller\'s own folder, not beside the model')
b = open(a['--glb'], 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); rest = b[20 + n:]
names = [m.get('name') for m in g.get('materials', [])]
miss = sorted(set(col) - set(names))
if miss: sys.exit(f'recolour.py: no slot {miss} in {a["--glb"]} (slots: {names})')
for m in g['materials']:
    if m.get('name') in col:
        pbr = m.setdefault('pbrMetallicRoughness', {}); alpha = pbr.get('baseColorFactor', [1, 1, 1, 1])[3]
        pbr['baseColorFactor'] = list(col[m['name']])[:3] + [alpha]
j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * ((4 - len(j) % 4) % 4)
out = b[:12] + struct.pack('<I', len(j)) + b'JSON' + j + rest; out = out[:8] + struct.pack('<I', len(out)) + out[12:]
open(a['--out'], 'wb').write(out)
o = open(a['--out'], 'rb').read(); g2 = json.loads(o[20:20 + struct.unpack('<I', o[12:16])[0]])
same = [m.get('name') for m in g2.get('materials', [])] == names
print('MODEL.recolour', 'PASS' if same else 'FAIL', f'{len(names)} slots, names {"match" if same else "differ"}; recoloured {sorted(col)} -> {a["--out"]}')
sys.exit(0 if same else 1)
