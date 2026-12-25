"""Sebelas gaya papan toko dan spanduk, ditiru dari foto jalan di Surabaya dan Jombang."""
from PIL import Image, ImageDraw

from lettering import contrast, disc, light, lettering, mix, stamp, write
from surfaces import chipped, creased, frame, grommets, kawung, noise, planks, rusted, scaled, shades, slope, soft_shadow, sunburst, wobble


def plain(size, color):
    return Image.new("RGB", size, mix(color, color, 0))


def initial(name):
    return next(letter for letter in name if letter.isalpha()).upper()


def side_of(sign):
    """Foto atau lambang bergantian di kiri dan kanan."""
    return 0 if sign["n"] % 2 == 0 else 1


def beside(size, reserved, side, margin):
    """Ruang tulisan di sebelah foto."""
    left = reserved + margin if side == 0 else margin
    right = size[0] - margin if side == 0 else size[0] - reserved - margin
    return left, right


def vinyl(sign, size, rng):
    w, h = size
    dark, bright = shades(sign["board"])
    image = slope(w, h, bright, dark, 60)
    pen = ImageDraw.Draw(image)
    side = side_of(sign)
    tip = w * 0.3
    swoosh = [(0, h), (0, h * 0.46), (tip * 0.6, h * 0.8), (w * 0.62, h)]
    pen.polygon([(w - x if side else x, y) for x, y in swoosh], fill=mix(sign["accent"], sign["accent"], 0))
    reserved = 0
    if sign["photo"]:
        reserved = h * 1.12
        x = h * 0.6 if side == 0 else w - h * 0.6
        disc(image, (x, h * 0.5), h * 0.47, "#ffffff", sign["photo"], "#ffffff", h * 0.035)
    left, right = beside(size, reserved, side, w * 0.035)
    edge = sign["accent"] if light(sign["accent"]) != light(sign["ink"]) else contrast(sign["ink"])
    top = h * (0.06 if sign["line"] else 0.12)
    write(image, sign["name"], sign["font"], (left, top, right, h * (0.64 if sign["line"] else 0.88)), sign["ink"], rows=2 if w < 5 * h else 1, edge=edge, edge_px=h * 0.022, shade=dark, drop=h * 0.02)
    band = (left, h * 0.69, right, h * 0.94)
    if sign["line"]:
        fill = contrast(sign["ink"]) if not light(sign["ink"]) else sign["ink"]
        pen.rounded_rectangle(band, h * 0.12, fill=mix(fill, fill, 0))
        write(image, sign["line"], "semibold", (left + h * 0.1, h * 0.715, right - h * 0.1, h * 0.915), dark if light(fill) and not light(dark) else contrast(fill))
    grommets(image)
    return creased(image, rng, 0.5)


def burst(sign, size, rng):
    w, h = size
    dark, bright = shades(sign["board"])
    image = sunburst(w, h, sign["board"], bright if not light(sign["board"]) else mix(sign["board"], "#ffffff", 0.45), 26, (0.5, 0.7))
    reserved, side = 0, side_of(sign)
    if sign["photo"]:
        reserved = h * 1.05
        x = h * 0.56 if side == 0 else w - h * 0.56
        disc(image, (x, h * 0.5), h * 0.42, "#ffffff", sign["photo"], sign["accent"], h * 0.05)
    left, right = beside(size, reserved, side, w * 0.03)
    write(image, sign["name"], sign["font"], (left, h * 0.05, right, h * 0.66), sign["ink"], rows=2 if len(sign["name"]) > 18 else 1, edge=contrast(sign["ink"]), edge_px=h * 0.035, shade=sign["accent"], drop=h * 0.035, turn=1.5 if sign["n"] % 3 == 0 else 0)
    pen = ImageDraw.Draw(image)
    lean = h * 0.08
    pen.polygon([(left + lean, h * 0.72), (right, h * 0.72), (right - lean, h * 0.95), (left, h * 0.95)], fill=mix(sign["accent"], sign["accent"], 0))
    write(image, sign["line"], "barlow", (left + 2 * lean, h * 0.745, right - 2 * lean, h * 0.925), contrast(sign["accent"]))
    return creased(image, rng, 0.4)


def lightbox(sign, size, rng):
    w, h = size
    image = plain(size, sign["board"])
    glow = 0.9 + 0.12 * noise(w, h, (w / 5, h), rng)
    image = scaled(image, glow)
    pen = ImageDraw.Draw(image)
    disc(image, (h * 0.52, h * 0.5), h * 0.34, sign["accent"])
    write(image, initial(sign["name"]), sign["font"], (h * 0.32, h * 0.26, h * 0.72, h * 0.74), contrast(sign["accent"]))
    has_line = bool(sign["line"])
    write(image, sign["name"], sign["font"], (h, h * 0.12, w - h * 0.25, h * (0.66 if has_line else 0.86)), sign["ink"], align=0)
    write(image, sign["line"], "semibold", (h, h * 0.7, w - h * 0.25, h * 0.86), mix(sign["ink"], sign["board"], 0.2), align=0)
    pen.rectangle((0, h * 0.93, w, h), fill=mix(sign["accent"], sign["accent"], 0))
    for x in range(w // 3, w - 10, w // 3):
        pen.line((x, 0, x, h), fill=mix(sign["board"], "#000000", 0.18), width=2)
    frame(image, "#8b9196", 0, 5)
    return image


def raised(sign, size, rng):
    w, h = size
    image = scaled(plain(size, sign["board"]), 0.94 + 0.1 * noise(w, h, (260, 3), rng))
    pen = ImageDraw.Draw(image)
    for x in range(w // 4, w - 10, w // 4):
        pen.line((x, 0, x, h), fill=mix(sign["board"], "#000000", 0.45), width=2)
    has_line = bool(sign["line"])
    align = 0.5 if sign["n"] % 2 else 0
    box = (w * 0.07, h * 0.16, w * 0.93, h * (0.68 if has_line else 0.84))
    mask = lettering(sign["name"], sign["font"], box[2] - box[0], box[3] - box[1])
    center = (box[0] + mask.width / 2 + (box[2] - box[0] - mask.width) * align, (box[1] + box[3]) / 2)
    soft_shadow(image, mask, (center[0] + 7, center[1] + 9), 5, 0.75)
    side = mix(sign["ink"], "#000000", 0.45)
    for i in range(5, 0, -1):
        stamp(image, mask, center, side, (i, i))
    stamp(image, mask, center, sign["ink"])
    write(image, sign["line"], "semibold", (w * 0.07, h * 0.75, w * 0.93, h * 0.9), sign["accent"] if light(sign["accent"]) != light(sign["board"]) else sign["ink"], align=align)
    return image


def handpainted(sign, size, rng):
    w, h = size
    image = planks(w, h, sign["board"], rng)
    has_line = bool(sign["line"])
    write(image, sign["name"], sign["font"], (w * 0.04, h * 0.06, w * 0.96, h * (0.62 if has_line else 0.9)), sign["ink"], shade=sign["accent"], drop=h * 0.022, align=0.5 if sign["n"] % 3 else 0)
    if has_line:
        ImageDraw.Draw(image).line((w * 0.05, h * 0.67, w * 0.95, h * 0.665), fill=mix(sign["accent"], sign["accent"], 0), width=5)
        write(image, sign["line"], "marker" if sign["n"] % 2 else "bebas", (w * 0.06, h * 0.71, w * 0.94, h * 0.93), sign["ink"])
    image = wobble(image, rng, 3.2)
    return chipped(image, "#7d776b", rng, 0.3)


def enamel(sign, size, rng):
    w, h = size
    image = plain(size, sign["board"])
    pen = ImageDraw.Draw(image)
    pen.rectangle((0, 0, w, h * 0.12), fill=mix(sign["accent"], sign["accent"], 0))
    pen.rectangle((0, h * 0.88, w, h), fill=mix(sign["accent"], sign["accent"], 0))
    frame(image, sign["ink"], h * 0.16, 3)
    has_line = bool(sign["line"])
    write(image, sign["name"], sign["font"], (w * 0.05, h * 0.2, w * 0.95, h * (0.6 if has_line else 0.8)), sign["ink"])
    write(image, sign["line"], "fjalla", (w * 0.1, h * 0.64, w * 0.9, h * 0.81), mix(sign["ink"], sign["board"], 0.12))
    return rusted(chipped(image, "#6d675c", rng, 0.24), rng, 0.32)


def striped(sign, size, rng):
    w, h = size
    image = plain(size, sign["board"])
    pen = ImageDraw.Draw(image)
    has_line = bool(sign["line"])
    split = 0.68 if has_line else 0.9
    if sign["n"] % 2:
        pen.rectangle((0, h * split, w, h), fill=mix(sign["accent"], sign["accent"], 0))
        below = contrast(sign["accent"])
    else:
        for i, y in enumerate((split - 0.05, split - 0.015)):
            pen.rectangle((0, h * y, w, h * (y + 0.018)), fill=mix(sign["accent"] if i else sign["ink"], sign["ink"], 0))
        below = sign["ink"]
    write(image, sign["name"], sign["font"], (w * 0.03, h * 0.05, w * 0.97, h * (split - 0.07)), sign["ink"], rows=2 if len(sign["name"]) > 26 else 1)
    write(image, sign["line"], "barlow", (w * 0.04, h * (split + 0.055), w * 0.96, h * 0.95), below)
    return creased(image, rng, 0.35)


def batik(sign, size, rng):
    w, h = size
    image = plain(size, sign["board"])
    cloth = kawung(round(h * 0.85), h, mix(sign["board"], "#000000", 0.25), sign["accent"], h / 3)
    image.paste(cloth, (0, 0))
    image.paste(cloth, (w - cloth.width, 0))
    frame(image, sign["accent"], 6, 4)
    write(image, sign["name"], sign["font"], (h, h * 0.1, w - h, h * 0.66), sign["ink"], shade=mix(sign["board"], "#000000", 0.5), drop=4)
    write(image, sign["line"], "semibold", (h, h * 0.7, w - h, h * 0.88), sign["accent"] if light(sign["accent"]) != light(sign["board"]) else sign["ink"])
    return image


def over_photo(sign, size, rng):
    w, h = size
    image = plain(size, sign["board"])
    picture = sign["photo"]
    scale = w * 0.62 / picture.width
    strip = picture.resize((round(w * 0.62), round(picture.height * scale)), Image.LANCZOS)
    top = max(0, (strip.height - h) // 2)
    veil = slope(strip.width, h, "#000000", "#ffffff", 0).convert("L")
    image.paste(strip.crop((0, top, strip.width, top + h)), (w - strip.width, 0), veil)
    write(image, sign["name"], sign["font"], (w * 0.04, h * 0.08, w * 0.66, h * 0.66), sign["ink"], shade="#000000", drop=6, align=0)
    write(image, sign["line"], "semibold", (w * 0.04, h * 0.72, w * 0.66, h * 0.9), sign["accent"], align=0)
    return creased(image, rng, 0.35)


def white_cloth(sign, size, rng):
    """Spanduk warung klasik: kain putih, tulisan cetak merah dan biru, lis berwarna."""
    w, h = size
    image = plain(size, sign["board"])
    frame(image, sign["accent"], 0, round(h * 0.04))
    reserved, side = 0, side_of(sign)
    if sign["photo"]:
        reserved = h * 1.05
        x = h * 0.58 if side == 0 else w - h * 0.58
        disc(image, (x, h * 0.5), h * 0.4, "#ffffff", sign["photo"], sign["accent"], h * 0.02)
    left, right = beside(size, reserved, side, w * 0.04)
    write(image, sign["name"], sign["font"], (left, h * 0.09, right, h * 0.64), sign["ink"], rows=2 if len(sign["name"]) > 22 else 1, shade=mix(sign["ink"], "#000000", 0.6), drop=h * 0.022)
    write(image, sign["line"], "alfa", (left, h * 0.7, right, h * 0.9), sign["accent"])
    grommets(image)
    return creased(image, rng, 0.6)


def nameplate(sign, size, rng):
    w, h = size
    image = plain(size, sign["board"])
    frame(image, sign["accent"], 10, 4)
    pen = ImageDraw.Draw(image)
    pen.rectangle((h * 0.18, h * 0.2, h * 0.78, h * 0.8), fill=mix(sign["accent"], sign["accent"], 0))
    write(image, initial(sign["name"]), sign["font"], (h * 0.28, h * 0.3, h * 0.68, h * 0.7), contrast(sign["accent"]))
    box = (h * 0.95, w - h * 0.2)
    write(image, sign["name"], sign["font"], (box[0], h * 0.14, box[1], h * 0.52), sign["ink"], align=0)
    write(image, sign["line"], "semibold", (box[0], h * 0.56, box[1], h * 0.72), sign["ink"], align=0)
    write(image, sign.get("note", ""), "barlow", (box[0], h * 0.75, box[1], h * 0.88), mix(sign["ink"], sign["board"], 0.25), align=0)
    return image


LOOKS = {
    "vinil": (vinyl, 0.25),
    "sinar": (burst, 0.35),
    "neon": (lightbox, 0.2),
    "timbul": (raised, 0.2),
    "cat": (handpainted, 0.7),
    "lama": (enamel, 0.9),
    "garis": (striped, 0.4),
    "batik": (batik, 0.35),
    "foto": (over_photo, 0.3),
    "putih": (white_cloth, 0.5),
    "plat": (nameplate, 0.35),
}
