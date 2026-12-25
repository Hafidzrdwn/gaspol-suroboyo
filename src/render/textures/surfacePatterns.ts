import { type Field, hash, noiseField, randomFrom, SIZE } from './noise';

/** `tone` 0,5 berarti warna asli. `height` hanya dipakai untuk arah pantul cahaya. */
export interface Pattern {
  tone: Field;
  height: Field;
  /** Bagian yang masih tertutup cat di kerb, atau ubin yang merah muda. */
  paint?: Field;
}

type Cell = readonly [tone: number, edge: number];

function each(value: (i: number) => number): Field {
  const out = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < out.length; i++) out[i] = value(i);
  return out;
}

/** Butir batu di antara aspal. */
export function asphalt(): Pattern {
  const [fine, coarse, soft] = [noiseField(256, 1), noiseField(110, 2), noiseField(9, 3)];
  const height = each((i) => 0.6 * fine[i]! + 0.4 * coarse[i]!);
  const tone = each((i) => {
    const stone = fine[i]! > 0.8 ? 0.16 : 0;
    const pore = coarse[i]! < 0.2 ? -0.12 : 0;
    return 0.5 + 0.2 * (height[i]! - 0.5) + 0.1 * (soft[i]! - 0.5) + stone + pore;
  });
  return { tone, height };
}

/** Beton cor dengan guratan sapu melintang dan lubang kecil. */
export function concrete(): Pattern {
  const [broom, blotch, fine] = [noiseField(12, 4, 170), noiseField(7, 5), noiseField(200, 6)];
  const height = each((i) => 0.7 * broom[i]! + 0.3 * fine[i]! - (fine[i]! < 0.07 ? 0.5 : 0));
  const tone = each((i) => 0.5 + 0.16 * (height[i]! - 0.5) + 0.2 * (blotch[i]! - 0.5));
  return { tone, height };
}

/** Pola dari petak-petak: `cellAt` memberi rona petak dan jarak ke nat dalam piksel. */
function tiled(seed: number, jointPx: number, cellAt: (x: number, y: number) => Cell): Pattern {
  const [grain, stain] = [noiseField(180, seed), noiseField(6, seed + 1)];
  const tone = new Float32Array(SIZE * SIZE);
  const height = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < tone.length; i++) {
    const [shade, edge] = cellAt(i % SIZE, (i / SIZE) | 0);
    const raised = Math.min(1, Math.max(0, (edge - jointPx / 2) / jointPx));
    const dirt = 0.16 * (stain[i]! - 0.5) + 0.12 * (grain[i]! - 0.5);
    tone[i] = 0.24 + (0.26 + shade + dirt) * raised;
    height[i] = raised + 0.15 * grain[i]!;
  }
  return { tone, height };
}

const PAVER_CELLS = 20;

/** Paving bata 20 x 10 cm bersusun tulang ikan. */
export function paving(): Pattern {
  const unit = SIZE / PAVER_CELLS;
  return tiled(7, 1.6, (x, y) => {
    const [i, j] = [Math.floor(x / unit), Math.floor(y / unit)];
    const [fx, fy] = [x - i * unit, y - j * unit];
    const part = (((i - j) % 4) + 4) % 4;
    const isFlat = part < 2;
    const [ownX, ownY] = [part === 1 ? i - 1 : i, part === 2 ? j - 1 : j];
    const [along, across] = isFlat ? [fx + part * unit, fy] : [fy + (part === 2 ? unit : 0), fx];
    const edge = Math.min(along, 2 * unit - along, across, unit - across);
    const wrap = (n: number) => (n + PAVER_CELLS) % PAVER_CELLS;
    return [0.24 * (hash(wrap(ownX), wrap(ownY), 8) - 0.5), edge];
  });
}

const TILES = 8;

/** Ubin beton 30 cm. */
export function tiles(): Pattern {
  const unit = SIZE / TILES;
  return tiled(9, 1.8, (x, y) => {
    const [i, j] = [Math.floor(x / unit), Math.floor(y / unit)];
    const [fx, fy] = [x - i * unit, y - j * unit];
    return [0.14 * (hash(i, j, 10) - 0.5), Math.min(fx, unit - fx, fy, unit - fy)];
  });
}

const SLABS = 4;

/** Ubin besar Tunjungan: papan catur abu-abu muda dan tua, diselingi merah muda yang kadang terbelah miring. */
export function slabs(): Pattern {
  const unit = SIZE / SLABS;
  const rosy = new Float32Array(SIZE * SIZE);
  const pattern = tiled(11, 1.6, (x, y) => {
    const [i, j] = [Math.floor(x / unit), Math.floor(y / unit)];
    const [fx, fy] = [x - i * unit, y - j * unit];
    const isLight = (i + j) % 2 === 0;
    const isSplit = isLight && (i + 3 * j) % 8 === 0;
    const isRosy = isSplit ? fx > fy : !isLight && (i + j) % 4 === 1 && j % 2 === 0;
    rosy[y * SIZE + x] = Number(isRosy);
    const edge = Math.min(fx, unit - fx, fy, unit - fy);
    return [isLight || isRosy ? 0.1 : -0.13, edge];
  });
  return { ...pattern, paint: rosy };
}

/** Cat kerb yang mengelupas sampai betonnya terlihat. */
export function kerb(): Pattern {
  const [chips, spots, fine] = [noiseField(26, 12), noiseField(5, 13), noiseField(150, 14)];
  const worn = each((i) => 0.6 * chips[i]! + 0.25 * spots[i]! + 0.15 * fine[i]!);
  const paint = each((i) => Math.min(1, Math.max(0, (0.68 - worn[i]!) * 14)));
  const tone = each((i) => 0.42 + 0.16 * spots[i]! + 0.1 * (fine[i]! - 0.5));
  return { tone, height: each((i) => 0.5 * paint[i]! + 0.3 * fine[i]!), paint };
}

const CRACKS = 12;
const BRANCH_CHANCE = 0.035;
const CRACK_STEP_PX = 3;

/** Retak memanjang yang berbelok acak dan bercabang. `tone` di sini tebal tipisnya retak. */
export function cracks(): Pattern {
  const tone = new Float32Array(SIZE * SIZE);
  const random = randomFrom(15);
  const dab = (x: number, y: number, depth: number) => {
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [0, 1],
    ] as const) {
      const at = ((Math.floor(y + dy) + SIZE) % SIZE) * SIZE + ((Math.floor(x + dx) + SIZE) % SIZE);
      tone[at] = Math.max(tone[at]!, dx + dy === 0 ? depth : depth * 0.45);
    }
  };
  const walk = (startX: number, startY: number, startTurn: number, steps: number, depth: number) => {
    let [x, y, heading] = [startX, startY, startTurn];
    for (let n = 0; n < steps; n++) {
      heading += (random() - 0.5) * 0.9 + (startTurn - heading) * 0.15;
      for (let k = 0; k < CRACK_STEP_PX; k++) {
        x = (x + Math.cos(heading) + SIZE) % SIZE;
        y = (y + Math.sin(heading) + SIZE) % SIZE;
        dab(x, y, depth * (0.5 + 0.5 * (1 - n / steps)));
      }
      if (depth > 0.5 && random() < BRANCH_CHANCE)
        walk(x, y, heading + (random() < 0.5 ? 1 : -1), steps / 3, depth * 0.6);
    }
  };
  for (let n = 0; n < CRACKS; n++) {
    // Titik awalnya disebar rata, supaya tidak menggumpal.
    const [x, y] = [((n + random()) / CRACKS) * SIZE, (((n * 5) % CRACKS) / CRACKS) * SIZE];
    walk(x, y, random() * 6.3, 35 + random() * 55, 1);
  }
  return { tone, height: new Float32Array(SIZE * SIZE) };
}
