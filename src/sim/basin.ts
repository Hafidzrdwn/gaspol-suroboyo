import type { SegmentGrid } from './collide';

/** Permukaan Kalimas dan dasarnya terhadap aspal. */
export const WATER_LEVEL_M = -2.4;
export const RIVER_BED_M = -5.4;
/** Lebih rendah dari ini, kendaraan sudah melewati bibir tanggul dan lantai jembatan. */
export const BANK_LIP_M = -0.45;

/** Sungai yang bisa diceburi. */
export interface Basin {
  /** Di antara kedua tanggul, termasuk di bawah jembatan. */
  holds(x: number, y: number): boolean;
  /** Ada lantai jembatan di atasnya. */
  hasDeck(x: number, y: number): boolean;
  /** Tepi sungai. Airnya selalu di kiri arah a ke b. */
  banks: SegmentGrid;
}

/** Tidak ada yang menahan dari bawah pada tinggi `z`. */
export const isVoid = (basin: Basin, x: number, y: number, z: number): boolean =>
  basin.holds(x, y) && (z < BANK_LIP_M || !basin.hasDeck(x, y));
