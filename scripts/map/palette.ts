export const TINT = {
  asphalt: 0,
  sidewalk: 1,
  marking: 2,
  grass: 3,
  water: 4,
  houseWalls: [5, 6, 7, 8],
  towerWalls: [9, 10, 11],
  roofs: [12, 13, 14],
  accents: [15, 16, 17],
  park: 19,
} as const;

/** Tinggi bidang datar terhadap aspal, dalam meter. Selisihnya mencegah kedipan. */
export const LEVEL_M = {
  ground: -0.08,
  park: -0.06,
  water: -0.04,
  sidewalk: -0.02,
  road: 0,
  marking: 0.02,
} as const;

export const pick = <Item>(items: readonly Item[], random: number): Item =>
  items[Math.min(items.length - 1, Math.floor(random * items.length))]!;
