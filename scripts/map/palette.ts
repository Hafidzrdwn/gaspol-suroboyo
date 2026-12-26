import { WATER_LEVEL_M } from '../../src/sim/basin';
import { YARD_HEIGHT_M } from '../../src/world/roadTraits';

export const TINT = {
  asphalt: 0,
  sidewalk: 1,
  marking: 2,
  grass: 3,
  water: 4,
  /** Genteng dan seng. */
  tiles: [13, 38, 38, 36, 14],
  /** Genteng oranye rumah kantor di sekitar Balai Kota. */
  orangeTiles: [38, 38, 12],
  sheets: [10, 15, 17],
  park: 19,
  concrete: 20,
  paving: 21,
  paleStone: 22,
  patternedTiles: 22,
  redAsphalt: 23,
  stripedKerb: 24,
  kerb: 25,
  terracottaTiles: 32,
  pianoTiles: 33,
  bikeLane: 37,
  ochre: 16,
  orange: 30,
  brick: 38,
  cream: 39,
} as const;

/** Tinggi bidang datar terhadap aspal, dalam meter. Selisihnya mencegah kedipan. */
export const LEVEL_M = {
  ground: YARD_HEIGHT_M,
  park: -0.06,
  water: WATER_LEVEL_M,
  sidewalk: -0.02,
  road: 0,
  redBox: 0.01,
  marking: 0.02,
} as const;

export const pick = <Item>(items: readonly Item[], random: number): Item =>
  items[Math.min(items.length - 1, Math.floor(random * items.length))]!;
