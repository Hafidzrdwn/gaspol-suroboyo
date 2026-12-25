"""Papan waralaba dan SPBU: kotak lampu bersih, lis yang bisa disambung, dan totem di tepi jalan."""
from PIL import Image, ImageDraw, ImageFilter

from lettering import contrast, light, mix, write
from surfaces import frame


def solid(color):
    return mix(color, color, 0)


def bands(image, sign):
    """Lis mendatar yang sama di logo dan sambungannya, jadi pertemuannya tidak terlihat."""
    w, h = image.size
    pen = ImageDraw.Draw(image)
    if light(sign["board"]):
        rows = ((0, 0.09, sign["ink"]), (0.76, 0.9, sign["ink"]), (0.9, 1, sign["accent"]))
    else:
        rows = ((0, 0.05, sign["accent"]), (0.8, 0.86, "#ffffff"), (0.86, 1, sign["accent"]))
    for top, bottom, color in rows:
        pen.rectangle((0, h * top, w, h * bottom), fill=solid(color))
    return image


def panels(image, sign, every):
    """Sambungan tipis panel aluminium."""
    pen = ImageDraw.Draw(image)
    seam = mix(sign["board"], "#000000" if light(sign["board"]) else "#ffffff", 0.12)
    for x in range(0, image.width, every):
        pen.line((x, 0, x, image.height), fill=seam, width=2)
    pen.line((0, 1, image.width, 1), fill=seam, width=2)
    return image


def clover(image, box, color, core):
    """Empat daun semanggi."""
    pen = ImageDraw.Draw(image)
    x0, y0, x1, _ = box
    size = x1 - x0
    leaf = size * 0.44
    for dx in (0, 1):
        for dy in (0, 1):
            x, y = x0 + dx * (size - leaf), y0 + dy * (size - leaf)
            pen.ellipse((x, y, x + leaf, y + leaf), fill=solid(color))
            cx, cy = x0 + size / 2, y0 + size / 2
            mx, my = x + leaf / 2, y + leaf / 2
            pen.polygon([(cx, cy), (mx + (cy - my) * 0.62, my - (cx - mx) * 0.62), (mx - (cy - my) * 0.62, my + (cx - mx) * 0.62)], fill=solid(color))
    pen.ellipse((x0 + size * 0.43, y0 + size * 0.43, x0 + size * 0.57, y0 + size * 0.57), fill=solid(core))


def minimarket(sign, size, _rng):
    w, h = size
    image = bands(Image.new("RGB", size, solid(sign["board"])), sign)
    left = w * 0.06
    if sign["id"] == "semanggi":
        clover(image, (w * 0.08, h * 0.16, w * 0.08 + h * 0.54, h * 0.7), sign["accent"], "#ffffff")
        left = w * 0.27
    write(image, sign["title"], sign["font"], (left, h * 0.15, w * 0.94, h * 0.71), sign["ink"])
    return image


def letters(sign, size, _rng):
    """Huruf timbul besar di muka gedung polos."""
    w, h = size
    image = Image.new("RGB", size, solid(sign["board"]))
    low = 0.66 if sign["line"] else 0.92
    write(image, sign["title"], sign["font"], (w * 0.03, h * 0.05, w * 0.97, h * low), sign["ink"], shade=mix(sign["board"], "#000000", 0.55), drop=5)
    write(image, sign["line"], "archivo", (w * 0.2, h * 0.72, w * 0.8, h * 0.94), sign["accent"])
    return image


def neon(sign, size, _rng):
    """Tulisan pipa neon di papan gelap, dengan pendar lembut."""
    w, h = size
    dark = Image.new("RGB", size, solid(sign["board"]))
    box = (w * 0.08, h * 0.16, w * 0.92, h * 0.84)
    halo = dark.copy()
    write(halo, sign["title"], sign["font"], box, mix(sign["board"], sign["accent"], 0.75), edge=mix(sign["board"], sign["accent"], 0.5), edge_px=6)
    image = halo.filter(ImageFilter.GaussianBlur(9))
    write(image, sign["title"], sign["font"], (box[0] + 24, box[1] + 12, box[2] - 24, box[3] - 12), sign["ink"])
    return image


def cloth(sign, size, _rng):
    """Papan bengkel: kuning polos, huruf merah besar, daftar layanan di pita biru."""
    w, h = size
    image = Image.new("RGB", size, solid(sign["board"]))
    ImageDraw.Draw(image).rectangle((0, h * 0.7, w, h), fill=solid(sign["accent"]))
    write(image, sign["title"], sign["font"], (w * 0.04, h * 0.06, w * 0.96, h * 0.64), sign["ink"])
    write(image, sign["line"], "barlow", (w * 0.03, h * 0.75, w * 0.97, h * 0.94), "#ffffff")
    return image


def strip(sign, size, _rng):
    return bands(Image.new("RGB", size, solid(sign["board"])), sign)


def panel(sign, size, _rng):
    return panels(Image.new("RGB", size, solid(sign["board"])), sign, size[0])


def flat(sign, size, _rng):
    return Image.new("RGB", size, solid(sign["board"]))


def chicken(pen, s, ink, accent):
    """Paha ayam goreng miring."""
    pen.line((s * 0.3, s * 0.74, s * 0.52, s * 0.52), fill=accent, width=round(s * 0.09))
    for x, y in ((0.24, 0.72), (0.31, 0.79)):
        pen.ellipse((s * (x - 0.055), s * (y - 0.055), s * (x + 0.055), s * (y + 0.055)), fill=accent)
    pen.ellipse((s * 0.4, s * 0.17, s * 0.82, s * 0.59), fill=ink)
    pen.polygon([(s * 0.42, s * 0.42), (s * 0.4, s * 0.62), (s * 0.58, s * 0.6)], fill=ink)
    pen.arc((s * 0.48, s * 0.25, s * 0.74, s * 0.51), 280, 20, fill=accent, width=round(s * 0.035))


def burger(pen, s, ink, accent):
    pen.pieslice((s * 0.2, s * 0.2, s * 0.8, s * 0.74), 180, 360, fill=ink)
    pen.rounded_rectangle((s * 0.18, s * 0.5, s * 0.82, s * 0.57), s * 0.03, fill=accent)
    pen.rounded_rectangle((s * 0.2, s * 0.59, s * 0.8, s * 0.67), s * 0.03, fill=ink)
    pen.rounded_rectangle((s * 0.2, s * 0.7, s * 0.8, s * 0.81), s * 0.05, fill=ink)
    for x, y in ((0.4, 0.33), (0.52, 0.28), (0.63, 0.36)):
        pen.ellipse((s * x, s * y, s * (x + 0.045), s * (y + 0.03)), fill=accent)


def cup(pen, s, ink, accent):
    pen.arc((s * 0.6, s * 0.44, s * 0.84, s * 0.68), 270, 90, fill=ink, width=round(s * 0.05))
    pen.polygon([(s * 0.24, s * 0.4), (s * 0.7, s * 0.4), (s * 0.63, s * 0.76), (s * 0.31, s * 0.76)], fill=ink)
    pen.rounded_rectangle((s * 0.18, s * 0.79, s * 0.76, s * 0.84), s * 0.02, fill=ink)
    for x in (0.38, 0.52):
        pen.line((s * x, s * 0.34, s * (x + 0.03), s * 0.27, s * x, s * 0.2), fill=accent, width=round(s * 0.035), joint="curve")


def mark(sign, size, _rng):
    w, h = size
    image = Image.new("RGB", size, solid(sign["board"]))
    if sign["mark"] == "clover":
        clover(image, (w * 0.2, h * 0.2, w * 0.8, h * 0.8), sign["ink"], sign["accent"])
    else:
        {"chicken": chicken, "burger": burger, "cup": cup}[sign["mark"]](ImageDraw.Draw(image), w, solid(sign["ink"]), solid(sign["accent"]))
    frame(image, sign["ink"], 0, 6)
    return image


def hazard(sign, size, _rng):
    """Belang yang tersambung kalau diulang ke samping."""
    w, h = size
    image = Image.new("RGB", size, solid(sign["board"]))
    pen = ImageDraw.Draw(image)
    for x in (0, w // 2):
        pen.rectangle((x, 0, x + w // 4 - 1, h), fill=solid(sign["ink"]))
    return image


def pump(sign, size, _rng):
    """Muka mesin pompa: layar angka, tombol, selang, dan pita merek."""
    w, h = size
    image = Image.new("RGB", size, solid(sign["board"]))
    pen = ImageDraw.Draw(image)
    pen.rectangle((0, 0, w, h * 0.16), fill=solid(sign["ink"]))
    pen.rectangle((0, h * 0.16, w, h * 0.19), fill=solid(sign["accent"]))
    pen.rounded_rectangle((w * 0.16, h * 0.25, w * 0.84, h * 0.5), 6, fill=(28, 34, 32))
    for i, text in enumerate(("50.000", "5.00")):
        write(image, text, "barlow", (w * 0.4, h * (0.27 + 0.11 * i), w * 0.8, h * (0.36 + 0.11 * i)), "#b9e08a", align=1)
    for i, color in enumerate(("#2f7d43", "#1f4fa3", "#b5392b")):
        x = w * (0.16 + 0.24 * i)
        pen.rectangle((x, h * 0.56, x + w * 0.2, h * 0.84), fill=solid(color))
        pen.rounded_rectangle((x + w * 0.05, h * 0.6, x + w * 0.15, h * 0.8), 4, fill=(24, 26, 28))
    pen.rectangle((0, h * 0.93, w, h), fill=(60, 64, 68))
    return image


def pointer(sign, size, _rng):
    w, h = size
    image = Image.new("RGB", size, solid(sign["board"]))
    write(image, sign["title"], "semibold", (w * 0.1, h * 0.3, w * 0.9, h * 0.7), sign["ink"])
    frame(image, sign["ink"], 8, 5)
    return image


def promo(sign, size, _rng):
    """Kartu harga kuning yang digantung di bawah kanopi."""
    w, h = size
    image = Image.new("RGB", size, solid(sign["board"]))
    ImageDraw.Draw(image).rectangle((0, 0, w, h * 0.3), fill=solid(sign["ink"]))
    write(image, sign["line"], "barlow", (w * 0.06, h * 0.06, w * 0.94, h * 0.25), contrast(sign["ink"]))
    write(image, sign["title"], "anton", (w * 0.06, h * 0.38, w * 0.94, h * 0.92), sign["ink"])
    return image


def shelf(sign, size, rng):
    """Rak bengkel: botol oli dan kotak suku cadang."""
    w, h = size
    image = Image.new("RGB", size, (46, 48, 50))
    pen = ImageDraw.Draw(image)
    colors = ("#d8232a", "#f2c12e", "#1f4fa3", "#2f7d43", "#e8e4da", "#1c1e22", "#d9622a")
    for row in range(3):
        floor, x = h * (row + 0.94) / 3, w * 0.03
        while x < w * 0.93:
            wide, tall = w * (0.04 + 0.05 * rng.random()), h * (0.14 + 0.11 * rng.random())
            pen.rectangle((x, floor - tall, x + wide, floor), fill=solid(colors[int(rng.integers(len(colors)))]))
            x += wide + w * 0.008
        pen.rectangle((0, floor, w, floor + h * 0.02), fill=solid(sign["board"]))
    return image


def prices(sign, size, _rng):
    """Totem SPBU: lambang di atas, lalu nama dan harga tiap bahan bakar."""
    w, h = size
    image = Image.new("RGB", size, solid("#f3f1ea"))
    pen = ImageDraw.Draw(image)
    pen.rectangle((0, 0, w, h * 0.4), fill=solid(sign["board"]))
    clover(image, (w * 0.3, h * 0.035, w * 0.7, h * 0.235), sign["accent"], "#ffffff")
    write(image, sign["title"], sign["font"], (w * 0.08, h * 0.26, w * 0.92, h * 0.37), sign["ink"])
    for i, (name, price, color) in enumerate(sign["rows"]):
        top = h * (0.415 + 0.146 * i)
        pen.rectangle((w * 0.04, top, w * 0.96, top + h * 0.13), fill=solid(color))
        write(image, name, "barlow", (w * 0.08, top + h * 0.03, w * 0.48, top + h * 0.1), "#ffffff", align=0)
        pen.rectangle((w * 0.52, top + h * 0.02, w * 0.93, top + h * 0.11), fill=(22, 24, 26))
        write(image, price, "barlow", (w * 0.55, top + h * 0.032, w * 0.9, top + h * 0.098), "#ffd35a", align=1)
    return image


def stacked(sign, size, _rng):
    """Papan tegak restoran: nama besar di atas, papan layanan bersusun di bawahnya."""
    w, h = size
    image = Image.new("RGB", size, solid(sign["board"]))
    pen = ImageDraw.Draw(image)
    write(image, sign["title"], sign["font"], (w * 0.07, h * 0.07, w * 0.93, h * 0.4), sign["ink"])
    for i, line in enumerate(sign["lines"]):
        top = h * (0.5 + 0.155 * i)
        pen.rectangle((w * 0.06, top, w * 0.94, top + h * 0.125), fill=solid(sign["accent"] if i % 2 == 0 else sign["ink"]))
        write(image, line, "barlow", (w * 0.1, top + h * 0.03, w * 0.9, top + h * 0.095), sign["board"])
    return image


CHAIN_LOOKS = {
    "minimarket": minimarket,
    "huruf": letters,
    "neon": neon,
    "spanduk": cloth,
    "lis": strip,
    "panel": panel,
    "polos": flat,
    "lambang": mark,
    "belang": hazard,
    "pompa": pump,
    "petunjuk": pointer,
    "promo": promo,
    "rak": shelf,
    "harga": prices,
    "susun": stacked,
}
