"""Alat membentuk model di Blender: bagian berwarna, gelap di sudut, dan berkas hasilnya.

Sumbu: x ke arah jalan, y ke kiri, z ke atas, dalam meter. Sama dengan sumbu sim.
"""
import gzip
import json
import math
import struct

import bmesh
import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

FORMAT_VERSION = 2
MM = 1000
AO_RAYS = 40
AO_REACH_M = 0.55
AO_DARKEST = 0.4
AO_LIFT_M = 0.012


def rgb(code):
    return tuple(int(code[i:i + 2], 16) / 255 for i in (1, 3, 5))


def mix(a, b, share):
    return tuple(p + (q - p) * share for p, q in zip(a, b))


def shade(color, amount):
    return tuple(min(1.0, max(0.0, c * amount)) for c in color)


def wobble(at, scale=1.0, salt=0.0):
    """Noise halus -1 sampai 1 yang selalu sama di titik yang sama."""
    return noise.noise(Vector(at) * scale + Vector((salt, salt * 1.7, -salt)))


class Part:
    """Potongan mesh dengan satu warna per titik.

    `smooth` membuat lekuknya halus. `airy` membelokkan arah bidang ke langit, supaya daun dan kelopak
    tipis tetap terang dari belakang, dan sejauh itu pula ia meneruskan cahaya matahari.
    """

    def __init__(self, verts, faces, colors, smooth=False, airy=0.0):
        self.verts = [Vector(v) for v in verts]
        self.faces = [tuple(f) for f in faces]
        self.colors = colors if isinstance(colors, list) else [colors] * len(self.verts)
        self.smooth = smooth
        self.airy = airy

    def moved(self, x=0, y=0, z=0):
        return self.turned(Matrix.Translation((x, y, z)))

    def turned(self, matrix):
        return Part([matrix @ v for v in self.verts], self.faces, self.colors, self.smooth, self.airy)

    def inside_out(self, amount=0.8):
        return Part(self.verts, [f[::-1] for f in self.faces], [shade(c, amount) for c in self.colors], self.smooth, self.airy)


def from_bmesh(bm, color, smooth=False):
    """`color` satu warna atau fungsi dari letak titik."""
    bm.verts.ensure_lookup_table()
    bm.verts.index_update()
    verts = [v.co.copy() for v in bm.verts]
    faces = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    colors = [color(v) for v in verts] if callable(color) else color
    return Part(verts, faces, colors, smooth)


def box(size, center, color, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(center) @ Matrix.Diagonal((*size, 1)))
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect="EDGES")
    return from_bmesh(bm, color)


def tube(start, end, low, high, color, sides=6, top=None, capped=False):
    """Kerucut terpancung dari `start` ke `end`. `top` warna ujung atasnya."""
    start, end = Vector(start), Vector(end)
    axis = end - start
    turn = Vector((0, 0, 1)).rotation_difference(axis).to_matrix()
    ring = [Vector((math.cos(a), math.sin(a), 0)) for a in (2 * math.pi * i / sides for i in range(sides))]
    verts = [start + turn @ (p * low) for p in ring] + [end + turn @ (p * high) for p in ring]
    faces = [(i, (i + 1) % sides, sides + (i + 1) % sides, sides + i) for i in range(sides)]
    if capped:
        faces.append(tuple(range(sides, 2 * sides)))
    return Part(verts, faces, [color] * sides + [top or color] * sides, smooth=sides > 5 and not capped)


def disc(center, radius, color, sides=8):
    verts = [(center[0] + radius * math.cos(a), center[1] + radius * math.sin(a), center[2]) for a in (2 * math.pi * i / sides for i in range(sides))]
    return Part(verts, [tuple(range(sides))], color)


def lettering(text, font, width, height, color, center):
    """Huruf styrofoam menghadap +x, dipaskan ke kotak selebar `width` dan setinggi `height`."""
    curve = bpy.data.curves.new("huruf", "FONT")
    curve.body = text
    curve.font = bpy.data.fonts.load(str(font), check_existing=True)
    curve.resolution_u = 1
    curve.fill_mode = "FRONT"
    holder = bpy.data.objects.new("huruf", curve)
    mesh = bpy.data.meshes.new_from_object(holder)
    xs, ys = [v.co.x for v in mesh.vertices], [v.co.y for v in mesh.vertices]
    fit = min(width / (max(xs) - min(xs)), height / (max(ys) - min(ys)))
    middle = ((max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2)
    verts = [(center[0], center[1] + (v.co.x - middle[0]) * fit, center[2] + (v.co.y - middle[1]) * fit) for v in mesh.vertices]
    faces = [tuple(p.vertices) for p in mesh.polygons]
    bpy.data.objects.remove(holder)
    part = Part(verts, faces, color)
    a, b, c = (part.verts[i] for i in faces[0][:3])
    return part if (b - a).cross(c - a).x > 0 else part.inside_out(1)


def _corners(part):
    """Titik siap gambar: letak, arah, warna, titik contoh, dan seberapa lembar ia meneruskan cahaya."""
    normals = [Vector() for _ in part.verts]
    flats = []
    for face in part.faces:
        a, b, c = (part.verts[i] for i in face[:3])
        flat = (b - a).cross(c - a)
        flats.append(flat.normalized() if flat.length > 1e-12 else Vector((0, 0, 1)))
        for i in face:
            normals[i] += flat
    sky = Vector((0, 0, 1))
    points, index = [], []
    if part.smooth:
        for at, normal, color in zip(part.verts, normals, part.colors):
            way = normal.normalized() if normal.length > 1e-12 else sky
            points.append((at, way.lerp(sky, part.airy).normalized(), color, at, part.airy))
        for face in part.faces:
            index += [i for n in range(1, len(face) - 1) for i in (face[0], face[n], face[n + 1])]
        return points, index
    for face, flat in zip(part.faces, flats):
        first = len(points)
        middle = sum((part.verts[i] for i in face), Vector()) / len(face)
        # Titik contoh digeser ke tengah bidang supaya tidak tepat di rusuk.
        way = flat.lerp(sky, part.airy).normalized()
        points += [(part.verts[i], way, part.colors[i], part.verts[i].lerp(middle, 0.18), part.airy) for i in face]
        index += [first + i for n in range(1, len(face) - 1) for i in (0, n, n + 1)]
    return points, index


def _sky_rays():
    golden = math.pi * (3 - math.sqrt(5))
    rays = []
    for i in range(AO_RAYS):
        up = math.sqrt(1 - (i + 0.5) / AO_RAYS)
        flat = math.sqrt(1 - up * up)
        rays.append(Vector((math.cos(i * golden) * flat, math.sin(i * golden) * flat, up)))
    return rays


def bake(parts):
    """Menyatukan bagian dan memanggang gelap di sudut ke warna titiknya. Tanah ikut menutupi."""
    points, index = [], []
    for part in parts:
        corners, order = _corners(part)
        index += [len(points) + i for i in order]
        points += corners
    ground = [Vector(p) for p in ((-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0))]
    solid = [at for at, *_ in points] + ground
    faces = [index[i:i + 3] for i in range(0, len(index), 3)] + [[len(points) + i for i in (0, 1, 2, 3)]]
    tree = BVHTree.FromPolygons(solid, faces)
    rays = _sky_rays()
    baked = []
    for at, way, color, probe, airy in points:
        turn = Vector((0, 0, 1)).rotation_difference(way).to_matrix()
        hidden = 0.0
        for ray in rays:
            far = tree.ray_cast(probe + way * AO_LIFT_M, turn @ ray, AO_REACH_M)[3]
            if far is not None:
                hidden += 1 - far / AO_REACH_M
        closed = min(1, 1.35 * (1 - 0.75 * airy) * hidden / AO_RAYS)
        baked.append((at, way, shade(color, 1 - (1 - AO_DARKEST) * closed), airy))
    return baked, index


def write(path, models):
    """Berkas yang sama susunannya dengan peta: panjang kepala, kepala JSON, lalu angka."""
    head, body = [], b""

    def add(kind, values):
        nonlocal body
        ref = {"offset": len(body), "count": len(values)}
        body += struct.pack(f"<{len(values)}{kind}", *values)
        body += b"\0" * (-len(body) % 4)
        return ref

    for name, (points, index) in models.items():
        head.append({
            "name": name,
            "position": add("h", [round(c * MM) for at, *_ in points for c in at]),
            "normal": add("b", [round(c * 127) for _, way, _, airy in points for c in (*way, min(1, 1.6 * airy))]),
            "color": add("B", [round(c * 255) for _, _, color, _ in points for c in (*color, 0)]),
            "index": add("H", index),
        })
        print(f"  {name:<16} {len(index) // 3} segitiga, {len(points)} titik")
    text = json.dumps({"version": FORMAT_VERSION, "models": head}, separators=(",", ":")).encode()
    text += b" " * (-(len(text) + 4) % 4)
    data = gzip.compress(struct.pack("<I", len(text)) + text + body, 9, mtime=0)
    with open(path, "wb") as file:
        file.write(data)
    print(f"{path}: {len(data) / 1024:.0f} KB")
