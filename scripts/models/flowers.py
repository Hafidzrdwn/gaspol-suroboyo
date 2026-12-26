"""Bunga, bungkus kertas, dan ember, ditiru dari foto Pasar Bunga Kayoon."""
import math
import random

from mathutils import Matrix, Vector

from kit import Part, disc, mix, rgb, shade, tube, wobble

PAPER = rgb("#eceae4")
LEAF = rgb("#4c7a34")
FRESH = rgb("#88a94a")
BUCKET = rgb("#e6e6e0")
WATER = rgb("#2c3326")

# Tepi kelopak, lalu tengahnya.
PINK = (rgb("#e79aa8"), rgb("#c9566e"))
PURPLE = (rgb("#9a4aa8"), rgb("#5c1f6b"))
WHITE = (rgb("#f4f1e6"), rgb("#cfc27a"))
YELLOW = (rgb("#f2c53a"), rgb("#b9771a"))
RED = (rgb("#c9222e"), rgb("#7d0f1c"))
PEACH = (rgb("#efb48c"), rgb("#d07a48"))
LILAC = (rgb("#b9a0d2"), rgb("#7b5aa0"))
SKY = (rgb("#8fc3df"), rgb("#4b86b3"))
MAROON = (rgb("#7e1b2c"), rgb("#4a0c18"))


def blossom(at, way, radius, tints, rng, petals=6):
    """Satu kuntum: kipas kelopak yang tepinya naik turun."""
    turn = Vector((0, 0, 1)).rotation_difference(Vector(way)).to_matrix().to_4x4()
    start = rng.random() * math.tau
    rim, core = tints
    tone = 0.84 + 0.3 * rng.random()
    ring = [(math.cos(start + math.tau * i / petals) * radius, math.sin(start + math.tau * i / petals) * radius, radius * (0.1 if i % 2 else -0.28)) for i in range(petals)]
    colors = [shade(core, tone)] + [shade(rim, tone * (1.06 if i % 2 else 0.9)) for i in range(petals)]
    faces = [(0, 1 + i, 1 + (i + 1) % petals) for i in range(petals)]
    return Part([(0, 0, radius * 0.3)] + ring, faces, colors, smooth=True, airy=0.35).turned(Matrix.Translation(at) @ turn)


def dome(center, radius, count, size, palette, rng, squash=0.7, petals=6):
    """Kuntum yang menutupi setengah bola."""
    parts = []
    golden = math.pi * (3 - math.sqrt(5))
    for i in range(count):
        up = 1 - 0.95 * (i + 0.5) / count
        flat = math.sqrt(1 - up * up)
        angle = i * golden + rng.random() * 0.5
        way = Vector((math.cos(angle) * flat, math.sin(angle) * flat, up))
        at = Vector(center) + Vector((way.x, way.y, way.z * squash)) * radius * (0.9 + 0.2 * rng.random())
        parts.append(blossom(at, way, size * (0.8 + 0.45 * rng.random()), palette[int(rng.random() * len(palette))], rng, petals))
    return parts


def leaf(at, angle, length, width, rise, color, tip):
    """Daun belah ketupat yang terlihat dari dua sisi."""
    out, side = Vector((math.cos(angle), math.sin(angle), 0)), Vector((-math.sin(angle), math.cos(angle), 0))
    base = Vector(at)
    middle = base + out * length * 0.5 + Vector((0, 0, rise))
    verts = [base, middle - side * width / 2, base + out * length + Vector((0, 0, rise * 0.7)), middle + side * width / 2]
    one = Part(verts, [(0, 1, 2, 3)], [color, color, tip, color], airy=0.6)
    return [one, one.inside_out(0.85)]


def paper(height, foot, rim, rng, color=PAPER, sides=6):
    """Kerucut kertas yang bibirnya kusut."""
    salt = rng.random() * 50
    verts, colors = [], []
    for level, radius in ((0, foot), (1, rim)):
        for i in range(sides):
            angle = math.tau * i / sides
            crease = 1 + 0.2 * level * wobble((i * 1.7, level, 0), 1, salt)
            verts.append((math.cos(angle) * radius * crease, math.sin(angle) * radius * crease, height * level * (1 + 0.16 * wobble((i * 2.3, 5, 0), 1, salt))))
            colors.append(shade(color, 0.86 + 0.16 * (i % 2)))
    faces = [(i, (i + 1) % sides, sides + (i + 1) % sides, sides + i) for i in range(sides)]
    return Part(verts, faces, colors)


def lean(parts, at, angle, tilt):
    """Miring ke arah `angle` dengan kaki di `at`."""
    matrix = Matrix.Translation(at) @ Matrix.Rotation(tilt, 4, Vector((-math.sin(angle), math.cos(angle), 0)))
    return [part.turned(matrix) for part in parts]


def bunch(at, angle, tilt, tints, rng, height=0.4):
    """Bunga potong berbungkus kertas putih, seperti yang berjajar di ember cat."""
    parts = [paper(height, 0.035, 0.1, rng), *dome((0, 0, height * 0.97), 0.088, 9, 0.043, [tints], rng, 0.75, 5)]
    return lean(parts, at, angle, tilt)


def bucket(x, y, z, height=0.34, radius=0.14, color=BUCKET, sides=8):
    return [
        tube((x, y, z), (x, y, z + height), radius * 0.82, radius, shade(color, 0.86), sides, color),
        disc((x, y, z + height * 0.86), radius * 0.97, WATER, sides),
    ]


def gift(at, wrap, tints, rng, height=0.52):
    """Buket hadiah: rok kertas di bawah ikatan, corong lebar di atasnya."""
    x, y, z = at
    knot = z + height * 0.36
    skirt = tube((x, y, z), (x, y, knot), 0.105, 0.035, shade(wrap, 0.8), 6, wrap)
    funnel = paper(height * 0.5, 0.035, 0.17, rng, wrap, 7).moved(x, y, knot)
    flowers = dome((x, y, knot + height * 0.47), 0.15, 13, 0.056, tints, rng, 0.8, 5)
    return [skirt, funnel, *flowers]


def fresh(rng):
    return mix(LEAF, FRESH, rng.random())


def dice(seed):
    return random.Random(seed)
