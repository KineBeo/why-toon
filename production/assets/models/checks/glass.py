"""Glass check: a hero model has no glass. Window frames, surrounds and seals stay; the daylight opening stays empty, so the
inside and the characters show. A glass look belongs to the look lane, never to model geometry.
usage: python models/checks/glass.py <model.glb>
FAIL when a node, mesh or material name contains "glass", or a material is transparent (alphaMode BLEND or MASK, or a base
colour alpha below 1, or a transmission extension)."""
import json, struct, sys

b = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); bad = []
for sect in ('nodes', 'meshes', 'materials'):
    bad += [f"{sect.rstrip("s")} {x['name']} (name)" for x in g.get(sect, []) if 'glass' in x.get('name', '').lower()]
for m in g.get('materials', []):
    pbr = m.get('pbrMetallicRoughness', {}); alpha = pbr.get('baseColorFactor', [1, 1, 1, 1])[3]
    if m.get('alphaMode', 'OPAQUE') != 'OPAQUE' or alpha < 1 or 'KHR_materials_transmission' in m.get('extensions', {}):
        bad.append(f"material {m.get('name')} (transparent: alphaMode {m.get('alphaMode', 'OPAQUE')}, alpha {alpha})")
print('MODEL.glass', 'FAIL' if bad else 'PASS', f'{len(g.get("nodes", []))} nodes, {len(g.get("materials", []))} materials; bad: {bad or 0}')
sys.exit(1 if bad else 0)
