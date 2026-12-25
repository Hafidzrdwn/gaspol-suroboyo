"""Huruf dan bentuk dasar papan. Semua ukuran dalam piksel kanvas kerja."""
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageChops, ImageColor, ImageDraw, ImageFilter, ImageFont

FONTS = Path("data/signs/fonts")
FILES = {
    "abril": "AbrilFatface-Regular",
    "alfa": "AlfaSlabOne-Regular",
    "anton": "Anton-Regular",
    "archivo": "ArchivoBlack-Regular",
    "bangers": "Bangers-Regular",
    "barlow": "BarlowCondensed-Bold",
    "barlowi": "BarlowCondensed-ExtraBoldItalic",
    "bebas": "BebasNeue-Regular",
    "bowlby": "BowlbyOneSC-Regular",
    "chango": "Chango-Regular",
    "fjalla": "FjallaOne-Regular",
    "kaushan": "KaushanScript-Regular",
    "lilita": "LilitaOne-Regular",
    "lobster": "Lobster-Regular",
    "marker": "PermanentMarker-Regular",
    "pacifico": "Pacifico-Regular",
    "passion": "PassionOne-Bold",
    "poppins": "Poppins-Bold",
    "racing": "RacingSansOne-Regular",
    "rubik": "RubikMonoOne-Regular",
    "semibold": "Poppins-SemiBold",
    "shrikhand": "Shrikhand-Regular",
    "titan": "TitanOne-Regular",
}


@lru_cache(maxsize=None)
def font(face, size):
    return ImageFont.truetype(str(FONTS / f"{FILES[face]}.ttf"), size)


def rgb(color):
    return ImageColor.getrgb(color) if isinstance(color, str) else color


def mix(a, b, share):
    return tuple(round(x + (y - x) * share) for x, y in zip(rgb(a), rgb(b)))


def light(color):
    r, g, b = rgb(color)
    return 0.3 * r + 0.59 * g + 0.11 * b > 140


def contrast(color):
    return "#151515" if light(color) else "#ffffff"


def rows_of(text, count):
    """Membagi kata ke beberapa baris yang panjangnya paling seimbang."""
    words = text.split()
    if count == 1 or len(words) < count:
        return [text]
    cuts = range(1, len(words))
    best = min(cuts, key=lambda i: abs(len(" ".join(words[:i])) - len(" ".join(words[i:]))))
    return [" ".join(words[:best]), " ".join(words[best:])]


def mask_of(rows, face, size, gap):
    """Tulisan putih di atas hitam, dipotong pas di tepi hurufnya."""
    used = font(face, size)
    boxes = [used.getbbox(row) for row in rows]
    step = round(size * gap)
    width = max(b[2] - b[0] for b in boxes)
    mask = Image.new("L", (width + 8, step * len(rows) + size))
    pen = ImageDraw.Draw(mask)
    for i, (row, box) in enumerate(zip(rows, boxes)):
        pen.text(((width - box[2] + box[0]) / 2 - box[0] + 4, i * step), row, font=used, fill=255)
    return mask.crop(mask.getbbox())


def lettering(text, face, width, height, max_rows=1, gap=0.95):
    """Tulisan sebesar mungkin di dalam kotak, boleh dibagi beberapa baris."""
    options = []
    for count in range(1, max_rows + 1):
        mask = mask_of(rows_of(text, count), face, 160, gap)
        scale = min(width / mask.width, height / mask.height)
        options.append((scale, mask))
    scale, mask = max(options, key=lambda option: option[0])
    return mask.resize((max(1, round(mask.width * scale)), max(1, round(mask.height * scale))), Image.LANCZOS)


def grown(mask, by):
    """Menebalkan huruf untuk garis tepi."""
    by = round(by)
    if by < 1:
        return mask
    wide = Image.new("L", (mask.width + 4 * by, mask.height + 4 * by))
    wide.paste(mask, (2 * by, 2 * by))
    return wide.filter(ImageFilter.MaxFilter(2 * by + 1)).filter(ImageFilter.GaussianBlur(0.8))


def stamp(canvas, mask, center, color, shift=(0, 0)):
    x = round(center[0] - mask.width / 2 + shift[0])
    y = round(center[1] - mask.height / 2 + shift[1])
    canvas.paste(Image.new("RGB", mask.size, rgb(color)), (x, y), mask)


def write(canvas, text, face, box, color, *, rows=1, edge=None, edge_px=0, shade=None, drop=0, align=0.5, turn=0):
    """Menulis di kotak (kiri, atas, kanan, bawah). `align` 0 rata kiri, 0.5 tengah."""
    if not text:
        return
    left, top, right, bottom = box
    mask = lettering(text, face, right - left - 4 * edge_px - drop, bottom - top - 2 * edge_px - drop, rows)
    if turn:
        mask = mask.rotate(turn, Image.BICUBIC, expand=True)
    room = right - left - mask.width
    center = (left + mask.width / 2 + room * align, (top + bottom) / 2)
    thick = grown(mask, edge_px)
    if shade:
        for i in range(1, max(2, round(drop)) + 1):
            stamp(canvas, thick, center, shade, (i, i))
    if edge:
        stamp(canvas, thick, center, edge)
    stamp(canvas, mask, center, color)


def disc(canvas, center, radius, color, picture=None, ring=None, ring_px=0):
    """Bulatan polos atau berisi foto, dengan cincin di tepinya."""
    big = Image.new("L", (round(radius * 8), round(radius * 8)))
    ImageDraw.Draw(big).ellipse((0, 0, big.width - 1, big.height - 1), fill=255)
    if ring:
        stamp(canvas, big.resize((round(2 * (radius + ring_px)),) * 2, Image.LANCZOS), center, ring)
    size = round(2 * radius)
    mask = big.resize((size, size), Image.LANCZOS)
    face = cover(picture, size, size) if picture else Image.new("RGB", (size, size), rgb(color))
    canvas.paste(face, (round(center[0] - radius), round(center[1] - radius)), mask)


def cover(picture, width, height):
    """Foto dipotong supaya memenuhi kotak."""
    scale = max(width / picture.width, height / picture.height)
    big = picture.resize((max(width, round(picture.width * scale)), max(height, round(picture.height * scale))), Image.LANCZOS)
    x, y = (big.width - width) // 2, (big.height - height) // 2
    return big.crop((x, y, x + width, y + height))


def fade(canvas, over, mask):
    """Menempel `over` lewat topeng yang juga menghormati tepi kanvas."""
    canvas.paste(over, (0, 0), ImageChops.multiply(mask, Image.new("L", mask.size, 255)))
