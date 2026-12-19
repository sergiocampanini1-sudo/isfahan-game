"""Dress the Quaternius Universal Base Characters (CC0) for present-day Isfahan and export one GLB per outfit.
Run:  Blender -b --python tools/build_characters.py
Clothing is either a 'shell' (a copy of part of the body, pushed outwards, which keeps the body's skin weights)
or a 'tube' (rings round the body with weights written by hand, for garments that hang free: chador, coat skirt, robe, cloak).
Materials are plain named colours; the game tints them per person, so a few GLBs give many different people."""
import bpy, bmesh, math, os
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets-src', 'Universal_Base_Characters', 'Universal Base Characters[Standard]')
BODY = os.path.join(SRC, 'Base Characters', 'Godot - UE')
HAIR = os.path.join(SRC, 'Hairstyles', 'Origin at 0', 'glTF (Godot)')
OUT = os.path.join(ROOT, 'public', 'models', 'people')
os.makedirs(OUT, exist_ok=True)


def mat(name, rgb, rough=0.85):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough
    m.use_backface_culling = False
    return m


def load(sex):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(BODY, f'Superhero_{sex}_FullBody.gltf'), bone_heuristic='BLENDER')
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o.parent is None: bpy.data.objects.remove(o)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    body = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.vertices))
    body.name = 'Body'
    # keep only base colour on the imported materials, and shrink the textures
    for m in bpy.data.materials:
        if not m.use_nodes: continue
        b = m.node_tree.nodes.get('Principled BSDF')
        if not b: continue
        for inp in ('Normal', 'Roughness', 'Metallic'):
            for l in list(b.inputs[inp].links): m.node_tree.links.remove(l)
        b.inputs['Roughness'].default_value = 0.8
    for im in bpy.data.images:
        if im.size[0] > 1024: im.scale(1024, 1024)
    return arm, body


def keep_faces(obj, pred):
    """Delete every face of obj that has a vertex failing pred(co)."""
    bm = bmesh.new(); bm.from_mesh(obj.data)
    dead = [f for f in bm.faces if not all(pred(v.co) for v in f.verts)]
    bmesh.ops.delete(bm, geom=dead, context='FACES')
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    bm.to_mesh(obj.data); bm.free(); obj.data.update()


def shell(body, name, pred, offset, material, ratio=0.5, smooth=0, hem=None):
    o = body.copy(); o.data = body.data.copy(); o.name = name
    bpy.context.scene.collection.objects.link(o)
    keep_faces(o, pred)
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
    if hem is not None:
        for v in bm.verts:
            if v.is_boundary and abs(v.co.x) < 0.3 and v.co.z < hem + 0.07: v.co.z = hem
    off = {v.index: (offset(v.co) if callable(offset) else offset) for v in bm.verts}
    inner = [v for v in bm.verts if not v.is_boundary]
    for _ in range(smooth): bmesh.ops.smooth_vert(bm, verts=inner, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    for v in bm.verts: v.co += v.normal * off[v.index]
    bm.to_mesh(o.data); bm.free()
    o.data.materials.clear(); o.data.materials.append(material)
    if ratio < 1:
        d = o.modifiers.new('dec', 'DECIMATE'); d.ratio = ratio
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='dec')
    if hem is not None:      # decimation leaves a jagged lower edge: pull it level
        bm = bmesh.new(); bm.from_mesh(o.data)
        for v in bm.verts:
            if v.is_boundary and abs(v.co.x) < 0.32 and v.co.z < hem + 0.16: v.co.z = hem
        bm.to_mesh(o.data); bm.free()
    return o


def ss(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)


def hang_weights(co, top=0.96, leg=0.7):
    """Weights for cloth hanging from the hips: mostly pelvis, partly following each leg so it moves when walking."""
    x, z = co.x, co.z
    if z >= 1.44: return {'spine_03': 1}
    if z >= 1.16: t = ss(1.16, 1.44, z); return {'spine_03': t, 'spine_02': 1 - t}
    if z >= top: t = ss(top, 1.16, z); return {'spine_02': t * 0.6, 'spine_01': t * 0.4 + (1 - t) * 0.3, 'pelvis': (1 - t) * 0.7}
    share = leg * ss(top, top - 0.3, z)
    left = ss(-0.1, 0.1, x); knee = ss(0.6, 0.45, z)
    return {'pelvis': 1 - share, 'thigh_l': share * left * (1 - knee), 'thigh_r': share * (1 - left) * (1 - knee), 'calf_l': share * left * knee, 'calf_r': share * (1 - left) * knee}


def tube(arm, name, rings, material, weights, seg=20, arc=(0, 360), skip=None, cap=False):
    """rings: (z, rx, ry, cy). Angle 0 = front (-Y), increasing towards the figure's left (+X)."""
    a0, a1 = math.radians(arc[0]), math.radians(arc[1]); closed = arc[1] - arc[0] >= 360
    n = seg if closed else seg + 1
    verts, faces = [], []
    for (z, rx, ry, cy) in rings:
        for i in range(n):
            a = a0 + (a1 - a0) * i / seg
            verts.append((math.sin(a) * rx, cy - math.cos(a) * ry, z))
    for r in range(len(rings) - 1):
        for i in range(seg if closed else seg):
            j = (i + 1) % n if closed else i + 1
            if skip and skip((rings[r][0] + rings[r + 1][0]) / 2, math.degrees(a0 + (a1 - a0) * (i + 0.5) / seg)): continue
            faces.append((r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i))
    if cap: faces.append(tuple(range(n)))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    me.materials.append(material)
    groups = {}
    for v in me.vertices:
        w = weights(v.co); tot = sum(w.values()) or 1
        for b, val in w.items():
            if val <= 0.001: continue
            if b not in groups: groups[b] = o.vertex_groups.new(name=b)
            groups[b].add([v.index], val / tot, 'REPLACE')
    o.parent = arm; md = o.modifiers.new('Armature', 'ARMATURE'); md.object = arm
    return o


def add_hair(arm, file, name, material=None):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(HAIR, file + '.gltf'))
    new = [o for o in bpy.data.objects if o not in before]
    out = None
    for o in new:
        if o.type != 'MESH': bpy.data.objects.remove(o); continue
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); o.select_set(False)
        o.name = name
        g = o.vertex_groups.new(name='Head'); g.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
        o.parent = arm; md = o.modifiers.new('Armature', 'ARMATURE'); md.object = arm
        if material: o.data.materials.clear(); o.data.materials.append(material)
        if len(o.data.polygons) > 1500:
            d = o.modifiers.new('dec', 'DECIMATE'); d.ratio = 1500 / len(o.data.polygons)
            bpy.ops.object.modifier_apply(modifier='dec')
        out = o
    return out


def export(name):
    body = bpy.data.objects.get('Body')
    if body:
        d = body.modifiers.new('dec', 'DECIMATE'); d.ratio = 0.5
        bpy.context.view_layer.objects.active = body; bpy.ops.object.modifier_apply(modifier='dec')
    by_mat = {}
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.data.materials and o.name not in ('Body', 'Hair', 'HairShort', 'Beard'): by_mat.setdefault(o.data.materials[0].name, []).append(o)
    for objs in by_mat.values():
        if len(objs) < 2: continue
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join()
    for o in bpy.data.objects: o.select_set(o.type in ('MESH', 'ARMATURE'))
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_animations=False, export_yup=True,
                              export_image_format='JPEG', export_jpeg_quality=78, export_tangents=False, export_skins=True)
    tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
    print(f'EXPORTED {name}: {tris} tris, {os.path.getsize(path) // 1024} KB')


# regions of the body in its rest pose (Z up, facing -Y, arms out sideways)
is_head = lambda c: c.z > 1.5 and abs(c.x) < 0.16
is_face = lambda c: c.y < 0.005 and 1.575 < c.z < 1.712 and abs(c.x) < 0.078
is_hand = lambda c: abs(c.x) > 0.615
is_foot = lambda c: c.z < 0.105
is_leg = lambda c: c.z < 0.99 and abs(c.x) < 0.3
is_top = lambda c: c.z > 0.9 and not (abs(c.x) < 0.085 and c.z > 1.49) and c.z < 1.6   # torso, shoulders and arms
SKIN_TINT = None


def head_cover(body, name, material, off=0.012):
    """Scarf over the head and neck, leaving the face open."""
    return shell(body, name, lambda c: c.z > 1.43 and abs(c.x) < 0.2 and not is_face(c), off, material, 0.6)


def shoes(body, material):
    return shell(body, 'Shoes', lambda c: c.z < 0.13, 0.008, material, 0.5)


def build_chador():
    arm, body = load('Female')
    black, inner = mat('chador', (0.02, 0.02, 0.025)), mat('scarf', (0.05, 0.05, 0.07))
    head_cover(body, 'Scarf', inner, 0.006)
    shoes(body, mat('shoes', (0.03, 0.03, 0.03)))
    def w(co):
        if co.z > 1.56: return {'Head': 1}
        if co.z > 1.44: t = ss(1.44, 1.56, co.z); return {'Head': t, 'spine_03': 1 - t}
        return hang_weights(co, leg=0.55)
    rings = [(1.80, 0.035, 0.04, 0.03), (1.785, 0.075, 0.085, 0.03), (1.75, 0.105, 0.118, 0.025), (1.70, 0.112, 0.128, 0.02), (1.63, 0.112, 0.126, 0.018),
             (1.565, 0.118, 0.122, 0.02), (1.50, 0.17, 0.14, 0.03), (1.44, 0.245, 0.155, 0.035), (1.30, 0.265, 0.175, 0.035), (1.10, 0.27, 0.19, 0.035),
             (0.90, 0.285, 0.21, 0.035), (0.60, 0.305, 0.235, 0.03), (0.30, 0.325, 0.255, 0.03), (0.05, 0.34, 0.27, 0.03)]
    tube(arm, 'Chador', rings, black, w, seg=24, cap=True, skip=lambda z, a: 1.575 < z < 1.72 and (a < 52 or a > 308))
    keep_faces(body, lambda c: is_head(c) and c.z > 1.52)       # arms stay under the chador, so only the face remains
    export('woman_chador')


def build_manto():
    arm, body = load('Female')
    coat, scarf = mat('coat', (0.10, 0.16, 0.30)), mat('scarf', (0.55, 0.12, 0.15))
    shell(body, 'Coat', lambda c: is_top(c) and not is_hand(c), lambda c: 0.034 if abs(c.x) < 0.17 else 0.014, coat, 0.5, smooth=6, hem=0.93)
    tube(arm, 'CoatSkirt', [(1.08, 0.215, 0.168, 0.03), (1.02, 0.235, 0.185, 0.03), (0.94, 0.25, 0.19, 0.035), (0.75, 0.27, 0.205, 0.035), (0.54, 0.295, 0.225, 0.035)], coat, lambda c: hang_weights(c, leg=0.85), seg=20)
    shell(body, 'Trousers', lambda c: is_leg(c) and c.z > 0.08, 0.009, mat('trousers', (0.06, 0.06, 0.08)), 0.45)
    shoes(body, mat('shoes', (0.05, 0.04, 0.04)))
    head_cover(body, 'Scarf', scarf)
    tube(arm, 'ScarfDrape', [(1.585, 0.098, 0.105, 0.03), (1.52, 0.12, 0.115, 0.03), (1.455, 0.175, 0.13, 0.03), (1.40, 0.18, 0.135, 0.03)], scarf,
         lambda c: {'Head': ss(1.47, 1.58, c.z), 'spine_03': 1 - ss(1.47, 1.58, c.z)}, seg=18, skip=lambda z, a: z > 1.55 and (a < 50 or a > 310))
    keep_faces(body, lambda c: is_head(c) or is_hand(c) or (c.z > 1.40 and abs(c.x) < 0.15))
    export('woman_manto')


def build_man():
    arm, body = load('Male')
    shirt = mat('shirt', (0.75, 0.74, 0.70))
    # loose shirt worn untucked: a smoothed shell over chest and arms, and a straight tail over the hips
    shell(body, 'Shirt', lambda c: is_top(c) and not is_hand(c), lambda c: 0.032 if abs(c.x) < 0.2 else 0.02, shirt, 0.5, smooth=8, hem=0.93)
    tube(arm, 'ShirtTail', [(1.10, 0.215, 0.165, 0.03), (1.02, 0.232, 0.18, 0.03), (0.9, 0.236, 0.182, 0.035), (0.8, 0.238, 0.184, 0.038)], shirt, lambda c: hang_weights(c, leg=0.25), seg=20)
    shell(body, 'Trousers', lambda c: is_leg(c) and c.z > 0.08, 0.014, mat('trousers', (0.12, 0.12, 0.15)), 0.45, smooth=3)
    shoes(body, mat('shoes', (0.08, 0.05, 0.03)))
    hair = mat('hair', (0.05, 0.04, 0.035))
    add_hair(arm, 'Hair_SimpleParted', 'Hair', hair); add_hair(arm, 'Hair_Buzzed', 'HairShort', hair); add_hair(arm, 'Hair_Beard', 'Beard', hair)
    keep_faces(body, lambda c: is_head(c) or is_hand(c) or (c.z > 1.40 and abs(c.x) < 0.15))
    export('man')


def build_cleric():
    arm, body = load('Male')
    robe, cloak = mat('robe', (0.62, 0.60, 0.55)), mat('aba', (0.16, 0.12, 0.09))
    shell(body, 'Robe', lambda c: is_top(c) and not is_hand(c), lambda c: 0.03 if abs(c.x) < 0.2 else 0.02, robe, 0.5, smooth=6, hem=0.93)
    tube(arm, 'RobeSkirt', [(1.08, 0.215, 0.165, 0.03), (1.02, 0.235, 0.185, 0.03), (0.9, 0.24, 0.185, 0.04), (0.6, 0.235, 0.18, 0.04), (0.3, 0.25, 0.195, 0.04), (0.09, 0.26, 0.205, 0.04)], robe, lambda c: hang_weights(c, leg=0.6), seg=20)
    # aba: an open cloak hanging from the shoulders down the back and sides
    tube(arm, 'Aba', [(1.50, 0.15, 0.13, 0.05), (1.44, 0.235, 0.16, 0.055), (1.2, 0.26, 0.19, 0.06), (0.9, 0.285, 0.215, 0.06), (0.5, 0.31, 0.24, 0.06), (0.13, 0.33, 0.26, 0.06)], cloak,
         lambda c: hang_weights(c, leg=0.35), seg=16, arc=(100, 260))
    # turban: a wound roll round the head
    tube(arm, 'Turban', [(1.705, 0.098, 0.112, 0.022), (1.715, 0.128, 0.142, 0.022), (1.75, 0.142, 0.156, 0.022), (1.79, 0.132, 0.146, 0.022), (1.815, 0.095, 0.105, 0.022), (1.825, 0.03, 0.035, 0.022)],
         mat('turban', (0.92, 0.92, 0.9)), lambda c: {'Head': 1}, seg=18)
    shoes(body, mat('shoes', (0.05, 0.04, 0.03)))
    add_hair(arm, 'Hair_Beard', 'Beard', mat('hair', (0.07, 0.06, 0.05)))
    keep_faces(body, lambda c: is_head(c) or is_hand(c) or (c.z > 1.40 and abs(c.x) < 0.15))
    export('man_cleric')


for f in (build_chador, build_manto, build_man, build_cleric): f()
