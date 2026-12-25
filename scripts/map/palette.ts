import { YARD_HEIGHT_M } from '../../src/world/roadTraits';

export const TINT = {
  asphalt: 0,
  sidewalk: 1,
  marking: 2,
  grass: 3,
  water: 4,
  /** Genteng dan seng. */
  tiles: [12, 13, 14],
  sheets: [10, 15, 17],
  park: 19,
  concrete: 20,
  paving: 21,
  patternedTiles: 22,
  redAsphalt: 23,
  stripedKerb: 24,
  kerb: 25,
} as const;

/** Tinggi bidang datar terhadap aspal, dalam meter. Selisihnya mencegah kedipan. */
export const LEVEL_M = {
  ground: YARD_HEIGHT_M,
  park: -0.06,
  water: -0.04,
  sidewalk: -0.02,
  road: 0,
  redBox: 0.01,
  marking: 0.02,
} as const;

export const pick = <Item>(items: readonly Item[], random: number): Item =>
  items[Math.min(items.length - 1, Math.floor(random * items.length))]!;
