"""Latar papan dan bekas umur: pudar, debu, lipatan, karat."""
import math

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from lettering import light, mix, rgb


def noise(width, height, cell, rng):
    """Bercak halus 0 sampai 1. `cell` ukuran bercak dalam piksel."""
    small = rng.random((max(2, math.ceil(height / cell[1]) + 1), max(2, math.ceil(width / cell[0]) + 1)))
    grown = Image.fromarray((small * 255).astype("uint8")).resize((width, height), Image.BICUBIC)
    return np.asarray(grown, dtype="float32") / 255


def slope(width, height, top, bottom, angle=90):
    """Gradasi lurus dari `top` ke `bottom`."""
    turn = math.radians(angle)
    x, y = np.meshgrid(np.linspace(0, 1, width), np.linspace(0, 1, height))
    share = np.clip(x * math.cos(turn) + y * math.sin(turn), 0, 1)[..., None]
    image = np.array(rgb(top)) * (1 - share) + np.array(rgb(bottom)) * share
    return Image.fromarray(image.astype("uint8"))


def sunburst(width, height, color, other, rays=18, center=(0.5, 0.6)):
    image = Image.new("RGB", (width, height), rgb(color))
    pen = ImageDraw.Draw(image)
    cx, cy, reach = width * center[0], height * center[1], width + height
    for i in range(rays):
        a, b = (2 * math.pi * (i + part) / rays for part in (0, 0.5))
        pen.polygon([(cx, cy), (cx + reach * math.cos(a), cy + reach * math.sin(a)), (cx + reach * math.cos(b), cy + reach * math.sin(b))], fill=rgb(other))
    return image


def kawung(width, height, color, ink, cell):
    """Motif batik kawung: empat kelopak tiap petak."""
    image = Image.new("RGB", (width, height), rgb(color))
    pen = ImageDraw.Draw(image)
    petal = cell * 0.46
    for row in range(-1, math.ceil(height / cell) + 1):
        for column in range(-1, math.ceil(width / cell) + 1):
            x, y = column * cell, row * cell
            for dx, dy in ((0, 0), (cell / 2, cell / 2)):
                box = (x + dx + 2, y + dy + 2, x + dx + petal, y + dy + petal)
                pen.ellipse(box, outline=rgb(ink), width=max(2, round(cell * 0.06)))
                pen.ellipse([(box[0] + box[2]) / 2 - 2, (box[1] + box[3]) / 2 - 2, (box[0] + box[2]) / 2 + 2, (box[1] + box[3]) / 2 + 2], fill=rgb(ink))
    return image


def planks(width, height, color, rng):
    """Papan kayu atau seng bercat: sambungan mendatar dan serat."""
    grain = noise(width, height, (90, 3), rng)[..., None]
    image = np.asarray(Image.new("RGB", (width, height), rgb(color)), dtype="float32") * (0.86 + 0.2 * grain)
    for y in range(height // 3, height - 4, height // 3):
        image[y : y + 2] *= 0.62
    return Image.fromarray(np.clip(image, 0, 255).astype("uint8"))


def wobble(image, rng, reach):
    """Goyangan tangan tukang cat, supaya hurufnya tidak selurus cetakan."""
    width, height = image.size
    x, y = np.meshgrid(np.arange(width), np.arange(height))
    dx = (noise(width, height, (46, 46), rng) - 0.5) * 2 * reach
    dy = (noise(width, height, (46, 46), rng) - 0.5) * 2 * reach
    source = np.asarray(image)
    return Image.fromarray(source[np.clip(y + dy, 0, height - 1).astype(int), np.clip(x + dx, 0, width - 1).astype(int)])


def creased(image, rng, strength):
    """Kain vinil: gelombang miring dan kilap lipatan."""
    width, height = image.size
    folds = noise(width, height, (110, 380), rng) + 0.5 * noise(width, height, (34, 200), rng)
    shade = 1 + strength * np.clip(np.gradient(folds, axis=1) * 24 + 0.22 * (folds - 0.75), -0.3, 0.3)
    return scaled(image, shade)


def scaled(image, shade):
    pixels = np.asarray(image, dtype="float32") * (shade[..., None] if shade.ndim == 2 else shade)
    return Image.fromarray(np.clip(pixels, 0, 255).astype("uint8"))


def chipped(image, under, rng, amount):
    """Cat mengelupas sampai bahan di bawahnya terlihat."""
    width, height = image.size
    patches = noise(width, height, (120, 70), rng)
    flakes = 0.45 * patches + 0.3 * noise(width, height, (11, 8), rng) + 0.25 * noise(width, height, (4, 4), rng)
    mask = np.clip((flakes - (1 - amount)) * 16, 0, 0.9)
    layer = Image.new("RGB", image.size, rgb(under))
    return Image.composite(layer, image, Image.fromarray((mask * 255).astype("uint8")))


def rusted(image, rng, amount):
    """Karat dari tepi dan lelehannya."""
    width, height = image.size
    y = np.linspace(0, 1, height)[:, None]
    x = np.linspace(0, 1, width)[None, :]
    rim = np.maximum(np.abs(y - 0.5), np.abs(x - 0.5) * 0.98) * 2
    runs = noise(width, height, (9, height), rng) * 0.6 + noise(width, height, (20, 14), rng) * 0.5
    mask = np.clip((runs + rim**8 - (1.35 - amount)) * 3, 0, 0.8)
    layer = Image.new("RGB", image.size, (112, 62, 34))
    return Image.composite(layer, image, Image.fromarray((mask * 255).astype("uint8")))


def aged(image, rng, years):
    """Pudar oleh matahari dan debu jalan. `years` 0 baru, 1 sangat tua."""
    width, height = image.size
    pixels = np.asarray(image, dtype="float32")
    gray = pixels.mean(axis=2, keepdims=True)
    pale = pixels * (1 - 0.34 * years) + (gray * 0.55 + 96) * 0.34 * years
    dust = 1 - (0.1 + 0.22 * years) * noise(width, height, (60, 44), rng) * noise(width, height, (12, 160), rng)
    grit = 1 + (rng.random((height, width)) - 0.5) * 0.05
    drip = 1 - 0.3 * years * np.clip(noise(width, height, (10, height * 2), rng) - 0.55, 0, 1) * np.linspace(1.6, 0.3, height)[:, None]
    lit = np.linspace(1.04, 0.93, height)[:, None]
    return Image.fromarray(np.clip(pale * (dust * grit * drip * lit)[..., None], 0, 255).astype("uint8"))


def frame(image, color, inset, thick):
    ImageDraw.Draw(image).rectangle((inset, inset, image.width - 1 - inset, image.height - 1 - inset), outline=rgb(color), width=thick)


def grommets(image, rows=1):
    """Lubang tali di sudut spanduk."""
    pen = ImageDraw.Draw(image)
    for x in (9, image.width - 10):
        for y in (9, image.height - 10):
            pen.ellipse((x - 5, y - 5, x + 5, y + 5), fill=(150, 146, 136), outline=(60, 58, 54), width=2)


def soft_shadow(image, mask, center, blur, dark):
    """Bayangan lembut di bawah huruf timbul."""
    layer = Image.new("L", image.size)
    layer.paste(mask, (round(center[0] - mask.width / 2), round(center[1] - mask.height / 2)))
    layer = layer.filter(ImageFilter.GaussianBlur(blur)).point(lambda v: round(v * dark))
    image.paste(Image.new("RGB", image.size, (0, 0, 0)), (0, 0), layer)


def shades(color):
    """Pasangan warna sedikit lebih gelap dan lebih terang."""
    return mix(color, "#000000", 0.24 if light(color) else 0.36), mix(color, "#ffffff", 0.16)
