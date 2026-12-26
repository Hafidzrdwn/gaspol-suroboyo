"""Lapak di depan kios bunga Jalan Kayoon. Muka jualnya ke +x."""
import math

from mathutils import Matrix

import flowers as f
from kit import Part, box, rgb, shade, tube, wobble

WOOD = rgb("#8d6a45")
WIRE = rgb("#d9d9d2")
BLACK = rgb("#26282a")
TERRACOTTA = rgb("#a55a3c")


def buckets():
    """Dua tingkat bangku kayu berisi ember bunga berbungkus kertas."""
    rng = f.dice(3)
    parts = [box((0.36, 1.9, 0.05), (-0.24, 0, 0.42), WOOD)]
    parts += [box((0.32, 0.06, 0.4), (-0.24, y, 0.2), shade(WOOD, 0.8)) for y in (-0.8, 0.8)]
    tints = [f.PINK, f.WHITE, f.PURPLE, f.YELLOW, f.PEACH, f.WHITE, f.PINK, f.RED, f.PURPLE, f.WHITE]
    for n in range(8):
        row, place = divmod(n, 4)
        x, y, z = (-0.24, 0.17)[row], -0.69 + place * 0.46 + 0.03 * row, (0.445, 0)[row]
        parts += f.bucket(x, y, z)
        for k in range(3):
            angle = k * 2.1 + rng.random()
            at = (x + math.cos(angle) * 0.05, y + math.sin(angle) * 0.05, z + 0.12)
            parts += f.bunch(at, angle, 0.22 + 0.14 * rng.random(), tints[(n + k // 2) % len(tints)], rng)
    return parts


def rack():
    """Rak kawat berisi buket hadiah, dengan keranjang mawar di kakinya."""
    rng = f.dice(8)
    parts = [box((0.02, 0.02, 1.75), (x, y, 0.875), WIRE) for x in (-0.42, -0.08) for y in (-0.92, 0.92)]
    for z in (0.52, 1.12):
        parts += [box((0.018, 1.86, 0.018), (x, 0, z), WIRE) for x in (-0.42, -0.25, -0.08)]
    wraps = ["#e7c9c1", "#efe3c4", "#f1efe9", "#3a1a20", "#8ec1de", "#e0318c", "#d9b45a", "#c9b2dc"]
    hearts = [[f.PINK, f.WHITE], [f.YELLOW], [f.WHITE, f.PEACH], [f.RED, f.MAROON], [f.SKY, f.WHITE], [f.PINK, f.RED], [f.YELLOW, f.WHITE], [f.LILAC, f.PURPLE]]
    for n, (wrap, tints) in enumerate(zip(wraps, hearts)):
        row, place = divmod(n, 4)
        parts += f.gift((-0.25, -0.69 + place * 0.46, 0.53 + 0.6 * row), rgb(wrap), tints, rng)
    bins = [("#e9e7df", f.PEACH), ("#ecd9a4", f.RED), ("#c8b9da", f.LILAC), ("#dcdcd8", f.PINK), ("#d9d23a", f.PEACH)]
    for n, (color, tints) in enumerate(bins):
        y = -0.76 + n * 0.38
        parts += f.bucket(0.2, y, 0, 0.27, 0.13, rgb(color), 7)
        parts += f.dome((0.2, y, 0.27), 0.135, 9, 0.058, [tints], rng, 0.8, 6)
    return parts


def meadow():
    """Gerumbul aster ungu dan putih, dan seikat besar sedap malam."""
    rng = f.dice(21)
    parts = []
    heaps = [(-0.18, -0.62, 0.3, [f.PURPLE, f.LILAC]), (0.16, -0.24, 0.27, [f.LILAC, f.PINK]), (-0.2, 0.12, 0.31, [f.WHITE]), (0.2, 0.42, 0.24, [f.SKY, f.WHITE])]
    for x, y, radius, tints in heaps:
        parts += f.bucket(x, y, 0, 0.3, 0.17, BLACK)
        parts.append(tube((x, y, 0.26), (x, y, 0.52), 0.1, radius * 0.85, shade(f.LEAF, 0.6), 7, f.LEAF))
        parts += f.dome((x, y, 0.5), radius, 48, 0.05, tints, rng, 0.75, 4)
    x, y = -0.12, 0.8
    parts += f.bucket(x, y, 0, 0.36, 0.17)
    for n in range(30):
        angle, spread = n * 2.4, 0.03 + 0.11 * rng.random()
        foot = (x + math.cos(angle) * spread * 0.6, y + math.sin(angle) * spread * 0.6, 0.25)
        tip = (x + math.cos(angle) * spread * 2.1, y + math.sin(angle) * spread * 2.1, 1.02 + 0.2 * rng.random())
        parts.append(tube(foot, tip, 0.008, 0.006, f.LEAF, 3, f.FRESH))
        bud = tuple(p + (q - p) * 0.8 for p, q in zip(foot, tip))
        parts.append(tube(bud, tip, 0.024, 0.006, rgb("#c3cf96"), 3, rgb("#f3f1df")))
    return parts


def sack(at, turn, color, salt):
    """Karung plastik: bantal yang gemuk di tengah dan kempis di tepi."""
    across, along = 4, 5
    verts, colors = [], []
    for sign in (1, -1):
        for i in range(across + 1):
            for j in range(along + 1):
                u, v = 2 * i / across - 1, 2 * j / along - 1
                puff = max(0.0, (1 - u ** 4) * (1 - v ** 4)) ** 0.5
                dent = 0.018 * wobble((u, v, sign), 2.2, salt)
                verts.append((0.21 * u * (1 - 0.06 * v * v), 0.31 * v, sign * 0.075 * puff + dent * puff))
                colors.append(shade(color, 0.86 + 0.2 * wobble((u, v, 3), 3, salt) + 0.06 * sign))
    row, half = along + 1, (across + 1) * (along + 1)
    faces = []
    for i in range(across):
        for j in range(along):
            a, b, c, d = i * row + j, (i + 1) * row + j, (i + 1) * row + j + 1, i * row + j + 1
            faces += [(a, b, c, d), (half + d, half + c, half + b, half + a)]
    return Part(verts, faces, colors, smooth=True).turned(Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Z"))


def soil():
    """Tumpukan karung tanah dan pupuk, dengan pot puring di atasnya."""
    rng = f.dice(5)
    stacks = [(-0.7, "#2456b4", 4), (-0.02, "#d9b332", 6), (0.66, "#2a8f74", 3)]
    parts = []
    for y, color, count in stacks:
        for n in range(count):
            at = (-0.12 + 0.04 * rng.random(), y + 0.05 * (rng.random() - 0.5), 0.07 + n * 0.125)
            parts.append(sack(at, 0.12 * (rng.random() - 0.5), rgb(color), n + y * 9))
        if count < 6:
            parts += croton((-0.12, y, 0.01 + count * 0.125), BLACK, rng)
    for y in (-0.55, 0.0, 0.5):
        parts += croton((0.3, y, 0), TERRACOTTA if y else BLACK, rng)
    return parts


def croton(at, pot, rng):
    x, y, z = at
    parts = [tube((x, y, z), (x, y, z + 0.2), 0.085, 0.12, shade(pot, 0.8), 7, pot), f.disc((x, y, z + 0.18), 0.115, rgb("#33261c"), 7)]
    tips = [rgb("#d8662f"), rgb("#c9b037"), rgb("#7fa53c"), rgb("#c33a4c")]
    for n in range(13):
        rise = 0.1 + 0.2 * rng.random()
        parts += f.leaf((x, y, z + 0.2 + 0.1 * (n % 3)), n * 2.4 + rng.random(), 0.2 + 0.08 * rng.random(), 0.09, rise, f.fresh(rng), tips[int(rng.random() * 4)])
    return parts
