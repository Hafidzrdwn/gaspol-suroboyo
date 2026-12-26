/** Tipe gedung. Urutannya tersimpan di data peta, jadi yang baru ditambah di belakang. Paling banyak 32. */
export const FACADE_KINDS = [
  'house',
  'oldShop',
  'newShop',
  'colonial',
  'artDeco',
  'office',
  'glassTower',
  'hotel',
  'warehouse',
  'minimart',
  'fastfood',
  'cafe',
  'banded',
  'mall',
  'terrace',
  'finned',
  'veranda',
  'mosque',
  'slabHotel',
  'oldHouse',
  'flowerKiosk',
] as const;
export type FacadeKind = (typeof FACADE_KINDS)[number];
/** Tempat usaha yang bangunannya mengikuti waralabanya, bukan rukonya. */
export const CHAIN_KINDS = ['fastfood', 'minimart', 'cafe'] as const satisfies readonly FacadeKind[];
export type ChainKind = (typeof CHAIN_KINDS)[number];

/** `blind` menempel gedung lain, `tight` menghadap jalan tapi terlalu mepet untuk kanopi. */
export const WALL_SIDES = ['blind', 'side', 'tight', 'front'] as const;
export type WallSide = (typeof WALL_SIDES)[number];

export const FLOOR_M = 3.2;
/** Lebar satu kolom jendela. */
export const BAY_M: Record<FacadeKind, number> = {
  house: 2.9,
  oldShop: 3.6,
  newShop: 3.4,
  colonial: 3,
  artDeco: 2.6,
  office: 3.4,
  glassTower: 3,
  hotel: 3.6,
  warehouse: 6,
  minimart: 3.4,
  fastfood: 3.1,
  cafe: 2.7,
  banded: 3,
  mall: 6,
  terrace: 4,
  finned: 1.9,
  veranda: 2.3,
  mosque: 3.2,
  slabHotel: 3.1,
  oldHouse: 4.4,
  flowerKiosk: 2.6,
};

/** Letak tiap ciri di angka 16 bit: tipe, lalu sisi, lalu benih 0 sampai 511. */
export const SIDE_STEP = 32;
export const SEED_STEP = 128;
export const SEEDS = 512;

export interface WallStyle {
  kind: FacadeKind;
  side: WallSide;
  seed: number;
}

export const packStyle = ({ kind, side, seed }: WallStyle): number =>
  FACADE_KINDS.indexOf(kind) + WALL_SIDES.indexOf(side) * SIDE_STEP + seed * SEED_STEP;

export const unpackStyle = (packed: number): WallStyle => ({
  kind: FACADE_KINDS[packed % SIDE_STEP]!,
  side: WALL_SIDES[Math.floor(packed / SIDE_STEP) % WALL_SIDES.length]!,
  seed: Math.floor(packed / SEED_STEP),
});
