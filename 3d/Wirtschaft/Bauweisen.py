"""Bauteile der regionalen Bauweisen, zuerst die bornländische Kate.
Blender 4.x/5.x | python3 Bauweisen.py  oder  blender -b --factory-startup --python-exit-code 1 -P Bauweisen.py
Aus 3d/Wirtschaft starten. Erzeugt nur diese Module in assets/modules, danach `npm run modelle`.
Einheiten in Metern. Lokal +Y ist Norden (im glTF -Z). Bei Wänden zeigt +Y nach außen.
Vorbild: Das Unbekannte Bornland S. 3-4 (Blockbau, Seni, Sawalinka, Petschka, Polati, schönes Eck),
Die Winterwacht S. 42 und 46 (Holzhäuser, Schlamm in den Gassen),
Ritterburgen und Spelunken S. 181 (Bohlenbau) und 185 (Ölpapier und Schweinsblase statt Glas).
"""
import bpy
import bmesh
import math
import random
import sys
from mathutils import Vector
from pathlib import Path
from math import sin, cos, pi, tau

root = Path.cwd()
out = root / "assets" / "modules"
out.mkdir(parents=True, exist_ok=True)
rng = random.Random(1034)
rand = rng.uniform
V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0


def material(name, tint, rough, metal=0, graded=False, light=None):
    m = bpy.data.materials.new("M_" + name)
    m.use_nodes = True
    m.use_backface_culling = name not in ("Leaf", "Tapestry", "Flame", "Glass", "Ramp", "Cloth_Curtain")
    bs = m.node_tree.nodes.get("Principled BSDF")
    bs.inputs['Base Color'].default_value = (*tint, 1)
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Metallic'].default_value = metal
    if light:
        bs.inputs['Emission Color'].default_value = (*light, 1)
        bs.inputs['Emission Strength'].default_value = 2.8
    if graded:
        m['vertexTint'] = tint
        bs.inputs['Base Color'].default_value = (1, 1, 1, 1)
    return m


# Gleiche Namen wie in Siedlung.py: Das Spiel führt sie zu einem Material zusammen.
oak = material("Wood_Aged", (.38, .178, .076), .72, graded=True)
dark = material("Wood_Dark", (.175, .07, .029), .68, graded=True)
cut = material("Wood_Cut", (.557, .274, .097), .6, graded=True)
iron = material('Iron_Forged', (.094, .082, .075), .49, .68)
brass = material('Brass', (.72, .37, .097), .31, .78)
wool = material("Cloth_Tapestry", (.65, .066, .049), .85, graded=True)
linen = material("Linen", (.93, .75, .49), .86, graded=True)
gold = material("Embroidery", (.86, .518, .163), .48, .21)
flame = material("Flame", (1, .63, .084), .38, light=(1, .39, .066))
# Glas ist im Bornland für Bauern unbezahlbar: Fenster mit geöltem Pergament oder Schweinsblase,
# nachts hinter Läden (Ritterburgen & Spelunken S. 185). Das Spiel lässt die Haut abends glimmen.
bladder = material("Window_Bladder", (.62, .45, .22), .62)
teal = material("Damask", (.047, .285, .275), .77, graded=True)
leaf = material("Leaf", (.115, .227, .072), .85)
# Neu für die Kate.
log = material("Wood_Log", (.34, .235, .15), .82, graded=True)
moss = material("Mortar_Moss", (.17, .155, .085), .96)
thatch = material("Roof_Thatch", (.47, .37, .2), .92, graded=True)
plank = material("Roof_Plank", (.3, .21, .135), .8, graded=True)
stove = material("Lime_Stove", (.82, .79, .72), .95, graded=True)
fur = material("Cloth_Fur", (.36, .25, .15), .96, graded=True)
curtain = material("Cloth_Curtain", (.62, .1, .07), .88, graded=True)
# Die Namen sagen dem Spiel, welche Oberfläche und Patina es auflegt (Holz, Dach), wie bei den Nahmodulen.
farLog, farThatch, farWood = [material('LOD_' + k, c, .88, graded=True) for k, c in [
    ('Wood_Log', (.2, .135, .085)), ('Roof_Thatch', (.34, .27, .16)), ('Wood', (.123, .045, .02))]]
for m in (farLog, farThatch, farWood, bladder, curtain):
    m.use_backface_culling = False

ORGANIC = {log: (.26, .011, .3), thatch: (.11, .03, .7), plank: (.3, .005, .2), stove: (.42, .009, .2),
           oak: (.338, .003, .145), cut: (.338, .003, .145), dark: (.338, .003, .145), linen: (.338, .004, .145)}
part = "Module"
batches = {}


def add(points, polys, mat, bevel, density=1.5, grain=None, tint=None):
    verts, faces, coords, colours = batches.setdefault(
        (part, mat, 0 if bevel == 0 else .002 if bevel <= .004 else .007 if bevel < .014 else .016), ([], [], [], []))
    points = [V(p) for p in points]
    first = len(verts)
    verts.extend(points)
    base = mat.get("vertexTint", (1, 1, 1))
    if isinstance(tint, list):
        colours.extend([tuple(c) + (1,) for c in tint])
    else:
        if tint is not None:
            colour = tuple(tint)
        else:
            shade = rand(.62, 1.19) if mat in (oak, dark, cut, log, plank, stove, thatch, fur) else 1
            colour = tuple(shade * c for c in base)
        colours.extend([colour + (1,)] * len(points))
    du, dv = rand(0, 1), rand(0, 1)
    for face in polys:
        faces.append(tuple(first + j for j in face))
        p, q, r = (points[i] for i in face[:3])
        n = (q - p).cross(r - p)
        n = n.normalized() if n.length > 1e-9 else Z
        u = V(grain) if grain is not None else q - p
        u -= n * n.dot(u)
        u = u.normalized() if u.length > .0001 else (q - p).normalized()
        v = n.cross(u)
        coords.extend((points[i].dot(u) / density + du, points[i].dot(v) / density + dv) for i in face)


def prism(low, high, mat, bevel, grain=None, tint=None):
    n = len(low)
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    faces += [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    add(low + high, faces, mat, bevel, grain=grain, tint=tint)


def frame(p, q):
    a, b = V(p), V(q)
    d = (b - a).normalized()
    x = d.cross(Z if abs(d.z) < .99 else Y).normalized()
    return a, b, d, x, d.cross(x)


def beam(p, q, w, h, mat=oak, bevel=.007, tint=None):
    a, b, d, x, y = frame(p, q)
    section = [(-.8, -1), (.8, -1), (1, -.79), (1, .81), (.78, 1), (-.78, 1), (-1, .8), (-1, -.8)]
    low = [a + x * (u * w * .5) + y * (v * h * .5) for u, v in section]
    prism(low, [p + (b - a) for p in low], mat, min(bevel, min(w, h) * .07), grain=d, tint=tint)


def box(x, y, z, w, d, h, mat=oak, b=.006, tint=None):
    axis = max(range(3), key=lambda j: (w, d, h)[j])
    half = (X * w, Y * d, Z * h)[axis] * .5
    a = V((x, y, z))
    u, v = ((d, h), (w, h), (w, d))[axis]
    p, q = a - half, a + half
    _, _, dd, xx, yy = frame(p, q)
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    low = [p + xx * (s * u * .5) + yy * (t * v * .5) for s, t in corners]
    prism(low, [c + (q - p) for c in low], mat, b, grain=dd, tint=tint)


def cylinder(p, q, r, mat, n=12, bevel=.003, end=None, tint=None):
    a, b, d, x, y = frame(p, q)
    vs = [x * cos(i * tau / n) + y * sin(i * tau / n) for i in range(n)]
    prism([a + v * r for v in vs], [b + v * (r if end is None else end) for v in vs], mat, bevel, d, tint)


def disk(c, normal, r, mat, n=12, tint=None):
    c, normal = V(c), V(normal).normalized()
    x = normal.cross(Z if abs(normal.z) < .99 else Y).normalized()
    y = normal.cross(x)
    pts = [c + (x * cos(i * tau / n) + y * sin(i * tau / n)) * r * rand(.93, 1.05) for i in range(n)]
    add(pts, [tuple(range(n))], mat, 0, grain=x, tint=tint)


def post(x, y, z, r, h, m=iron, n=10, b=.002):
    cylinder((x, y, z), (x, y, z + h), r, m, n, b)


def turned(x, y, z, profile, m, n=14, tint=None):
    vs = [(x + r * cos(tau * j / n), y + r * sin(tau * j / n), z + h) for h, r in profile for j in range(n)]
    faces = [tuple(range(n - 1, -1, -1)), tuple(range(len(vs) - n, len(vs)))]
    for i in range(len(profile) - 1):
        for j in range(n):
            a = i * n + j
            b = i * n + (j + 1) % n
            faces.append((a, b, b + n, a + n))
    add(vs, faces, m, 0, tint=tint)


def sheet(rows, mat, thickness, tint=None, grain=None):
    """Dicke Fläche aus einem Gitter von Punkten (Zeilen gleicher Länge). Die Dicke geht entlang -Normale."""
    nr, nc = len(rows), len(rows[0])
    top = [V(p) for row in rows for p in row]
    normals = []
    for i in range(nr):
        for j in range(nc):
            a = top[i * nc + j]
            du = top[i * nc + min(j + 1, nc - 1)] - top[i * nc + max(j - 1, 0)]
            dv = top[min(i + 1, nr - 1) * nc + j] - top[max(i - 1, 0) * nc + j]
            nn = du.cross(dv)
            normals.append(nn.normalized() if nn.length > 1e-9 else Z)
    t = thickness if callable(thickness) else (lambda i, j: thickness)
    bottom = [top[k] - normals[k] * t(k // nc, k % nc) for k in range(len(top))]
    pts = top + bottom
    off = len(top)
    faces = []
    for i in range(nr - 1):
        for j in range(nc - 1):
            a, b, c, d = i * nc + j, i * nc + j + 1, (i + 1) * nc + j + 1, (i + 1) * nc + j
            faces.append((a, b, c, d))
            faces.append((d + off, c + off, b + off, a + off))
    for j in range(nc - 1):
        a, b = j, j + 1
        faces.append((b, a, a + off, b + off))
        a, b = (nr - 1) * nc + j, (nr - 1) * nc + j + 1
        faces.append((a, b, b + off, a + off))
    for i in range(nr - 1):
        a, b = i * nc, (i + 1) * nc
        faces.append((a, b, b + off, a + off))
        a, b = i * nc + nc - 1, (i + 1) * nc + nc - 1
        faces.append((b, a, a + off, b + off))
    if callable(tint):
        tops = [tint(k // nc, k % nc) for k in range(len(top))]
        tint = tops + tops
    add(pts, faces, mat, 0, grain=grain, tint=tint)


def assemble(asset):
    objects = []
    for index, ((piece, mat, bev), (verts, faces, coords, rgb)) in enumerate(batches.items(), 1):
        name = f"SM_{asset}_{piece}_{mat.name[2:]}_{index:02}"
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(verts, [], faces)
        mesh.materials.append(mat)
        mesh.update()
        uv = mesh.uv_layers.new(name='UVMap')
        for loop, co in zip(uv.data, coords):
            loop.uv = co
        tint = mesh.color_attributes.new(name="Tint", type='BYTE_COLOR', domain='POINT')
        for pt, value in zip(tint.data, rgb):
            pt.color = value
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        for f in mesh.polygons:
            f.use_smooth = True
        obj = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(obj)
        if bev:
            bevel = obj.modifiers.new("Edge radius", 'BEVEL')
            bevel.width, bevel.segments, bevel.limit_method = bev, 2, 'ANGLE'
            bevel.angle_limit = math.radians(33)
            bevel.harden_normals = True
        if mat in ORGANIC and not asset.startswith('Distant'):
            noise, strength, ratio = ORGANIC[mat]
            if mat is not thatch:
                # Das Stroh ist schon fein genug unterteilt, eine weitere Stufe kostet nur Dreiecke.
                sub = obj.modifiers.new('Organic surface', 'SUBSURF')
                sub.levels = sub.render_levels = 1
                sub.subdivision_type = 'SIMPLE'
            texture = bpy.data.textures.new('Weather_' + name, type='CLOUDS')
            texture.noise_scale = noise
            mod = obj.modifiers.new('Time and rain', 'DISPLACE')
            mod.texture = texture
            mod.strength = strength
            dec = obj.modifiers.new('Browser budget', 'DECIMATE')
            dec.ratio = ratio
            dec.use_collapse_triangulate = True
        normal = obj.modifiers.new("Area normals", 'WEIGHTED_NORMAL')
        normal.keep_sharp = True
        objects.append(obj)
    batches.clear()
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return objects


# ---------------------------------------------------------------- Blockbau
R = .125        # Stammradius
S = .225        # Abstand der Lagen
COURSES = 13    # Traufwände enden bei 2,95 m
HQ = S / 2      # Giebel- und Innenwände liegen eine halbe Lage höher (Blockverband)
TOP = R + (COURSES - 1) * S + R
PITCH = math.tan(math.radians(40))
RIDGE = TOP + .08 + 4 * PITCH
OPEN = {'Window': (.55, 1.45, 1.0, 1.92), 'Door': (.37, 1.63, 0, 2.07)}


def course_radius(k, q):
    return R * (1 + .045 * sin(k * 2.31 + q * 1.7))


def course_tint(k, q, x0=0):
    s = .86 + .13 * sin(k * 1.71 + q * .9) + .05 * sin(x0 * 3.1 + k)
    return tuple(s * c for c in log["vertexTint"])


def log_piece(x0, x1, z, k, q, y=0):
    if x1 - x0 < .04:
        return
    r = course_radius(k, q)
    cylinder((x0, y, z), (x1, y, z), r, log, 11, .0, tint=course_tint(k, q, x0))
    # Moos und Lehm in der Fuge darunter, etwas zurückgesetzt.
    if k > 0 or q:
        box((x0 + x1) / 2, y, z - S / 2, x1 - x0, .17, .05, moss, 0)


def log_wall(opening='', q=False):
    lo, hi, sill, head = OPEN.get(opening, (2, 2, 9, 9))
    base = R + (HQ if q else 0)
    if q:
        # Schwelle unter der versetzten Wand, sonst bliebe unten eine Lücke.
        box(1, 0, HQ / 2, 2, .2, HQ, dark, .004)
    for k in range(COURSES):
        z = base + k * S
        r = course_radius(k, q)
        if opening and z + r > sill + .02 and z - r < head - .02:
            log_piece(0, lo - .02, z, k, q)
            log_piece(hi + .02, 2, z, k, q)
        else:
            log_piece(0, 2, z, k, q)
    for _ in range(3):
        x = rand(.15, 1.85)
        if opening and lo - .1 < x < hi + .1:
            continue
        k = rng.randrange(COURSES)
        z = base + k * S
        for side in (-1, 1):
            disk((x, side * (R + .002), z + rand(-.03, .03)), (0, side, 0), rand(.018, .034), dark, 8)
    if opening == 'Window':
        window_frame(lo, hi, sill, head)
    if opening == 'Door':
        for x in (lo - .05, hi + .05):
            box(x, 0, head / 2 + .02, .1, .27, head + .04, dark, .004)
        box(1, 0, head + .06, hi - lo + .3, .28, .12, dark, .004)
        box(1, 0, .03, hi - lo + .1, .3, .06, cut, .004)


def scalloped(x0, x1, z, depth, count, y, mat, thick=.03, tint=None):
    """Brett mit Zapfen an der Unterkante, Schnitzarbeit an Fenster und Giebel."""
    steps = count * 6
    top, low = [], []
    for i in range(steps + 1):
        t = i / steps
        x = x0 + (x1 - x0) * t
        wave = abs(sin(pi * t * count))
        top.append((x, y + thick, z + depth * .9))
        low.append((x, y + thick, z - (1 - wave) * depth))
    sheet([low, top], mat, thick, tint=tint, grain=X)


def window_frame(lo, hi, sill, head):
    w = hi - lo
    # Laibung, Sohlbank und Glas mit Sprossen.
    for x in (lo - .03, hi + .03):
        box(x, 0, (sill + head) / 2, .07, .28, head - sill + .06, cut, .004)
    box(1, 0, head + .03, w + .14, .28, .06, cut, .004)
    box(1, .02, sill - .03, w + .2, .34, .06, cut, .004)
    box(1, 0, (sill + head) / 2, w - .02, .018, head - sill - .02, bladder, 0)
    for f in (-1, 1):
        box(1, f * .018, (sill + head) / 2, .035, .02, head - sill, dark, 0)
        for z in ((sill * 2 + head) / 3, (sill + head * 2) / 3):
            box(1, f * .018, z, w, .02, .03, dark, 0)
    # Nalitschnik außen: Seitenbretter, Giebelchen mit Bogen, Schürze mit Zapfen.
    y = R + .012
    for x in (lo - .11, hi + .11):
        box(x, y + .015, (sill + head) / 2 + .02, .1, .03, head - sill + .3, cut, .003)
        for z in (sill + .1, head - .05):
            disk((x, y + .032, z), (0, 1, 0), .028, dark, 8)
    crown = []
    for i in range(25):
        t = i / 24
        x = lo - .2 + (w + .4) * t
        arch = head + .16 + .24 * sin(pi * t) ** 1.6
        crown.append(V((x, y, arch)))
    crown += [V((hi + .2, y, head + .08)), V((lo - .2, y, head + .08))]
    prism(crown, [p + Y * .035 for p in crown], cut, .0, grain=X)
    scalloped(lo - .14, hi + .14, head + .1, .045, 6, y + .036, dark, thick=.02)
    disk((1, y + .04, head + .3), (0, 1, 0), .05, dark, 10)
    scalloped(lo - .16, hi + .16, sill - .12, .09, 5, y, cut, thick=.03)
    # Läden stehen offen und liegen an der Wand.
    for side in (-1, 1):
        x0 = lo - .16 - .44 if side < 0 else hi + .16
        for j in range(4):
            box(x0 + .055 + j * .11, R + .03, (sill + head) / 2, .105, .035, head - sill + .02, oak, .003)
        for z in (sill + .14, head - .14):
            box(x0 + .22, R + .05, z, .44, .015, .07, dark, .002)
        beam((x0 + .03, R + .052, sill + .18), (x0 + .41, R + .052, head - .18), .05, .015, dark, .002)


def corner(variant):
    """Vorköpfe einer Hausecke. A: Traufwand entlang +x, Giebelwand entlang +y. B getauscht."""
    stub = .34
    for k in range(COURSES):
        z = R + k * S
        r = course_radius(k, False)
        a, b = ((-stub, 0, z), (0, 0, z)) if variant == 'A' else ((0, -stub, z), (0, 0, z))
        cylinder(a, b, r, log, 11, .0, tint=course_tint(k, False))
        disk(a, (V(a) - V(b)).normalized(), r * .97, cut, 11, tint=(.62, .42, .25))
        zq = z + HQ
        rq = course_radius(k, True)
        a, b = ((0, -stub, zq), (0, 0, zq)) if variant == 'A' else ((-stub, 0, zq), (0, 0, zq))
        cylinder(a, b, rq, log, 11, .0, tint=course_tint(k, True))
        disk(a, (V(a) - V(b)).normalized(), rq * .97, cut, 11, tint=(.6, .4, .24))
    # Feldsteine unter der Ecke.
    for dx, dy in ((-.1, -.1), (.12, -.05), (-.05, .14)):
        box(dx, dy, .02, .34, .3, .14, oak, .02, tint=(.32, .3, .27))


def knot():
    """Innenwand, die durch die Außenwand stößt und außen als Vorkopf sichtbar wird."""
    for k in range(COURSES):
        z = R + k * S + HQ
        r = course_radius(k, True)
        cylinder((0, -.3, z), (0, 0, z), r, log, 11, .0, tint=course_tint(k, True))
        disk((0, -.3, z), (0, -1, 0), r * .97, cut, 11, tint=(.6, .4, .24))


def sawalinka():
    """Erdwall vor der Wand gegen die Kälte, oben eine Bank. Lokal -y ist außen."""
    y0, y1 = -R + .02, -R - .55
    rows = []
    for j in range(7):
        t = j / 6
        rows.append([(x, y0 + (y1 - y0) * t, .44 - .12 * t + rand(-.01, .01)) for x in (0, .5, 1, 1.5, 2)])
    for j in range(7):
        box(j * .3 + .15, y1 - .01, .2, .29, .05, .4, oak, .004)
    box(1, y1 + .02, .01, 2, .06, .04, dark, .003)
    sheet([[(x, y, z + .02) for x, y, z in row] for row in rows], moss, .05)
    for j in range(2):
        box(1, -R - .3 + j * .18 - .05, .5, 1.96, .17, .045, cut, .004)
    for x in (.3, 1.7):
        box(x, -R - .26, .47, .07, .3, .05, dark, .003)


def gable_logs(x, side):
    """Giebeldreieck als liegende Stämme über der Giebelwand (bei x)."""
    k = COURSES
    while True:
        z = R + k * S + HQ
        n0 = max(0, (z + R - TOP - .08) / PITCH)
        if 8 - 2 * n0 < .45:
            break
        r = course_radius(k, True)
        cylinder((x, n0 + .05, z), (x, 8 - n0 - .05, z), r, log, 11, .0, tint=course_tint(k, True))
        if k % 2 == 0:
            box(x, 4, z - S / 2, .17, 8 - 2 * n0, .05, moss, 0)
        k += 1
    # Lüftungsluke unter dem First, schwarz vom Rauch.
    box(x + side * .13, 4, RIDGE - 1.15, .03, .42, .3, dark, .002, tint=(.035, .02, .012))


def rafters(wood):
    for i in range(12):
        x = -.4 + i * (10.8 / 11)
        for s in (-1, 1):
            a = V((x, 4 - s * 4.7, TOP + .05 - .7 * PITCH))
            b = V((x, 4, RIDGE - .05))
            beam(a, b, .12, .14, dark, .004)
        if 0 < i < 11 and i % 2 == 0:
            beam((x, .05, TOP + .07), (x, 7.95, TOP + .07), .14, .16, dark, .004)
    for s in (-1, 1):
        for j in range(9 if wood else 12):
            t = (j + .5) / (9 if wood else 12)
            n = 4 - s * (4.6 - 4.6 * t)
            z = TOP + .12 + PITCH * (4.6 * t - .6)
            beam((-.45, n, z), (10.45, n, z), .07, .045, oak if wood else dark, .002)


def roof_surface(n, lift=0):
    d = 4 - abs(n - 4)
    return TOP + .2 + lift + PITCH * d


def thatch_roof():
    rafters(False)
    xs = [-.5 + i * .125 for i in range(89)]
    base = thatch['vertexTint']
    bands = 12
    for s in (-1, 1):
        for j in range(bands):
            a, b = j / bands - .015, (j + 1) / bands + .1
            rows = []
            lips = [rand(0, .05) + (rand(.04, .12) if rng.random() < .18 else 0) for _ in xs]
            for t in (a, a + .02, (a + b) / 2, min(b, 1.0)):
                row = []
                for x, lip in zip(xs, lips):
                    d = -.75 + 4.75 * t - (lip if t == a else lip * .3 if t == a + .02 else 0)
                    n = 4 - s * (4 - d)
                    lift = .03 * j if t <= a + .02 else 0
                    row.append((x + rand(-.012, .012), n, roof_surface(n, lift) + (.07 if t <= a + .02 else .015)))
                rows.append(row)
            if s < 0:
                rows = [row[::-1] for row in rows]
            phase = rand(0, 9)

            def streak(i, k, j=j, phase=phase):
                g = .78 + .14 * sin(k * 1.37 + phase) + .09 * sin(k * .31 + j) + rand(-.06, .06)
                g *= .62 if i == 0 else .82 if i == 1 else 1.0
                g *= .9 + .1 * j / bands
                return tuple(g * c for c in base)
            sheet(rows, thatch, lambda i, k: .17 if i == 0 else .12 if i == 1 else .06,
                  tint=streak, grain=V((0, 1, PITCH)))
    # Firstwulst und gekreuzte Reiterhölzer, die das Stroh halten.
    for x in [-.5 + i * .5 for i in range(22)]:
        cylinder((x, 4, RIDGE + .26), (x + .5, 4, RIDGE + .26), .2, thatch, 10, 0, tint=(.4, .32, .19))
    for i in range(9):
        x = .2 + i * 1.2
        for s in (-1, 1):
            beam((x - .1 * s, 4 - .85, RIDGE - .5), (x + .1 * s, 4 + .85, RIDGE - .5),
                 .06, .06, dark, .002)
            beam((x, 4 - s * .9, RIDGE - .48), (x, 4 + s * .35, RIDGE + .66), .07, .07, dark, .002)
    for x, side in ((0, -1), (10, 1)):
        gable_logs(x, side)
        for s in (-1, 1):
            a = V((x + side * .5, 4 - s * 4.75, roof_surface(4 - s * 4.75) - .12))
            b = V((x + side * .5, 4, RIDGE + .1))
            beam(a, b, .05, .26, oak, .004)


def bargeboard(x, side):
    """Geschnitzte Windbretter am Giebel (Prichelini) mit Tuch-Brett (Polotenze)."""
    for s in (-1, 1):
        a = V((x + side * .52, 4 - s * 4.8, roof_surface(4 - s * 4.8) - .05))
        b = V((x + side * .52, 4 + s * .05, RIDGE + .28))
        d = (b - a)
        L = d.length
        dirn = d.normalized()
        down = V((0, 0, -1)) - dirn * V((0, 0, -1)).dot(dirn)
        down.normalize()
        steps = 42
        edge, low = [], []
        for i in range(steps + 1):
            t = i / steps
            depth = .2 + .12 * abs(sin(pi * t * 7))
            edge.append(tuple(a + d * t + X * (side * .04)))
            low.append(tuple(a + d * t + down * depth + X * (side * .04)))
        rows = [edge, low] if (side > 0) == (s > 0) else [low, edge]
        sheet(rows, cut, .04, grain=dirn)
        for i in range(6):
            c = a + d * ((i + .5) / 6) + down * .13
            disk(c + X * (side * .025), (side, 0, 0), .04, dark, 8)
    # Polotenze: hängendes Brett unter dem First.
    top = RIDGE + .2
    pts = [V((x + side * .53, 4 - .16, top)), V((x + side * .53, 4 + .16, top))]
    for i in range(9):
        t = i / 8
        pts.append(V((x + side * .53, 4 + .16 - .32 * t, top - 1.0 - .12 * abs(sin(pi * t * 2)))))
    prism(pts, [p + X * .04 for p in pts], cut, .0, grain=Z)
    disk((x + side * .56, 4, top - .45), (side, 0, 0), .08, dark, 12)


def horse_head(x, side):
    """Ochlupen-Ende als Pferdekopf (Konjok) über dem Giebel."""
    neck = [(0, 0), (.25, 0), (.55, .18), (.72, .52), (.78, .66), (.7, .7), (.6, .62), (.68, .86),
            (.56, .78), (.5, .62), (.34, .46), (.18, .4), (0, .32)]
    pts = [V((x + side * (.4 + u), 4 - .06, RIDGE + .34 + v)) for u, v in neck]
    if side < 0:
        pts = pts[::-1]
    prism(pts, [p + Y * .12 for p in pts], cut, .0, grain=Z)
    disk((x + side * 1.06, 4 + .065, RIDGE + .34 + .58), (0, 1, 0), .025, dark, 8)
    disk((x + side * 1.06, 4 - .065, RIDGE + .34 + .58), (0, -1, 0), .025, dark, 8)


def wood_roof():
    rafters(True)
    xs = [-.5 + i * .23 for i in range(48)]
    for s in (-1, 1):
        for layer in (0, 1):
            for i, x in enumerate(xs[:-1]):
                if (i + layer) % 2:
                    continue
                w = .24
                lo = -.78 if layer == 0 else -.7
                a = V((x + .115, 4 - s * (4 - lo), roof_surface(4 - s * (4 - lo), .02 * layer)))
                b = V((x + .115, 4, RIDGE + .2 + .02 * layer))
                tint = tuple((.82 + rand(-.1, .1)) * c for c in plank['vertexTint'])
                beam(a, b, w, .035, plank, .003, tint=tint)
                # Spitz geschnittene Brettenden an der Traufe.
                tip = [a + V((-w / 2, 0, 0)), a + V((w / 2, 0, 0)), a + V((0, -s * .12, -.12 * PITCH))]
                prism(tip, [p + Z * .035 for p in tip], plank, 0, tint=tint)
    # Ochlupen: ausgehöhlter Firststamm, an beiden Enden ein Pferdekopf.
    cylinder((-.45, 4, RIDGE + .32), (10.45, 4, RIDGE + .32), .2, log, 12, 0, tint=(.3, .2, .12))
    for x, side in ((0, -1), (10, 1)):
        gable_logs(x, side)
        bargeboard(x, side)
        horse_head(x + side * .05, side)


def kate_chimney():
    for k in range(10):
        z = 2.6 + k * .2
        for dx, dy, w, d in ((-.2, 0, .12, .52), (.2, 0, .12, .52), (0, -.2, .28, .12), (0, .2, .28, .12)):
            box(dx, dy, z + .1, w + rand(-.01, .01), d, .19, stove, .01,
                tint=tuple((1 - .5 * max(0, k - 6) / 4) * c for c in stove['vertexTint']))
    box(0, 0, 4.66, .62, .62, .08, stove, .01, tint=(.3, .28, .25))
    box(0, 0, 4.58, .3, .3, .05, dark, 0, tint=(.02, .02, .02))


def dymnik():
    """Hölzerner Rauchabzug auf dem Dach für Häuser ohne Schornstein."""
    for dx, dy, w, d in ((-.18, 0, .05, .4), (.18, 0, .05, .4), (0, -.18, .4, .05), (0, .18, .4, .05)):
        box(dx, dy, 3.7, w, d, 1.6, oak, .003)
    for s in (-1, 1):
        beam((-.32, s * .05, 4.58), (.32, s * .05, 4.58), .05, .05, dark)
        a = [V((-.34, 0, 4.66)), V((.34, 0, 4.66)), V((.34, s * .34, 4.48)), V((-.34, s * .34, 4.48))]
        prism(a, [p + Z * .03 for p in a], plank, .002)
    box(0, 0, 4.5, .32, .32, .04, dark, 0, tint=(.02, .02, .02))


def ridge_bird():
    """Holzvogel auf einer Stange über dem Giebel, für Strohdächer."""
    post(0, 0, 0, .035, .7, dark, 8)
    body = [(-.24, .05), (-.05, .14), (.16, .16), (.3, .26), (.36, .24), (.3, .14), (.22, .06), (.05, -.02), (-.2, -.02)]
    pts = [V((u, -.04, .7 + v)) for u, v in body]
    prism(pts, [p + Y * .08 for p in pts], cut, .0, grain=X)
    for s in (-1, 1):
        wing = [V((-.1, s * .04, .78)), V((.12, s * .04, .82)), V((-.02, s * .22, .92))]
        prism(wing, [p + Z * .02 for p in wing], cut, 0)


def woodpile():
    """Holzstapel: lokal x 0..3 entlang der Wand, +y weg von der Wand."""
    for row in range(7):
        z = .1 + row * .17
        for i in range(17):
            x = .1 + i * .17 + (row % 2) * .08
            if x > 2.9:
                continue
            c = V((x, .28, z))
            cylinder(c - Y * .26, c + Y * .26, rand(.065, .085), log, 7, 0,
                     tint=tuple(rand(.75, 1.05) * v for v in log['vertexTint']))
            disk(c + Y * .265, (0, 1, 0), .072, cut, 7, tint=(.66, .48, .3))
    for x in (.02, 2.98):
        box(x, .28, .7, .08, .6, 1.4, dark, .003)
    a = [V((-.12, -.05, 1.46)), V((3.12, -.05, 1.46)), V((3.12, .72, 1.28)), V((-.12, .72, 1.28))]
    prism(a, [p + Z * .03 for p in a], plank, .002)


# ---------------------------------------------------------------- Innen
def petschka():
    """Großer Ofen. Mittelpunkt unten, Mundloch zeigt nach -x, der Raum liegt bei -y."""
    soot = lambda v: tuple(v * c for c in stove['vertexTint'])
    box(0, 0, .25, 2.2, 2.25, .5, stove, .02)
    for y in (-1.13, 1.13):
        box(0, y, .07, 2.24, .07, .14, dark, .004)
    for x in (-1.11, 1.11):
        box(x, 0, .07, .07, 2.3, .14, dark, .004)
    box(.05, 0, 1.1, 2.1, 2.15, 1.2, stove, .03)
    box(.05, 0, 1.79, 2.16, 2.2, .12, stove, .03, tint=soot(.8))
    # Schestok vor dem Mundloch und das gewölbte Mundloch (Tschelo).
    box(-1.22, 0, .7, .32, 1.1, .08, stove, .02, tint=soot(.82))
    pts = [V((-1.0, -.38, .76)), V((-1.0, .38, .76))]
    for i in range(11):
        a = pi * i / 10
        pts.append(V((-1.0, .38 * cos(a), 1.2 + .22 * sin(a))))
    pts = pts[:1] + pts[1:]
    prism(pts, [p + X * -.02 for p in pts], stove, 0, tint=(.06, .045, .035))
    for i in range(9):
        post(-1.03 + rand(-.03, .03), rand(-.22, .22), .78, rand(.03, .06), rand(.06, .18), flame, 6)
    turned(-1.25, .25, .74, [(0, .1), (.06, .15), (.16, .16), (.2, .12)], iron)
    turned(-1.25, -.28, .74, [(0, .08), (.05, .12), (.13, .12), (.16, .09)], iron)
    box(-1.05, 0, 1.58, .04, 1.3, .6, stove, 0, tint=soot(.45))
    # Petschurki: kleine Nischen an der Raumseite.
    for x, z in ((-.6, .95), (0, .95), (.6, 1.25)):
        box(x, -1.085, z, .26, .02, .2, stove, 0, tint=(.08, .06, .05))
    # Prilavok: Bank an der Raumseite, Stufe zur Leschanka.
    box(-.2, -1.32, .42, 1.6, .38, .05, oak, .004)
    for x in (-.9, .5):
        box(x, -1.32, .2, .06, .32, .4, dark, .003)
    # Leschanka mit Fell und Decke.
    box(.25, .1, 1.9, 1.3, 1.6, .06, fur, .02)
    box(-.35, .4, 1.92, .5, .7, .1, linen, .02)
    # Abzug (Borow) Richtung Schornstein.
    box(.5, .55, 2.3, .45, .45, .9, stove, .01, tint=soot(.7))
    # Ofengabel und Besen lehnen am Ofen.
    beam((-1.38, -.95, 0), (-1.2, -.82, 1.65), .035, .035, dark)
    beam((-1.2, -.82, 1.65), (-1.26, -.62, 1.72), .02, .02, iron)
    beam((-1.38, -1.05, 0), (-1.3, -1.0, 1.4), .03, .03, oak)
    for i in range(7):
        a = i / 6 - .5
        beam((-1.38 + a * .05, -1.05 + a * .12, .02), (-1.36, -1.04, .35), .012, .012, leaf, 0, tint=(.4, .33, .16))


def polati():
    """Polati: Bretterboden zwischen Ofen und Wand auf 2 m Höhe. Lokal x 0..1.75, y 0..1.95."""
    for i in range(9):
        box(.1 + i * .195, .98, 1.975, .19, 1.95, .05, oak, .003)
    box(.875, .04, 1.92, 1.75, .12, .12, dark, .004)
    box(.04, .98, 1.92, .1, 1.95, .1, dark, .004)
    post(.06, .06, 0, .06, 1.9, dark, 8)
    box(.5, 1.2, 2.06, .9, 1.2, .08, fur, .02)
    # Leiter an der Vorderkante.
    for x in (1.15, 1.55):
        beam((x, -.35, 0), (x, -.02, 1.98), .05, .04, oak)
    for i in range(5):
        z = .35 + i * .37
        t = z / 1.98
        beam((1.13, -.35 + .33 * t, z), (1.57, -.35 + .33 * t, z), .035, .035, cut)
    # Kellerluke vor dem Mundloch.
    for i in range(4):
        box(.35 + i * .16, 1.05, .006, .155, .64, .012, dark, 0)
    turned(.67, 1.05, .012, [(0, .045), (.012, .045)], iron, 10)


def lavka():
    """Wandbank, 2 m. Lokal -y zeigt in den Raum."""
    box(1, -.21, .43, 2, .4, .055, oak, .005)
    box(1, -.4, .36, 2, .03, .12, dark, .003)
    for x in (.15, 1, 1.85):
        box(x, -.16, .2, .06, .28, .4, dark, .003)


def polka():
    """Wandbord mit Töpfen, 2 m. Lokal -y zeigt in den Raum, z=0 ist die Bordhöhe."""
    box(1, -.14, 0, 2, .28, .035, oak, .004)
    for x in (.2, 1.8):
        beam((x, -.02, -.25), (x, -.24, -.02), .04, .05, dark)
    for i in range(6):
        x = .2 + i * .31 + rand(-.04, .04)
        h = rand(.12, .26)
        r = rand(.06, .1)
        clay = (rand(.45, .62), rand(.24, .32), rand(.13, .18))
        turned(x, -.14, .02, [(0, r * .6), (h * .4, r), (h * .85, r * .8), (h, r * .55), (h + .02, r * .62)],
               stove, 12, tint=clay)
    for x in (.45, 1.35):
        turned(x, -.12, .02, [(0, .07), (.04, .11), (.05, .11)], cut, 12)


def schrein():
    """Schönes Eck: Eckbord mit Bildtafel, Rushnyk und Lampe. Ecke im Ursprung, Bord nach +x/+y."""
    pts = [V((0, 0, 0)), V((.5, 0, 0)), V((0, .5, 0))]
    prism(pts, [p + Z * .035 for p in pts], oak, .002)
    for a, b in ((pts[1], pts[2]),):
        for i in range(8):
            t = (i + .5) / 8
            c = a.lerp(b, t)
            disk(c + V((0, 0, -.035)), (1, 1, 0), .035, dark, 8)
    # Bildtafel schräg in der Ecke.
    d = V((1, -1, 0)).normalized()
    nrm = V((1, 1, 0)).normalized()
    c = V((.17, .17, .26))
    corners = [c - d * .16 - Z * .2, c + d * .16 - Z * .2, c + d * .16 + Z * .2, c - d * .16 + Z * .2]
    prism(corners, [p - nrm * .025 for p in corners], gold, 0)
    inner = [p + nrm * .004 + (c - p) * .18 for p in corners]
    add(inner, [(0, 1, 2, 3)], teal, 0)
    disk(c + nrm * .006, nrm, .07, gold, 14)
    disk(c + nrm * .008, nrm, .035, wool, 10)
    # Rushnyk: besticktes Tuch über der Tafel.
    for s in (-1, 1):
        top = c + d * s * .2 + Z * .22
        for i in range(6):
            z0 = top.z - i * .09
            p0 = V((top.x, top.y, z0)) + nrm * .03
            quad = [p0 - d * .06, p0 + d * .06, p0 + d * .06 - Z * .09, p0 - d * .06 - Z * .09]
            add(quad, [(0, 1, 2, 3)], linen, 0, tint=(.62, .08, .05) if i in (3, 4) else (.9, .84, .72))
    # Öllampe (Lampada) an der Kette.
    turned(.33, .33, -.42, [(0, .02), (.03, .05), (.07, .055), (.08, .045)], brass, 10)
    post(.33, .33, -.34, .006, .34, iron, 5, 0)
    turned(.33, .33, -.33, [(0, .012), (.02, .02), (.05, .004)], flame, 7)


def vorhang():
    """Bunter Vorhang vor dem Kücheneck, 1,75 m breit, Stange bei z=1,98."""
    cylinder((0, 0, 1.98), (1.75, 0, 1.98), .02, dark, 8)
    rows = []
    cols = 36
    for j in range(5):
        z = 1.95 - j * .44
        rows.append([(1.75 * i / (cols - 1), .04 * sin(i * .9) + .01 * j, z) for i in range(cols)])
    # Krapprot mit schmalen Borten in Ocker, Grün und Leinen, wie ein gewebtes Bauernmuster.
    colour = {'R': (.58, .09, .05), 'O': (.72, .48, .12), 'G': (.12, .24, .12), 'L': (.86, .78, .6)}
    pattern = 'RRRORRGLGRRO'
    for i in range(cols - 1):
        strip = [[row[i], row[i + 1]] for row in rows]
        sheet(strip, curtain, .006, tint=colour[pattern[i % len(pattern)]], grain=Z)


def matka():
    box(3, 0, 0, 6.1, .3, .3, dark, .01)
    for x in (1.2, 3.0, 4.8):
        disk((x, -.152, 0), (0, -1, 0), .06, cut, 10)
    for x in (.8, 2.2, 4.1, 5.3):
        post(x, 0, -.32, .008, .18, iron, 5, 0)
        for k in range(9):
            a = k * 2.39
            beam((x, 0, -.32), (x + .1 * cos(a), .1 * sin(a), -.62 - rand(0, .12)), .02, .02, leaf, 0,
                 tint=(.25, .3, .12) if k % 2 else (.42, .36, .16))


def pritsche():
    """Einfaches Bett, Längsachse lokal y, Liegefläche bei 0,52 m."""
    for s in (-1, 1):
        box(s * .4, 0, .32, .07, 1.95, .14, dark, .004)
        for t in (-1, 1):
            box(s * .4, t * .93, .2, .08, .08, .4 if t < 0 else .75, dark, .004)
    box(0, .95, .6, .86, .05, .3, dark, .004)
    for i in range(6):
        box(0, -.8 + i * .32, .395, .78, .14, .025, oak, .002)
    box(0, 0, .45, .78, 1.84, .1, linen, .02, tint=(.66, .52, .3))
    for i in range(8):
        tint = (.5, .12, .07) if i % 2 else (.2, .25, .32)
        box(0, -.86 + i * .155, .51, .82, .155, .025, wool, .004, tint=tint)
    box(0, .72, .55, .55, .3, .09, linen, .02)
    box(0, -.2, .1, .6, .5, .2, oak, .004)


def fellbett():
    box(0, 0, .04, .78, 1.55, .08, fur, .03)
    box(.03, .02, .1, .7, 1.2, .05, wool, .02, tint=(.32, .2, .14))
    box(0, .6, .12, .45, .26, .08, linen, .02)


def schemel():
    box(0, 0, .44, .42, .42, .05, oak, .004)
    for s in (-1, 1):
        for t in (-1, 1):
            beam((s * .16, t * .16, 0), (s * .14, t * .14, .42), .045, .045, dark)
    box(0, 0, .16, .32, .04, .04, dark)


def distant_kate():
    """Fernbild: dünne Flächen, Stämme als Streifen, Dach, Giebel, Fenster und Tür."""
    def patch(v, m, tint=None):
        add(v, [tuple(range(len(v)))], m, 0, tint=tint)
    for y, side in ((0, -1), (8, 1)):
        yy = y + side * .12
        patch([(0, yy, 0), (10, yy, 0), (10, yy, TOP), (0, yy, TOP)], farLog)
        for k in range(1, COURSES):
            z = R + k * S - S / 2
            patch([(0, yy + side * .01, z - .02), (10, yy + side * .01, z - .02), (10, yy + side * .01, z + .02),
                   (0, yy + side * .01, z + .02)], farWood)
        if side < 0:
            for x0 in (0, 2, 4):
                a, b = x0 + .55, x0 + 1.45
                patch([(a - .14, yy - .02, .85), (b + .14, yy - .02, .85), (b + .14, yy - .02, 2.35),
                       (a - .14, yy - .02, 2.35)], farWood, tint=(.42, .26, .12))
                patch([(a, yy - .03, 1.0), (b, yy - .03, 1.0), (b, yy - .03, 1.92), (a, yy - .03, 1.92)], bladder)
            patch([(8.37, yy - .02, 0), (9.63, yy - .02, 0), (9.63, yy - .02, 2.07), (8.37, yy - .02, 2.07)], farWood)
    for x, side in ((0, -1), (10, 1)):
        xx = x + side * .12
        patch([(xx, 0, 0), (xx, 8, 0), (xx, 8, TOP + HQ), (xx, 0, TOP + HQ)], farLog)
        patch([(xx, 0, TOP + HQ), (xx, 8, TOP + HQ), (xx, 4, RIDGE - .05)], farLog)
    for s in (-1, 1):
        e = 4 - s * 4.75
        lo = roof_surface(e) + .05
        patch([(-.5, e, lo), (10.5, e, lo), (10.5, 4, RIDGE + .35), (-.5, 4, RIDGE + .35)], farThatch)
        patch([(-.5, e, lo), (10.5, e, lo), (10.5, e, lo - .2), (-.5, e, lo - .2)], farThatch, tint=(.24, .19, .12))


ANCHORS = {'Pritsche': ('Sleep', (0, 0, .52)), 'Fellbett': ('Sleep', (0, 0, .13)), 'Schemel': ('Seat', (0, 0, .46))}
GENERATORS = {
    'LogWall': lambda: log_wall(), 'LogWindow': lambda: log_wall('Window'), 'LogDoorway': lambda: log_wall('Door'),
    'LogWallQ': lambda: log_wall('', True), 'LogWindowQ': lambda: log_wall('Window', True),
    'LogDoorwayQ': lambda: log_wall('Door', True),
    'LogCorner': lambda: corner('A'), 'LogCornerB': lambda: corner('B'), 'LogKnoten': knot,
    'Sawalinka': sawalinka, 'KateRoofThatch': thatch_roof, 'KateRoofWood': wood_roof,
    'KateChimney': kate_chimney, 'Dymnik': dymnik, 'Firstvogel': ridge_bird, 'Holzstapel': woodpile,
    'Petschka': petschka, 'Polati': polati, 'Lavka': lavka, 'Polka': polka, 'Schrein': schrein,
    'Vorhang': vorhang, 'Matka': matka, 'Pritsche': pritsche, 'Fellbett': fellbett, 'Schemel': schemel,
    'DistantKate': distant_kate,
}
options = dict(export_format='GLB', use_selection=True, export_apply=True,
               export_texcoords=True, export_normals=True, export_yup=True,
               export_materials='EXPORT', export_draco_mesh_compression_enable=False)
if bpy.app.version >= (4, 2, 0):
    options.update(export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)

only = set(sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else set()
bpy.context.preferences.filepaths.save_version = 0
for name, build in GENERATORS.items():
    if only and name not in only:
        continue
    # Eigener Zufall je Modul: Ein einzeln neu erzeugtes Modul sieht aus wie im Gesamtlauf.
    rng.seed('Kate-' + name)
    build()
    meshes = assemble(name)
    coll = bpy.data.collections.new("KIT_" + name)
    scene.collection.children.link(coll)
    for obj in meshes:
        coll.objects.link(obj)
        scene.collection.objects.unlink(obj)
    if name in ANCHORS:
        label, pos = ANCHORS[name]
        obj = bpy.data.objects.new('SOCKET_' + label, None)
        obj.location = pos
        obj.empty_display_size = .1
        coll.objects.link(obj)
        meshes.append(obj)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in meshes:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out / (name + '.glb')), **options)
    print('Modul', name)
