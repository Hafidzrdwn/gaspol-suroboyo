import { hash, randomFrom } from '../textures/noise';

/** Petak gambar daun dan kulit pohon, berurutan kiri ke kanan lalu ke atas. */
const CELLS = ['fine', 'broad', 'palmate', 'blossom', 'droop', 'frond', 'fan', 'bark'] as const;
export type CellName = (typeof CELLS)[number];
const CELL_PX = 256;
const COLUMNS = 4;
/** Tepi petak yang tidak dipakai, supaya petak tetangga tidak merembes. */
const INSET = 4 / CELL_PX;
export const SHEET = { width: CELL_PX * COLUMNS, height: (CELL_PX * CELLS.length) / COLUMNS } as const;

type Rgb = readonly [r: number, g: number, b: number];

export function cellUv(cell: CellName, u: number, v: number): readonly [number, number] {
  const n = CELLS.indexOf(cell);
  const inset = (t: number) => INSET + t * (1 - 2 * INSET);
  return [
    ((n % COLUMNS) + inset(u)) / COLUMNS,
    (Math.floor(n / COLUMNS) + inset(v)) / (CELLS.length / COLUMNS),
  ];
}

interface Leaf {
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
  rgb: Rgb;
}

class Cell {
  private readonly pixels: Uint8Array;
  private readonly left: number;
  private readonly bottom: number;

  constructor(pixels: Uint8Array, name: CellName, base: Rgb) {
    const n = CELLS.indexOf(name);
    this.pixels = pixels;
    this.left = (n % COLUMNS) * CELL_PX;
    this.bottom = Math.floor(n / COLUMNS) * CELL_PX;
    for (let y = 0; y < CELL_PX; y++) for (let x = 0; x < CELL_PX; x++) this.put(x, y, base, 1, 0);
  }

  put(x: number, y: number, [r, g, b]: Rgb, light: number, alpha: number): void {
    const at = ((this.bottom + y) * SHEET.width + this.left + x) * 4;
    this.pixels[at] = Math.min(255, r * light);
    this.pixels[at + 1] = Math.min(255, g * light);
    this.pixels[at + 2] = Math.min(255, b * light);
    this.pixels[at + 3] = alpha;
  }

  /** Daun lonjong dari pangkal ke ujung, satu sisi lebih terang, dengan tulang di tengah. */
  leaf({ x, y, angle, length, width, rgb }: Leaf): void {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const [endX, endY] = [x + c * length, y + s * length];
    const from = (a: number, b: number) => Math.max(0, Math.floor(Math.min(a, b) - width));
    const to = (a: number, b: number) => Math.min(CELL_PX, Math.max(a, b) + width);
    for (let py = from(y, endY); py < to(y, endY); py++) {
      for (let px = from(x, endX); px < to(x, endX); px++) {
        const along = ((px - x) * c + (py - y) * s) / length;
        const across = (py - y) * c - (px - x) * s;
        if (along < 0 || along > 1 || Math.abs(across) > width) continue;
        const half = width * Math.sin(Math.PI * along ** 0.8);
        if (Math.abs(across) > half) continue;
        const vein = Math.abs(across) < 0.6 ? 1.16 : 1;
        this.put(px, py, rgb, (across > 0 ? 1.1 : 0.88) * (0.84 + 0.28 * along) * vein, 255);
      }
    }
  }
}

const GREENS: Record<Exclude<CellName, 'blossom' | 'bark'>, Rgb> = {
  fine: [98, 120, 58],
  broad: [82, 110, 54],
  palmate: [100, 122, 66],
  droop: [68, 98, 48],
  frond: [92, 118, 60],
  fan: [84, 114, 64],
};
const MIDDLE = CELL_PX / 2;

const shaded = ([r, g, b]: Rgb, light: number, warm: number): Rgb => [
  r * light * (1 + warm),
  g * light,
  b * light * (1 - warm),
];

interface Clump {
  leaves: number;
  length: number;
  width: number;
  /** Daun per tangkai kecil, menyebar seperti jari. */
  fingers: number;
  /** Beda rona antar daun. */
  warm: number;
  rgb: Rgb;
}

/** Gumpalan daun: yang gelap di belakang dulu, yang terang di depan, tepinya bolong-bolong. */
function paintClump(cell: Cell, seed: number, { leaves, length, width, fingers, warm, rgb }: Clump): void {
  const random = randomFrom(seed);
  for (let n = 0; n < leaves; n++) {
    const depth = n / leaves;
    const angle = random() * 2 * Math.PI;
    // Beberapa ranting menjulur lebih jauh, jadi garis luarnya tidak bulat.
    const lobe = 0.78 + 0.22 * Math.sin(angle * 5 + seed);
    const out = Math.sqrt(random()) * lobe * (MIDDLE - length * 0.95);
    const [x, y] = [MIDDLE + Math.cos(angle) * out, MIDDLE + Math.sin(angle) * out];
    const tint = shaded(rgb, 0.5 + 0.62 * depth + 0.2 * (random() - 0.5), warm * (random() - 0.4));
    const facing = angle + (random() - 0.5) * 2.4;
    for (let k = 0; k < fingers; k++) {
      const turn = facing + (k - (fingers - 1) / 2) * 0.62;
      const size = length * (0.75 + 0.4 * random());
      cell.leaf({ x, y, angle: turn, length: size, width: width * (0.8 + 0.4 * random()), rgb: tint });
    }
  }
}

/** Daun panjang berombak yang menggantung dari tangkai di atas. */
function paintDroop(cell: Cell): void {
  const random = randomFrom(25);
  for (let n = 0; n < 78; n++) {
    const y = 250 - 150 * random();
    const spread = 26 + (250 - y) * 0.5;
    const x = MIDDLE + (random() - 0.5) * 2 * Math.min(100, spread);
    const angle = -Math.PI / 2 + (random() - 0.5) * 0.7 + (x - MIDDLE) * 0.0035;
    const rgb = shaded(GREENS.droop, 0.55 + 0.6 * (n / 78), 0.2 * (random() - 0.4));
    cell.leaf({ x, y, angle, length: 62 + 38 * random(), width: 7 + 3 * random(), rgb });
  }
}

/** Pelepah palem: pangkal di kiri, anak daun rapat ke kedua sisi. */
function paintFrond(cell: Cell): void {
  const random = randomFrom(26);
  for (let n = 0; n < 116; n++) {
    const along = n / 116;
    const side = n % 2 === 0 ? 1 : -1;
    const length = 118 * Math.sin(Math.PI * (0.12 + 0.84 * along)) ** 0.7 * (0.85 + 0.15 * random());
    const angle = side * (1.15 - 0.55 * along + 0.16 * (random() - 0.5));
    const rgb = shaded(GREENS.frond, 0.72 + 0.4 * random(), 0.2 * (random() - 0.3));
    cell.leaf({ x: 6 + along * 226, y: MIDDLE, angle, length, width: 4.2, rgb });
  }
  cell.leaf({ x: 0, y: MIDDLE, angle: 0, length: 250, width: 4, rgb: [128, 138, 74] });
}

/** Daun kipas bertangkai dari bawah. */
function paintFan(cell: Cell): void {
  const random = randomFrom(27);
  cell.leaf({ x: MIDDLE, y: -30, angle: Math.PI / 2, length: 170, width: 5, rgb: [120, 128, 70] });
  for (let n = 0; n < 34; n++) {
    const angle = Math.PI / 2 + (n / 33 - 0.5) * 4.1;
    const rgb = shaded(GREENS.fan, 0.75 + 0.4 * random(), 0.16 * (random() - 0.3));
    cell.leaf({ x: MIDDLE, y: 122, angle, length: 104 + 20 * random(), width: 8.5, rgb });
  }
}

function paintBark(cell: Cell): void {
  for (let y = 0; y < CELL_PX; y++) {
    for (let x = 0; x < CELL_PX; x++) {
      const groove = hash((x + Math.round(3 * Math.sin(y / 17))) >> 2, y >> 5, 28);
      const speck = hash(x >> 1, y >> 1, 29);
      const moss = hash(x >> 5, y >> 5, 30) > 0.72 ? 1.12 : 1;
      cell.put(x, y, [112, 96 * moss, 78], 0.62 + 0.36 * groove + 0.2 * speck, 255);
    }
  }
}

/** Semua daun dan kulit pohon dalam satu gambar RGBA. Baris pertama adalah sisi bawah. */
export function paintSheet(): Uint8Array<ArrayBuffer> {
  const pixels = new Uint8Array(SHEET.width * SHEET.height * 4);
  const { fine, broad, palmate } = GREENS;
  const clump = (name: CellName, seed: number, look: Clump) =>
    paintClump(new Cell(pixels, name, shaded(look.rgb, 0.8, 0)), seed, look);
  clump('fine', 21, { leaves: 330, length: 24, width: 5, fingers: 1, warm: 0.24, rgb: fine });
  clump('broad', 22, { leaves: 150, length: 40, width: 10, fingers: 1, warm: 0.24, rgb: broad });
  clump('palmate', 23, { leaves: 84, length: 27, width: 6, fingers: 5, warm: 0.16, rgb: palmate });
  clump('blossom', 24, { leaves: 170, length: 20, width: 8, fingers: 2, warm: 0.06, rgb: [232, 228, 226] });
  paintDroop(new Cell(pixels, 'droop', shaded(GREENS.droop, 0.8, 0)));
  paintFrond(new Cell(pixels, 'frond', GREENS.frond));
  paintFan(new Cell(pixels, 'fan', GREENS.fan));
  paintBark(new Cell(pixels, 'bark', [100, 86, 70]));
  return pixels;
}
