import bpy, bmesh, json, math, sys, os, re
from mathutils import Vector, Matrix

ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default=None):
    return ARGV[ARGV.index(name) + 1] if name in ARGV else default


def V(o):
    return o['value'] if isinstance(o, dict) and 'value' in o else o


def b2car(p):
    return Vector((p[0], p[2], -p[1]))


def car2b(p):
    return Vector((p[0], -p[2], p[1]))


def load(path):
    D = json.load(open(path))
    P = {}
    for g in D['points'].values():
        for k, v in g['value'].items():
            if k in P:
                raise ValueError(f'point {k} defined twice')
            P[k] = Vector(v)
    return D, P


def level_rank(D, lv):
    return V(D['levels']).index(lv)


def seg_key(a, b):
    return (a, b) if a < b else (b, a)


def catmull(p0, p1, p2, p3, t, alpha):
    t0 = 0.0
    t1 = t0 + max((p1 - p0).length ** alpha, 1e-9)
    t2 = t1 + max((p2 - p1).length ** alpha, 1e-9)
    t3 = t2 + max((p3 - p2).length ** alpha, 1e-9)
    u = t1 + (t2 - t1) * t
    a1 = p0 * ((t1 - u) / (t1 - t0)) + p1 * ((u - t0) / (t1 - t0))
    a2 = p1 * ((t2 - u) / (t2 - t1)) + p2 * ((u - t1) / (t2 - t1))
    a3 = p2 * ((t3 - u) / (t3 - t2)) + p3 * ((u - t2) / (t3 - t2))
    b1 = a1 * ((t2 - u) / (t2 - t0)) + a2 * ((u - t0) / (t2 - t0))
    b2 = a2 * ((t3 - u) / (t3 - t1)) + a3 * ((u - t1) / (t3 - t1))
    return b1 * ((t2 - u) / (t2 - t1)) + b2 * ((u - t1) / (t2 - t1))


def sample_side(names, n, P, segs=None, spline=None):
    if segs is not None:
        if names[0] > names[-1]:
            return sample_side(names[::-1], n, P, segs, spline)[::-1]
        pts = [P[k] for k in names]
        if spline is None or len(pts) < 3:
            out = [pts[0]]
            for (a, b), pa, pb in zip(zip(names, names[1:]), pts, pts[1:]):
                c = segs[seg_key(a, b)]
                out += [pa.lerp(pb, k / c) for k in range(1, c + 1)]
            return out
        ext = [pts[0] * 2 - pts[1]] + pts + [pts[-1] * 2 - pts[-2]]
        out = [pts[0]]
        for i, (a, b) in enumerate(zip(names, names[1:])):
            c = segs[seg_key(a, b)]
            out += [catmull(ext[i], ext[i + 1], ext[i + 2], ext[i + 3], k / c, spline) for k in range(1, c)] + [pts[i + 1]]
        return out
    if names[0] > names[-1]:
        return sample_side(names[::-1], n, P)[::-1]
    pts = [P[k] for k in names]
    segs = len(pts) - 1
    if n < segs:
        raise ValueError(f'side {names}: {n} segments < {segs} knots')
    L = [(pts[i + 1] - pts[i]).length for i in range(segs)]
    tot = sum(L) or 1
    c = [max(1, round(n * l / tot)) for l in L]
    while sum(c) > n:
        i = max(range(segs), key=lambda i: c[i] - n * L[i] / tot)
        c[i] -= 1
    while sum(c) < n:
        i = max(range(segs), key=lambda i: n * L[i] / tot - c[i])
        c[i] += 1
    return c


def side_alloc(names, n, P):
    if len(names) == 2:
        return [n]
    return sample_side(names, max(n, len(names) - 1), P)


def shared_counts(patches, P, cap):
    segs = {}
    for pt in patches:
        for side, n in zip(pt['sides'], [pt['n'][0], pt['n'][1], pt['n'][0], pt['n'][1]]):
            for (a, b), c in zip(zip(side, side[1:]), side_alloc(side, n, P)):
                k = seg_key(a, b)
                segs[k] = max(segs.get(k, 1), c)
    for _ in range(cap):
        moved = False
        for pt in patches:
            s = pt['sides']
            for x, y in ((s[0], s[2]), (s[1], s[3])):
                cx = sum(segs[seg_key(a, b)] for a, b in zip(x, x[1:]))
                cy = sum(segs[seg_key(a, b)] for a, b in zip(y, y[1:]))
                if cx == cy:
                    continue
                lo = x if cx < cy else y
                k = max((seg_key(a, b) for a, b in zip(lo, lo[1:])), key=lambda k: (P[k[0]] - P[k[1]]).length / segs[k])
                segs[k] += 1
                moved = True
        if not moved:
            return segs
    raise ValueError('shared side counts did not settle')


def coons(patch, P, segs):
    s0, s1, s2, s3 = patch['sides']
    for a, b in zip(patch['sides'], patch['sides'][1:] + patch['sides'][:1]):
        if a[-1] != b[0]:
            raise ValueError(f"patch {patch['name']}: side ends {a[-1]} but next starts {b[0]}")
    sp = patch.get('spline')
    c0 = sample_side(s0, 0, P, segs, sp)
    d1 = sample_side(s1, 0, P, segs, sp)
    c1 = sample_side(s2, 0, P, segs, sp)[::-1]
    d0 = sample_side(s3, 0, P, segs, sp)[::-1]
    nu, nv = len(c0) - 1, len(d1) - 1
    P00, P10, P01, P11 = c0[0], c0[-1], c1[0], c1[-1]
    G = []
    for j in range(nv + 1):
        v = j / nv
        row = []
        for i in range(nu + 1):
            u = i / nu
            if j == 0:
                row.append(c0[i].copy()); continue
            if j == nv:
                row.append(c1[i].copy()); continue
            if i == 0:
                row.append(d0[j].copy()); continue
            if i == nu:
                row.append(d1[j].copy()); continue
            s = (1 - v) * c0[i] + v * c1[i] + (1 - u) * d0[j] + u * d1[j]
            s -= (1 - u) * (1 - v) * P00 + u * (1 - v) * P10 + (1 - u) * v * P01 + u * v * P11
            row.append(s)
        G.append(row)
    b = patch.get('bulge', 0)
    if b:
        for j in range(1, nv):
            for i in range(1, nu):
                du = G[j][min(i + 1, nu)] - G[j][max(i - 1, 0)]
                dv = G[min(j + 1, nv)][i] - G[max(j - 1, 0)][i]
                nrm = du.cross(dv).normalized()
                G[j][i] = G[j][i] + nrm * b * math.sin(math.pi * i / nu) * math.sin(math.pi * j / nv)
    return G


def outward(patch, G, core):
    nv, nu = len(G) - 1, len(G[0]) - 1
    c = G[nv // 2][nu // 2]
    du = G[nv // 2][min(nu // 2 + 1, nu)] - G[nv // 2][max(nu // 2 - 1, 0)]
    dv = G[min(nv // 2 + 1, nv)][nu // 2] - G[max(nv // 2 - 1, 0)][nu // 2]
    n = du.cross(dv)
    f = patch.get('facing')
    want = Vector(f) if isinstance(f, list) else {'up': Vector((0, 1, 0)), 'down': Vector((0, -1, 0)), 'in': -(c - core(c)), 'out': c - core(c)}[f or 'out']
    return n.dot(want) >= 0


def ring_of(G):
    nv, nu = len(G) - 1, len(G[0]) - 1
    return [G[0][i] for i in range(nu)] + [G[j][nu] for j in range(nv)] + [G[nv][i] for i in range(nu, 0, -1)] + [G[j][0] for j in range(nv, 0, -1)]


def bar_faces(a, b, up, hw, ht):
    ax = (b - a).normalized()
    sd = ax.cross(up).normalized(); nu = sd.cross(ax).normalized()
    corner = lambda sx, sy, sz: (a if sx < 0 else b) + sd * (sy * hw) + nu * (sz * ht)
    F = [[(1, -1, -1), (1, 1, -1), (1, 1, 1), (1, -1, 1)], [(-1, -1, 1), (-1, 1, 1), (-1, 1, -1), (-1, -1, -1)],
         [(-1, 1, -1), (-1, 1, 1), (1, 1, 1), (1, 1, -1)], [(-1, -1, 1), (-1, -1, -1), (1, -1, -1), (1, -1, 1)],
         [(-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)], [(-1, 1, -1), (1, 1, -1), (1, -1, -1), (-1, -1, -1)]]
    fs = [[corner(*v) for v in f] for f in F]
    if (sum((q for q in fs[0]), Vector()) / 4 - (a + b) / 2).dot(ax) < 0 or sd.cross(nu).dot(ax) < 0:
        fs = [f[::-1] for f in fs]
    return fs


def prim_faces(pr, P):
    t = pr['type']
    if t == 'box':
        c, h = Vector(pr['at']), Vector(pr['half'])
        rot = pr.get('rot', [0, 0, 0])
        M = (Matrix.Rotation(math.radians(rot[2]), 3, 'Z') @ Matrix.Rotation(math.radians(rot[1]), 3, 'Y') @ Matrix.Rotation(math.radians(rot[0]), 3, 'X'))
        corner = lambda sx, sy, sz: c + M @ Vector((sx * h.x, sy * h.y, sz * h.z))
        if pr.get('centre'):
            corner = lambda sx, sy, sz: Vector(((sx + 1) / 2 * h.x, c.y, c.z)) + M @ Vector((0, sy * h.y, sz * h.z))
        F = [[(1, -1, -1), (1, 1, -1), (1, 1, 1), (1, -1, 1)], [(-1, -1, 1), (-1, 1, 1), (-1, 1, -1), (-1, -1, -1)],
             [(-1, 1, -1), (-1, 1, 1), (1, 1, 1), (1, 1, -1)], [(-1, -1, 1), (-1, -1, -1), (1, -1, -1), (1, -1, 1)],
             [(-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)], [(-1, 1, -1), (1, 1, -1), (1, -1, -1), (-1, -1, -1)]]
        if pr.get('centre'):
            F = F[:1] + F[2:]
        return [[corner(*v) for v in f] for f in F], pr.get('closed', True)
    pt = lambda q: (sum((P[n] * w for n, w in q.items()), Vector()) if isinstance(q, dict) else P[q] if isinstance(q, str) else Vector(q)) + Vector(pr.get('shift', [0, 0, 0]))
    if t == 'bar':
        return bar_faces(pt(pr['from']), pt(pr['to']), Vector(pr.get('up', [0, 1, 0])), *pr['half']), True
    if t == 'grid':
        c00, c10, c11, c01 = [pt(q) for q in pr['corners']]
        nu, nv = pr['n']
        up = Vector(pr.get('up', [0, 1, 0]))
        fs = []
        for i in range(1, nu):
            fs += bar_faces(c00.lerp(c10, i / nu), c01.lerp(c11, i / nu), up, *pr['half'])
        for j in range(1, nv):
            fs += bar_faces(c00.lerp(c01, j / nv), c10.lerp(c11, j / nv), up, *pr['half'])
        return fs, True
    if t == 'liner':
        ps = [pt(q) for q in pr['points']]
        if pr.get('loop'):
            ps = ps + ps[:1]
        by = Vector(pr['by'])
        return [[a, b, b + by, a + by] for a, b in zip(ps, ps[1:])], False
    if t == 'loft':
        ax = 'xyz'.index(pr['axis']); o1, o2 = [i for i in range(3) if i != ax]
        rings = []
        for sc in pr['sections']:
            ring = []
            for s1, s2 in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                v = [0.0, 0.0, 0.0]; v[ax] = sc['t']; v[o1] = sc['c'][0] + s1 * sc['h'][0]; v[o2] = sc['c'][1] + s2 * sc['h'][1]
                ring.append(Vector(v))
            rings.append(ring)
        fs = [[r0[k], r0[(k + 1) % 4], r1[(k + 1) % 4], r1[k]] for r0, r1 in zip(rings, rings[1:]) for k in range(4)]
        fs += [rings[0][::-1], rings[-1][:]]
        return fs, True
    if t == 'arch':
        zc, yc = pr['at']; r = pr['r']; x0, x1 = pr['x']; a0, a1 = map(math.radians, pr['deg']); n = pr['n']
        ring = [(zc + r * math.cos(a0 + (a1 - a0) * k / n), yc + r * math.sin(a0 + (a1 - a0) * k / n)) for k in range(n + 1)]
        return [[Vector((x0, y0, z0)), Vector((x0, y1, z1)), Vector((x1, y1, z1)), Vector((x1, y0, z0))] for (z0, y0), (z1, y1) in zip(ring, ring[1:])], False
    raise ValueError(t)


def close_t_junctions(bm, tol, edge_crease, key):
    for _ in range(50):
        hit = None
        bverts = [v for v in bm.verts if v.is_boundary]
        for e in [e for e in bm.edges if e.is_boundary]:
            a, b = e.verts[0].co, e.verts[1].co
            d = b - a; L2 = d.length_squared
            if L2 < 1e-12:
                continue
            for v in bverts:
                if v in e.verts:
                    continue
                t = (v.co - a).dot(d) / L2
                if 1e-4 < t < 1 - 1e-4 and (a + d * t - v.co).length < tol:
                    hit = (e, v, t); break
            if hit:
                break
        if not hit:
            return
        e, v, t = hit
        cr = edge_crease.get(frozenset((key(b2car(e.verts[0].co)), key(b2car(e.verts[1].co)))), 0)
        ends = [x.co.copy() for x in e.verts]
        ne, nv = bmesh.utils.edge_split(e, e.verts[0], t)
        nv.co = v.co.copy()
        for q in ends:
            edge_crease[frozenset((key(b2car(q)), key(b2car(nv.co))))] = cr
        bmesh.ops.pointmerge(bm, verts=[v, nv], merge_co=v.co.copy())


def consistent_normals(bm):
    bm.normal_update()
    want = {f: f.normal.copy() for f in bm.faces}
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.normal_update()
    seen = set()
    for f0 in bm.faces:
        if f0 in seen:
            continue
        region, stack = [], [f0]
        seen.add(f0)
        while stack:
            f = stack.pop(); region.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g not in seen:
                        seen.add(g); stack.append(g)
        if sum(f.normal.dot(want[f]) * f.calc_area() for f in region) < 0:
            bmesh.ops.reverse_faces(bm, faces=region)
    bm.normal_update()


def build_part(name, patches, P, D, ctx, prims=()):
    bm = bmesh.new()
    crease = bm.edges.layers.float.new('crease_edge')
    key = lambda v: (round(v.x, 5), round(v.y, 5), round(v.z, 5))
    verts = {}
    edge_crease = {}

    def vert(p):
        k = key(p)
        if k not in verts:
            verts[k] = bm.verts.new(car2b(p))
        return verts[k]

    def quad(q, flip):
        if flip:
            q = q[::-1]
        if len({id(x) for x in q}) < 4:
            return
        try:
            bm.faces.new(q)
        except ValueError:
            pass

    jc = D['parts'][name].get('join_crease')
    join = {}
    if jc is not None:
        use = {}
        for pt in patches:
            for k in {seg_key(a, b) for sd in pt['sides'] for a, b in zip(sd, sd[1:])}:
                use[k] = use.get(k, 0) + 1
        lines = {seg_key(*ab) for ab in D['parts'][name].get('crease_lines', [])}
        join = {k: (1.0 if k in lines else jc) for k, u in use.items() if u >= 2}
    for pt in patches:
        G = coons(dict(pt, spline=pt.get('spline', D['parts'][name].get('spline'))), P, ctx['segs'])
        flip = not outward(pt, G, ctx['core'])
        nv, nu = len(G) - 1, len(G[0]) - 1
        rc = pt.get('recess')
        if rc and ctx['rank'](rc['level']) <= ctx['level']:
            by = Vector(rc['by'])
            ring = ring_of(G)
            for a, b in zip(ring, ring[1:] + ring[:1]):
                if abs(a.x) < 1e-6 and abs(b.x) < 1e-6:
                    continue
                quad([vert(a), vert(b), vert(b + by), vert(a + by)], not flip)
                edge_crease[frozenset((key(a), key(b)))] = 1.0
                edge_crease[frozenset((key(a + by), key(b + by)))] = 1.0
            G = [[q + by for q in row] for row in G]
        VV = [[vert(G[j][i]) for i in range(nu + 1)] for j in range(nv + 1)]
        for j in range(nv):
            for i in range(nu):
                quad([VV[j][i], VV[j][i + 1], VV[j + 1][i + 1], VV[j + 1][i]], flip)
        cr = pt.get('crease', [1, 1, 1, 1])
        border = [[VV[0][i] for i in range(nu + 1)], [VV[j][nu] for j in range(nv + 1)], [VV[nv][i] for i in range(nu + 1)], [VV[j][0] for j in range(nv + 1)]]
        s = pt['sides']
        for side, names, val in zip(border, [s[0], s[1], s[2][::-1], s[3][::-1]], cr):
            at = 0
            for a, b in zip(names, names[1:]):
                c = ctx['segs'][seg_key(a, b)]
                v = join.get(seg_key(a, b), val)
                for q in range(at, at + c):
                    k = frozenset((key(b2car(side[q].co)), key(b2car(side[q + 1].co))))
                    edge_crease[k] = max(edge_crease.get(k, 0), v)
                at += c
    all_closed = not patches
    cuts = [pr for pr in prims if pr.get('cut')]
    for pr in (pr for pr in prims if not pr.get('cut')):
        faces, closed = prim_faces(pr, P)
        all_closed = all_closed and closed
        for f in faces:
            quad([vert(q) for q in f], pr.get('flip', False))
            for a, b in zip(f, f[1:] + f[:1]):
                edge_crease[frozenset((key(a), key(b)))] = pr.get('crease', 1.0)
    close_t_junctions(bm, V(D['params']['weld_m']), edge_crease, key)
    ctx.setdefault('ngons', {})[name] = sum(1 for f in bm.faces if len(f.verts) != 4)
    consistent_normals(bm)
    bm.edges.ensure_lookup_table()
    for e in bm.edges:
        k = frozenset((key(b2car(e.verts[0].co)), key(b2car(e.verts[1].co))))
        e[crease] = edge_crease.get(k, 0)
        if e.is_boundary and abs(e.verts[0].co.x) > 1e-6 or (e.is_boundary and abs(e.verts[1].co.x) > 1e-6):
            e[crease] = 1.0
    fair = D['parts'][name].get('fair')
    if fair:
        pin = {v for e in bm.edges if e[crease] >= fair['pin_crease'] or e.is_boundary for v in e.verts}
        free = [v for v in bm.verts if v not in pin]
        for _ in range(int(fair['iters'])):
            nxt = {v: sum((e.other_vert(v).co for e in v.link_edges), Vector()) / len(v.link_edges) for v in free}
            for v, c in nxt.items():
                v.co = v.co.lerp(c, fair['k'])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ctx['col'].objects.link(ob)
    for poly in me.polygons:
        poly.use_smooth = True
    cr = me.attributes['crease_edge'].data
    sh = me.attributes.new('sharp_edge', 'BOOLEAN', 'EDGE')
    pp = dict(D['params'], **D['parts'][name].get('params', {}))
    lim = V(pp['sharp_from_crease'])
    for i, d in enumerate(cr):
        sh.data[i].value = d.value >= lim
    pr = pp
    m = ob.modifiers.new('mirror', 'MIRROR')
    m.show_viewport = m.show_render = D['parts'][name].get('mirror', True)
    m.use_axis = (True, False, False); m.use_clip = True; m.use_mirror_merge = True; m.merge_threshold = V(pr['mirror_merge_m'])
    s = ob.modifiers.new('subsurf', 'SUBSURF')
    s.levels = s.render_levels = int(arg('--subsurf', V(pr['subsurf']))); s.use_creases = True; s.boundary_smooth = 'PRESERVE_CORNERS'
    ps = D['parts'][name].get('post_smooth')
    if ps:
        pin = {v for e, d in zip(me.edges, cr) if d.value >= ps['pin_crease'] for v in e.vertices}
        vg = ob.vertex_groups.new(name='fair')
        vg.add([i for i in range(len(me.vertices)) if i not in pin], 1.0, 'REPLACE')
        ls = ob.modifiers.new('fair', 'LAPLACIANSMOOTH')
        ls.lambda_factor = ps['lambda']; ls.iterations = int(ps['iters']); ls.vertex_group = 'fair'
        ls.use_volume_preserve = True; ls.use_normalized = True
    for c in cuts:  # a cut prim (port, scoop) is a box subtracted after the subdivision, never mirrored
        cm = bpy.data.meshes.new(c['name']); cb = bmesh.new()
        cv = {}
        for f in prim_faces(c, P)[0]:
            cb.faces.new([cv.setdefault(key(q), cb.verts.new(car2b(q))) for q in f])
        bmesh.ops.recalc_face_normals(cb, faces=cb.faces[:]); cb.to_mesh(cm); cb.free()
        co = bpy.data.objects.new('cut ' + c['name'], cm); ctx['col'].objects.link(co)
        co.hide_render = True; co.display_type = "WIRE"
        bo = ob.modifiers.new('cut ' + c['name'], 'BOOLEAN'); bo.operation = 'DIFFERENCE'; bo.solver = 'EXACT'; bo.object = co
    bv = V(pr['bevel'])
    b = ob.modifiers.new('bevel', 'BEVEL')
    b.width = bv['width']; b.segments = bv['segments']; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(bv['angle_deg']); b.harden_normals = False
    if not all_closed and D['parts'][name].get('solidify', True):
        so = ob.modifiers.new('solidify', 'SOLIDIFY')
        so.thickness = V(pr['solidify']); so.offset = -1; so.use_rim = True; so.use_even_offset = False; so.thickness_clamp = 1.0; so.use_quality_normals = True
    return ob


def cylinders(O, ctx):
    cy = O.get('cylinders')
    if not cy:
        return []
    rot = {'x': (0, math.pi / 2, 0), 'y': (math.pi / 2, 0, 0), 'z': (0, 0, 0)}[cy.get('axis', 'z')]
    out = []
    for c in cy['items']:
        bpy.ops.mesh.primitive_cylinder_add(vertices=int(cy.get('vertices', 32)), radius=c['radius'], depth=c['depth'], location=car2b(c['at']), rotation=rot)
        ob = bpy.context.active_object
        ob.name = c['name']
        for col in ob.users_collection:
            col.objects.unlink(ob)
        ctx['col'].objects.link(ob)
        out.append(ob)
    return out


def setup_scene(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    col = bpy.data.collections.new(name)
    sc.collection.children.link(col)
    return sc, col


def cam_from_fit(c, sc, name):
    R = Matrix(c['r'])
    t = Vector(c['t'])
    Dm = Matrix(((1, 0, 0), (0, -1, 0), (0, 0, -1)))
    M = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
    Rb = Dm @ R @ M.transposed()
    Rw = Rb.transposed()
    loc = -(Rw @ (Dm @ t))
    cd = bpy.data.cameras.new(name)
    w, h = c['size']
    cd.sensor_fit = 'HORIZONTAL'; cd.sensor_width = 36; cd.lens = c['f'] * 36 / w
    cd.shift_x = -c.get('cx', 0) / w; cd.shift_y = c.get('cy', 0) / w
    cd.clip_start = 0.1; cd.clip_end = 100
    co = bpy.data.objects.new(name, cd)
    sc.collection.objects.link(co)
    co.matrix_world = Matrix.Translation(loc) @ Rw.to_4x4()
    return co


def normal_material(sc):
    m = bpy.data.materials.get('camnormal')
    if not m:
        m = bpy.data.materials.new('camnormal'); m.use_nodes = True
        nt = m.node_tree; nt.nodes.clear()
        g = nt.nodes.new('ShaderNodeNewGeometry'); vt = nt.nodes.new('ShaderNodeVectorTransform')
        vt.vector_type = 'NORMAL'; vt.convert_from = 'WORLD'; vt.convert_to = 'CAMERA'
        mul = nt.nodes.new('ShaderNodeVectorMath'); mul.operation = 'MULTIPLY_ADD'; mul.inputs[1].default_value = (0.5, 0.5, 0.5); mul.inputs[2].default_value = (0.5, 0.5, 0.5)
        em = nt.nodes.new('ShaderNodeEmission'); out = nt.nodes.new('ShaderNodeOutputMaterial')
        nt.links.new(g.outputs['Normal'], vt.inputs['Vector']); nt.links.new(vt.outputs['Vector'], mul.inputs[0])
        nt.links.new(mul.outputs['Vector'], em.inputs['Color']); nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    for ob in sc.objects:
        if ob.type == 'MESH':
            ob.data.materials.clear(); ob.data.materials.append(m)
    sc.view_settings.view_transform = 'Raw'
    sc.world = sc.world or bpy.data.worlds.new('w')
    sc.world.color = (0, 0, 0)


def zebra_material(sc, freq):
    m = bpy.data.materials.get('zebra')
    if not m:
        m = bpy.data.materials.new('zebra'); m.use_nodes = True
        nt = m.node_tree; nt.nodes.clear()
        g = nt.nodes.new('ShaderNodeNewGeometry')
        neg = nt.nodes.new('ShaderNodeVectorMath'); neg.operation = 'SCALE'; neg.inputs['Scale'].default_value = -1
        rf = nt.nodes.new('ShaderNodeVectorMath'); rf.operation = 'REFLECT'
        sp = nt.nodes.new('ShaderNodeSeparateXYZ')
        mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = freq
        fr = nt.nodes.new('ShaderNodeMath'); fr.operation = 'FRACT'
        gt = nt.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = 0.5
        em = nt.nodes.new('ShaderNodeEmission'); out = nt.nodes.new('ShaderNodeOutputMaterial')
        nt.links.new(g.outputs['Incoming'], neg.inputs[0]); nt.links.new(neg.outputs['Vector'], rf.inputs[0]); nt.links.new(g.outputs['Normal'], rf.inputs[1])
        nt.links.new(rf.outputs['Vector'], sp.inputs[0]); nt.links.new(sp.outputs['Z'], mu.inputs[0]); nt.links.new(mu.outputs[0], fr.inputs[0])
        nt.links.new(fr.outputs[0], gt.inputs[0]); nt.links.new(gt.outputs[0], em.inputs['Color']); nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    for ob in sc.objects:
        if ob.type == 'MESH':
            ob.data.materials.clear(); ob.data.materials.append(m)
    sc.world = sc.world or bpy.data.worlds.new('w')
    sc.world.color = (0.25, 0.3, 0.4)


def render(sc, cam, size, path, mode, scale=1.0):
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = int(size[0] * scale), int(size[1] * scale)
    sc.render.resolution_percentage = 100
    sc.render.engine = 'BLENDER_WORKBENCH'
    sh = sc.display.shading
    sc.render.film_transparent = mode == 'mask'
    sh.color_type = 'SINGLE'
    sc.view_settings.view_transform = 'Raw' if mode == 'normal' else 'Standard'
    if mode == 'mask':
        sh.light = 'FLAT'; sh.single_color = (1, 1, 1)
    elif mode == 'normal':
        sc.render.engine = 'BLENDER_EEVEE'
        normal_material(sc)
    elif mode == 'zebra':
        sc.render.engine = 'BLENDER_EEVEE'
        sc.view_settings.view_transform = 'Standard'
        zebra_material(sc, float(arg('--zebraFreq')))
    else:
        sh.light = 'STUDIO'; sh.single_color = (0.8, 0.78, 0.74); sh.show_cavity = False; sh.show_specular_highlight = True
        sh.studio_light = 'Default'
    if mode not in ('normal', 'zebra'):
        for ob in sc.objects:
            if ob.type == 'MESH':
                ob.data.materials.clear()
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_depth = '8'
    sc.render.image_settings.color_mode = 'RGBA' if mode == 'mask' else 'RGB'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def snake_key(x):  # JSON keys and knot names are snake_case (the key rule: lower, _ at case changes, '.' ' ' '-' to _)
    x = re.sub(r'(?<=[a-z0-9])(?=[A-Z])', '_', x.replace('IoU', 'Iou')); x = re.sub(r'(?<=[A-Z])(?=[A-Z][a-z])', '_', x)
    return re.sub(r'[^a-z0-9_]', '_', x.lower())


def stats(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    out = {}
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for ob in objs:
        ev = ob.evaluated_get(dg)
        me = ev.to_mesh()
        bm = bmesh.new(); bm.from_mesh(me)
        nm = sum(1 for e in bm.edges if not e.is_manifold)
        tris = sum(len(f.verts) - 2 for f in bm.faces)
        bm.normal_update()
        before = [f.normal.copy() for f in bm.faces]
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bm.normal_update()
        flipped = sum(1 for f, n in zip(bm.faces, before) if f.normal.dot(n) < 0)
        for v in bm.verts:
            w = ob.matrix_world @ v.co
            lo = Vector(map(min, lo, w)); hi = Vector(map(max, hi, w))
        out[snake_key(ob.name)] = {'tris': tris, 'non_manifold': nm, 'flipped_normals': flipped}
        bm.free(); ev.to_mesh_clear()
    out['bbox_car'] = {'x': [lo.x, hi.x], 'y': [lo.z, hi.z], 'z': [-hi.y, -lo.y]}
    return out


def main():
    op = arg('--object')
    for a in (op,):
        if a is None or a.lower().endswith('.glb'):
            raise SystemExit('build.py: --object <object.json> is the only input; a glb is never read')
    O = json.load(open(op))
    D, P = load(os.path.join(os.path.dirname(os.path.abspath(op)), O['cage']))
    level = arg('--level', O.get('golden', {}).get('level', 'tertiary'))
    sc, col = setup_scene(O['name'])
    lo, hi = Vector(O['core']['lo']), Vector(O['core']['hi'])
    core = lambda c: Vector(tuple(max(l, min(h, x)) for l, h, x in zip(lo, hi, c)))
    rank = V(D['levels'])
    ctx = {'col': col, 'core': core, 'rank': rank.index, 'level': rank.index(level)}
    live = [p for p in D['patches'] if rank.index(D['parts'][p['part']]['level']) <= rank.index(level) and rank.index(p.get('level', D['parts'][p['part']]['level'])) <= rank.index(level)]
    ctx['segs'] = shared_counts(live, P, int(V(D['params']['shared_side_iters'])))
    objs = []
    only = set(arg('--parts').split(',')) if arg('--parts') else None
    for name, part in D['parts'].items():
        if rank.index(part['level']) > rank.index(level) or (only and name not in only):
            continue
        pts = [p for p in D['patches'] if p['part'] == name and rank.index(p.get('level', part['level'])) <= rank.index(level)]
        prs = [p for p in D.get('prims', []) if p['part'] == name and rank.index(p.get('level', part['level'])) <= rank.index(level)]
        if pts or prs:
            objs.append(build_part(name, pts, P, D, ctx, prs))
    if not only:
        objs += cylinders(O, ctx)
    st = stats(objs)
    st['cage_non_quads'] = ctx.get('ngons', {})
    if arg('--stats'):
        json.dump(st, open(arg('--stats'), 'w'), indent=1)
    if arg('--cams'):
        cams = json.load(open(arg('--cams')))
        outdir = arg('--outdir')
        os.makedirs(outdir, exist_ok=True)
        scale = float(arg('--scale', '1'))
        for k, c in cams['cams'].items():
            cam = cam_from_fit(c, sc, k)
            for mode in arg('--modes', 'clay,mask,normal').split(','):
                render(sc, cam, c['size'], os.path.join(outdir, f'{k}-{mode}.png'), mode, scale)
    if arg('--obj'):
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        bpy.ops.wm.obj_export(filepath=arg('--obj'), export_selected_objects=True, apply_modifiers=True, export_materials=False, export_normals=False, export_uv=False, forward_axis='NEGATIVE_Z', up_axis='Y')
    if arg('--glb'):
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=arg('--glb'), use_selection=True, export_apply=True, export_materials='NONE', export_yup=True)
    if arg('--blend'):
        bpy.ops.wm.save_as_mainfile(filepath=arg('--blend'))


main()
