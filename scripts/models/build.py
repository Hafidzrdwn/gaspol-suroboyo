"""Membuat semua model di Blender. Dipanggil `npm run models:build`."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
sys.dont_write_bytecode = True

import boards
import flowers as f
import stalls
from kit import bake, write

MODELS = {
    "flowerStall/0": stalls.buckets,
    "flowerStall/1": stalls.rack,
    "flowerStall/2": stalls.meadow,
    "flowerStall/3": stalls.soil,
    "flowerBoard/0": lambda: boards.board("Selamat & Sukses", "Lobster-Regular.ttf", ["ATAS PEMBUKAAN CABANG", "WARGA RT 04 KALIASIN"], ["#17191c", "#ffd21f", "#f4f1e8", "#1f5fb0", "#f2c21a"], [f.WHITE, f.PINK, f.PURPLE], 1),
    "flowerBoard/1": lambda: boards.board("Happy Wedding", "Pacifico-Regular.ttf", ["DIMAS & RATIH", "ALUMNI SMA ANGKATAN 09"], ["#f3c6d2", "#b3123f", "#5a1630", "#ffffff", "#e0668c"], [f.PINK, f.RED, f.WHITE], 2),
    "flowerBoard/2": lambda: boards.board("Turut Berduka Cita", "KaushanScript-Regular.ttf", ["SEMOGA HUSNUL KHOTIMAH", "PAGUYUBAN PEDAGANG"], ["#0f4a34", "#ffffff", "#f3e27a", "#e9e6da", "#b9c24a"], [f.WHITE, f.YELLOW, f.WHITE], 3),
}


def main():
    write(sys.argv[sys.argv.index("--") + 1], {name: bake(make()) for name, make in MODELS.items()})


main()
