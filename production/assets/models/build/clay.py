# Blender script: grey clay renders of a glb (LOD 0 only when the glb has <name>-lod-<n> nodes), whole object in frame.
# usage: sh models/build/blender.sh models/build/clay.py - -- --glb <model.glb> --out <dir> [--size 480x854] [--frames 180]
# Writes <out>/front.png, side.png, rear.png, three-quarter.png and <out>/turn/0000.png ... (one turn; build/clay.sh makes the mp4).
import bpy, sys, os, math, re
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]
arg = lambda k, d=None: A[A.index(k) + 1] if k in A else d
W, H = (int(x) for x in arg('--size', '480x854').split('x')); NF = int(arg('--frames', '180')); out = arg('--out')
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bpy.ops.import_scene.gltf(filepath=arg('--glb'))
lod = lambda o: (lambda m: int(m.group(1)) if m else None)(re.search(r'-lod-(\d+)$', o.name))
def root(o):
    while o.parent: o = o.parent
    return o
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
if any(lod(root(o)) is not None for o in meshes):
    for o in meshes:
        if lod(root(o)) != 0: bpy.data.objects.remove(o)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))); hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
c = (lo + hi) / 2; r = (hi - lo).length / 2
sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.render.resolution_x, sc.render.resolution_y = W, H
sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'SINGLE'; sh.single_color = (0.8, 0.8, 0.8); sh.show_cavity = True
sc.render.film_transparent = False; sc.world = sc.world or bpy.data.worlds.new('world')
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.lens = 50
fov = 2 * math.atan(math.tan(cam.data.angle / 2) * min(W, H) / max(W, H))   # the narrow side of the frame
dist = r * 1.1 / math.sin(fov / 2)   # the bounding sphere plus 10 % fits the narrow side: the whole object stays in frame
def shoot(az, el, path):   # the glTF import turns the object's +z (front) into Blender -y; az 0 = front, 90 = the +x side
    d = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
    cam.location = c + d * dist
    cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)
os.makedirs(f'{out}/turn', exist_ok=True)
for nm, az in (('front', 0), ('side', 90), ('rear', 180), ('three-quarter', 35)):
    shoot(math.radians(az), math.radians(12 if nm != 'three-quarter' else 20), f'{out}/{nm}.png')
for i in range(NF):
    shoot(2 * math.pi * i / NF, math.radians(15), f'{out}/turn/{i:04d}.png')
print(f'CLAY.renders {out} views=4 turn_frames={NF} size={W}x{H} radius={r:.3f}')
