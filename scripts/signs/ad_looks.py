"""Kain menu warung, palang iklan, poster tempel, mural, dan papan jalan."""
import math

# Pipa lampu hias di atas Tunjungan.
LEDS = {
    "ledRose": (255, 96, 190),
    "ledViolet": (170, 110, 255),
    "ledSky": (90, 170, 255),
    "ledGold": (255, 190, 90),
    "ledMint": (90, 255, 190),
}

from PIL import Image, ImageDraw, ImageFilter

from lettering import contrast, cover, disc, light, mix, write
from surfaces import chipped, creased, frame, grommets, kawung, noise, scaled, shades, slope, sunburst, wobble


def solid(color):
    return mix(color, color, 0)


def menu(sign, size, rng):
    """Kain penutup meja warung: judul besar, foto makanan, daftar menu."""
    w, h = size
    dark, bright = shades(sign["board"])
    image = slope(w, h, bright, dark, 90) if sign["n"] % 2 else sunburst(w, h, sign["board"], bright, 22, (0.32, 0.62))
    frame(image, sign["accent"], 0, 14)
    edge = contrast(sign["ink"])
    write(image, sign["title"], sign["font"], (w * 0.06, h * 0.05, w * 0.94, h * 0.35), sign["ink"], edge=edge, edge_px=6, shade=sign["accent"], drop=6)
    left = sign["n"] % 3 != 0
    x = w * (0.3 if left else 0.7)
    disc(image, (x, h * 0.67), h * 0.27, "#ffffff", sign["photo"], "#ffffff", 8)
    words = sign["line"].split(" - ")
    room = h * 0.56 / len(words)
    for i, word in enumerate(words):
        y = h * 0.4 + i * room
        box = (w * 0.57, y, w * 0.95, y + room * 0.82) if left else (w * 0.05, y, w * 0.43, y + room * 0.82)
        write(image, word, "archivo", box, sign["ink"], align=0, edge=edge if light(sign["board"]) == light(sign["ink"]) else None, edge_px=2)
    grommets(image)
    return creased(image, rng, 0.6)


def billboard(sign, size, rng):
    """Iklan tegak: foto memenuhi papan, judul besar di atas, nama di bawah."""
    w, h = size
    if sign["photo"]:
        image = cover(sign["photo"], w, h)
        veil = slope(w, h, "#ffffff", "#000000", 90).convert("L").point(lambda v: max(0, round((v - 96) * 1.6)))
        image.paste(Image.new("RGB", size, solid(sign["board"])), (0, 0), veil.point(lambda v: min(255, v)))
    else:
        dark, bright = shades(sign["board"])
        image = slope(w, h, bright, dark, 70)
        pen = ImageDraw.Draw(image)
        for i in range(-4, 12, 2):
            pen.polygon([(i * w / 6, h), ((i + 1) * w / 6, h), ((i + 5) * w / 6, h * 0.5), ((i + 4) * w / 6, h * 0.5)], fill=mix(sign["board"], sign["accent"], 0.35))
    title_low = 0.36 if sign["photo"] else 0.56
    write(image, sign["title"], sign["font"], (w * 0.06, h * 0.04, w * 0.94, h * title_low), sign["ink"], rows=2, shade=mix(sign["board"], "#000000", 0.5), drop=6)
    pen = ImageDraw.Draw(image)
    pen.rectangle((0, h * 0.87, w, h), fill=solid(sign["accent"]))
    write(image, sign["line"], "semibold", (w * 0.05, h * 0.89, w * 0.95, h * 0.975), contrast(sign["accent"]))
    seam = mix(sign["board"], "#000000", 0.4)
    for y in (h // 3, 2 * h // 3):
        pen.line((0, y, w, y), fill=seam, width=1)
    return image


def wide_billboard(sign, size, rng):
    """Iklan melintang: foto di sisi kanan yang melebur ke warna papan, tulisan di kiri."""
    w, h = size
    dark, bright = shades(sign["board"])
    image = slope(w, h, bright, dark, 70)
    if sign["photo"]:
        shot = cover(sign["photo"], round(w * 0.62), h)
        fade = Image.linear_gradient("L").rotate(90).resize(shot.size).point(lambda v: min(255, round(v * 2.4)))
        image.paste(shot, (w - shot.width, 0), fade)
    else:
        pen = ImageDraw.Draw(image)
        for i in range(3):
            left = w * (0.66 + i * 0.12)
            pen.polygon([(left, h), (left + w * 0.06, h), (left + w * 0.2, 0), (left + w * 0.14, 0)], fill=mix(sign["board"], sign["accent"], 0.4))
    write(image, sign["title"], sign["font"], (w * 0.04, h * 0.1, w * 0.55, h * 0.66), sign["ink"], rows=2, shade=mix(sign["board"], "#000000", 0.5), drop=6)
    pen = ImageDraw.Draw(image)
    pen.rectangle((0, h * 0.78, w, h), fill=solid(sign["accent"]))
    write(image, sign["line"], "semibold", (w * 0.04, h * 0.81, w * 0.96, h * 0.97), contrast(sign["accent"]))
    return image


CALLS = ("HUB: 08xx-xxxx-xx", "WA SAJA YA", "DATANG LANGSUNG", "TLP. 031-xxxxxx", "TANPA PERANTARA")


def poster(sign, size, rng):
    """Kertas fotokopian: sobek di sudut, kusut, dan nomor telepon yang luntur."""
    w, h = size
    image = Image.new("RGB", size, solid(sign["board"]))
    pen = ImageDraw.Draw(image)
    form = sign["n"] % 4
    if form == 0:
        frame(image, sign["accent"], 6, 5)
    elif form == 1:
        pen.rectangle((0, 0, w, h * 0.42), fill=solid(sign["accent"]))
    elif form == 2:
        image = sunburst(w, h, sign["board"], shades(sign["board"])[1], 16, (0.5, 0.4))
        pen = ImageDraw.Draw(image)
    ink = contrast(sign["accent"]) if form == 1 else sign["ink"]
    write(image, sign["title"], sign["font"], (w * 0.07, h * 0.05, w * 0.93, h * 0.4), ink, rows=2)
    write(image, sign["line"], "barlow", (w * 0.08, h * 0.46, w * 0.92, h * 0.62), sign["ink"], rows=2)
    if form == 3:
        pen.line((w * 0.1, h * 0.43, w * 0.9, h * 0.43), fill=solid(sign["accent"]), width=6)
    call = CALLS[sign["n"] % len(CALLS)]
    write(image, call, ("anton", "marker", "barlow")[sign["n"] % 3], (w * 0.07, h * 0.7, w * 0.93, h * 0.86), sign["accent"] if light(sign["accent"]) != light(sign["board"]) else sign["ink"])
    creases = 1 + 0.16 * (noise(w, h, (70, 90), rng) - 0.5) + 0.12 * (noise(w, h, (16, 20), rng) - 0.5)
    image = scaled(image, creases)
    torn = Image.new("L", size, 0)
    tear = ImageDraw.Draw(torn)
    for x, y in ((0, 0), (w, 0), (0, h), (w, h)):
        reach = 6 + rng.random() * 34
        tear.polygon([(x, y), (x + (reach if x == 0 else -reach), y), (x, y + (reach * 0.8 if y == 0 else -reach * 0.8))], fill=255)
    wall = Image.new("RGB", size, (150, 143, 130))
    return Image.composite(wall, image, torn.filter(ImageFilter.GaussianBlur(0.8)))


def mural(sign, size, rng):
    """Lukisan tembok kampung: pita warna atau batik, huruf kuas, dan plester yang mengelupas."""
    w, h = size
    form = sign["n"] % 3
    if form == 0:
        image = Image.new("RGB", size, solid(sign["board"]))
        pen = ImageDraw.Draw(image)
        for i, color in enumerate(("#f2c12e", "#e8641b", "#2f8f83", "#1f4fa3")):
            low = h * (0.62 + 0.095 * i)
            wave = [(x, low + h * 0.05 * math.sin(x / w * 9 + i * 0.8)) for x in range(0, w + 16, 16)]
            pen.polygon([*wave, (w, h), (0, h)], fill=solid(color))
    elif form == 1:
        image = Image.new("RGB", size, solid(sign["board"]))
        pen = ImageDraw.Draw(image)
        step = h / 4
        for i in range(math.ceil(w / step) + 1):
            pen.polygon([(i * step, h), ((i + 0.5) * step, h - step), ((i + 1) * step, h)], fill=solid(sign["accent"] if i % 2 else sign["ink"]))
            pen.polygon([(i * step, 0), ((i + 0.5) * step, step * 0.6), ((i + 1) * step, 0)], fill=solid(sign["ink"] if i % 2 else sign["accent"]))
    else:
        image = Image.new("RGB", size, solid(sign["board"]))
        cloth = kawung(w, round(h * 0.3), mix(sign["board"], "#000000", 0.15), sign["accent"], h * 0.15)
        image.paste(cloth, (0, h - cloth.height))
    write(image, sign["title"], sign["font"], (w * 0.05, h * 0.12, w * 0.95, h * 0.5), sign["ink"], edge=sign["board"], edge_px=8, shade=mix(sign["board"], "#000000", 0.4), drop=6)
    write(image, sign["line"], "marker", (w * 0.2, h * 0.51, w * 0.8, h * 0.63), sign["ink"], edge=sign["board"], edge_px=5)
    return chipped(wobble(image, rng, 4), "#b3aa98", rng, 0.33)


def gate(sign, size, rng):
    """Papan nama di atas gapura: semen bercat dengan huruf timbul."""
    w, h = size
    image = scaled(Image.new("RGB", size, solid(sign["board"])), 0.86 + 0.2 * noise(w, h, (30, 24), rng))
    frame(image, sign["accent"], 8, 7)
    write(image, sign["title"], sign["font"], (w * 0.05, h * 0.14, w * 0.95, h * 0.6), sign["ink"], shade=mix(sign["board"], "#000000", 0.5), drop=7)
    write(image, sign["line"], "archivo", (w * 0.08, h * 0.67, w * 0.92, h * 0.85), sign["accent"])
    return image


GREEN = "#0b6644"


def board_part(sign, size, _rng):
    w, h = size
    image = Image.new("RGB", size, solid(GREEN))
    pen = ImageDraw.Draw(image)
    if sign["part"] == "bulb":
        return Image.new("RGB", size, (255, 226, 168))
    if sign["part"] in LEDS:
        return Image.new("RGB", size, LEDS[sign["part"]])
    if sign["part"] == "guideBoard":
        pen.rounded_rectangle((w * 0.03, h * 0.03, w * 0.97, h * 0.97), w * 0.06, outline="#f4f7f2", width=round(w * 0.02))
        return image
    shape = [(0, -40), (30, -6), (10, -6), (10, 40), (-10, 40), (-10, -6), (-30, -6)]
    turn = {"straight": lambda x, y: (x, y), "left": lambda x, y: (y, -x), "right": lambda x, y: (-y, x)}[sign["part"]]
    pen.polygon([(w / 2 + turn(x, y)[0] * w / 100, h / 2 + turn(x, y)[1] * h / 100) for x, y in shape], fill="#f4f7f2")
    return image


def street(sign, size, _rng):
    w, h = size
    image = Image.new("RGB", size, solid(GREEN))
    name = sign["name"].replace("Jalan ", "Jl. ", 1)
    write(image, name, "semibold", (w * 0.02, h * 0.2, w * 0.98, h * 0.74), "#f4f7f2")
    return image


def snapshot(sign, size, _rng):
    return cover(sign["photo"], *size)
