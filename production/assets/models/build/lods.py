# Blender script: join lod-<n>.glb files of one object into one glb with nodes <name>-lod-<n>, one grey material slot per part.
# usage: sh models/build/blender.sh models/build/lods.py - -- --name <object name> --dir <dir with lod-0.glb ...> --glb <out.glb>
import bpy, sys, os, re
A = sys.argv[sys.argv.index('--') + 1:]
arg = lambda k: A[A.index(k) + 1]
name, d = arg('--name'), arg('--dir')
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
mats = {}
def clay(part):   # grey clay: one slot per part name, no colour (Look lane fills the slots, step 9b)
    if part not in mats:
        m = bpy.data.materials.new(part); m.use_nodes = True
        b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        b.inputs['Base Color'].default_value = (0.8, 0.8, 0.8, 1); b.inputs['Roughness'].default_value = 0.6
        mats[part] = m
    return mats[part]
i = 0
while os.path.exists(f'{d}/lod-{i}.glb'):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{d}/lod-{i}.glb')
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new(f'{name}-lod-{i}', None); bpy.context.scene.collection.objects.link(root)
    tris = 0
    for o in new:
        part = re.sub(r'\.\d{3}$', '', o.name)
        o.name = f'{part}-lod-{i}'
        if o.type == 'MESH':
            o.data.name = o.name; o.data.materials.clear(); o.data.materials.append(clay(part))
            tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
        if o.parent is None: o.parent = root
    print(f'LODS.join lod-{i} parts={sum(1 for o in new if o.type == "MESH")} tris={tris}')
    i += 1
bpy.ops.export_scene.gltf(filepath=arg('--glb'), export_apply=True, export_materials='EXPORT', export_yup=True)
print(f'LODS.join levels={i} slots={len(mats)}')
