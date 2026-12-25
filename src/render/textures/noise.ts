/** Sisi tiap tekstur dalam piksel. Semua pola berulang mulus di tepinya. */
export const SIZE = 512;

/** Satu angka per piksel, baris demi baris. */
export type Field = Float32Array;

export function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/** Hitungan acak yang selalu sama dari satu benih. */
export function randomFrom(seed: number): () => number {
  let n = 0;
  return () => hash(n++, 0, seed);
}

/** Noise halus 0 sampai 1. `cells` petak acak melebar dan `rows` ke bawah. */
export function noiseField(cells: number, seed: number, rows = cells): Field {
  const out = new Float32Array(SIZE * SIZE);
  const lattice = Float32Array.from({ length: cells * rows }, (_, i) =>
    hash(i % cells, (i / cells) | 0, seed),
  );
  const lefts = Uint16Array.from({ length: SIZE }, (_, x) => Math.floor((x / SIZE) * cells));
  const rights = lefts.map((left) => (left + 1) % cells);
  const shares = Float32Array.from({ length: SIZE }, (_, x) => smooth(((x / SIZE) * cells) % 1));
  for (let y = 0; y < SIZE; y++) {
    const v = (y / SIZE) * rows;
    const top = Math.floor(v) * cells;
    const low = ((Math.floor(v) + 1) % rows) * cells;
    const fy = smooth(v % 1);
    for (let x = 0; x < SIZE; x++) {
      const [left, right, fx] = [lefts[x]!, rights[x]!, shares[x]!];
      const a = lattice[top + left]! + (lattice[top + right]! - lattice[top + left]!) * fx;
      const b = lattice[low + left]! + (lattice[low + right]! - lattice[low + left]!) * fx;
      out[y * SIZE + x] = a + (b - a) * fy;
    }
  }
  return out;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
