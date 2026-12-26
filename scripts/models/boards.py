"""Papan bunga ucapan: papan berhuruf styrofoam, tepi pita berlipat, dan bunga di atas serta bawahnya."""
import math
from pathlib import Path

import flowers as f
from kit import Part, box, lettering, rgb, shade, tube

FONTS = Path("data/signs/fonts").resolve()
BAMBOO = rgb("#b98a4e")
WIDE, LOW, HIGH = 1.9, 0.62, 1.82
FACE_X = 0.035


def frill(color, trim):
    """Pita berlipat di sekeliling papan."""
    half, step = WIDE / 2, 0.095
    corners = [(-half, LOW), (half, LOW), (half, HIGH), (-half, HIGH)]
    parts = []
    for (y0, z0), (y1, z1) in zip(corners, corners[1:] + corners[:1]):
        length = math.hypot(y1 - y0, z1 - z0)
        count = round(length / step)
        out = (0, -1) if z0 == z1 == LOW else (0, 1) if z0 == z1 else (1 if y0 > 0 else -1, 0)
        verts, colors = [], []
        for i in range(count + 1):
            y, z = y0 + (y1 - y0) * i / count, z0 + (z1 - z0) * i / count
            fold = 0.03 if i % 2 else -0.005
            verts += [(FACE_X, y, z), (FACE_X + fold, y + out[0] * 0.085, z + out[1] * 0.085)]
            colors += [shade(color, 0.8), trim if i % 2 else color]
        faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(count)]
        part = Part(verts, faces, colors)
        a, b, c = (part.verts[i] for i in faces[0][:3])
        parts.append(part if (b - a).cross(c - a).x > 0 else part.inside_out(1))
    return parts


def spray(z, up, tints, rng):
    """Rangkaian setengah lingkaran di puncak (`up` 1) atau di kaki papan (-1)."""
    parts = []
    for n in range(15):
        angle = math.pi * (n + 0.5) / 15
        y, rise = math.cos(angle), math.sin(angle)
        blade = ((0.0, y * 0.3, z + up * rise * 0.1), (0.04, y * 0.66, z + up * rise * 0.4))
        side = 0.045
        verts = [blade[0], (0.05, (blade[0][1] + blade[1][1]) / 2 - side, (blade[0][2] + blade[1][2]) / 2), blade[1], (0.05, (blade[0][1] + blade[1][1]) / 2 + side, (blade[0][2] + blade[1][2]) / 2)]
        one = Part(verts, [(0, 1, 2, 3)], [f.LEAF, f.LEAF, f.fresh(rng), f.LEAF], airy=0.4)
        parts += [one, one.inside_out(0.85)]
    for n in range(30):
        ring = math.sqrt((n + 0.6) / 30)
        angle = math.pi * ((n * 0.618) % 1)
        at = (0.07 + 0.08 * (1 - ring), math.cos(angle) * ring * 0.5, z + up * math.sin(angle) * ring * 0.29)
        parts.append(f.blossom(at, (0.85, math.cos(angle) * 0.4, up * 0.25 + 0.2), 0.062 * (0.85 + 0.4 * rng.random()), tints[0 if ring > 0.62 else 1 + n % (len(tints) - 1)], rng))
    return parts


def board(title, title_font, lines, colors, tints, seed):
    """`colors`: papan, judul, tulisan, pita, dan ujung lipatannya."""
    rng = f.dice(seed)
    face, heading, ink, ribbon, trim = (rgb(c) for c in colors)
    tall = HIGH - LOW
    parts = [box((0.05, WIDE, tall), (0.01, 0, (LOW + HIGH) / 2), face)]
    parts += [tube((-0.02 - 0.3 * (n == 1), y * 1.1, 0), (-0.03, y, HIGH - 0.2), 0.02, 0.018, shade(BAMBOO, 0.8), 5, BAMBOO) for n, y in enumerate((-0.6, 0.0, 0.6))]
    parts += frill(ribbon, trim)
    parts.append(lettering(title, FONTS / title_font, 1.62, 0.36, heading, (FACE_X + 0.02, 0, LOW + tall * 0.7)))
    for n, line in enumerate(lines):
        parts.append(lettering(line, FONTS / "Anton-Regular.ttf", 1.6, 0.17 - 0.03 * (n == 0), ink, (FACE_X + 0.012, 0, LOW + tall * (0.4 - 0.21 * n))))
    return parts + spray(HIGH - 0.02, 1, tints, rng) + spray(LOW + 0.02, -1, tints, rng)
