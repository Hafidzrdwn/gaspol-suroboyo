"""Melukis semua papan kota ke satu lembar gambar. Dipanggil `npm run signs:build`.

Kebutuhan: Python 3 dengan pillow dan numpy. Daftar kotak dibaca dari masukan standar.
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

import ad_looks
from chain_looks import CHAIN_LOOKS
from shop_looks import LOOKS
from surfaces import aged

WORK_SCALE = 2
PHOTOS = Path("data/signs/photos")
OUT = Path("public/signs")
SHEETS = {"laptop": (1, 84), "phone": (0.625, 82)}
AD_LOOKS = {
    "menu": (ad_looks.menu, 0.45),
    "iklan": (ad_looks.billboard, 0.2),
    "lebar": (ad_looks.wide_billboard, 0.2),
    "tempel": (ad_looks.poster, 0.8),
    "gapura": (ad_looks.gate, 0.6),
    "mural": (ad_looks.mural, 0.75),
}
CHAIN_GROUPS = ("logo", "chip", "totem")
FIXED = {"board": ad_looks.board_part, "street": ad_looks.street}


def paint(cell):
    size = (cell["w"] * WORK_SCALE, cell["h"] * WORK_SCALE)
    rng = np.random.default_rng(1000 * len(cell["group"]) + cell["n"])
    photo = cell.get("photo")
    cell["photo"] = Image.open(PHOTOS / f"{photo}.jpg").convert("RGB") if photo else None
    cell.setdefault("name", cell.get("title", ""))
    if cell["group"] in FIXED:
        image = FIXED[cell["group"]](cell, size, rng)
    elif cell["group"] in CHAIN_GROUPS:
        image = CHAIN_LOOKS[cell["look"]](cell, size, rng)
    elif cell.get("kind") == "photo":
        image = ad_looks.snapshot(cell, size, rng)
    else:
        look, years = {**LOOKS, **AD_LOOKS}[cell["look"]]
        image = aged(look(cell, size, rng), rng, years * (0.7 + 0.6 * rng.random()))
    return cell["x"], cell["y"], image.resize((cell["w"], cell["h"]), Image.LANCZOS)


def main():
    job = json.load(sys.stdin)
    sheet = Image.new("RGB", (job["width"], job["height"]), (190, 184, 170))
    with ProcessPoolExecutor(max_workers=4) as pool:
        for x, y, image in pool.map(paint, job["cells"], chunksize=8):
            sheet.paste(image, (x, y))
    OUT.mkdir(parents=True, exist_ok=True)
    for device, (scale, quality) in SHEETS.items():
        size = (round(sheet.width * scale), round(sheet.height * scale))
        path = OUT / f"{device}.webp"
        sheet.resize(size, Image.LANCZOS).save(path, quality=quality, method=6)
        print(f"{path}: {size[0]} x {size[1]}, {path.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
