import type { PropKind } from '../../src/world/mapFormat';
import { type District, districtOf } from './districts';
import { BIG_ROADS } from './kerbside';
import type { RoadEdge } from './roads';

/** Satu jenis benda yang diulang di sepanjang tepi jalan. */
export interface Row {
  kind: PropKind;
  forms: readonly number[];
  everyM: number;
  chance: number;
  /** Jarak titik tengahnya ke tepi aspal dan ke dinding. */
  gapM: number;
  wallM: number;
  /** Berderet sebanyak ini dengan jarak `stepM`. */
  count?: readonly [least: number, most: number];
  stepM?: number;
  /** Arah hadap terhadap jalan, 0 menghadap ke aspal. */
  turn?: number;
}

const HALF_TURN = Math.PI / 2;
const TENT: Row = { kind: 'tent', forms: [0, 1, 2], everyM: 46, chance: 0.4, gapM: 1.6, wallM: 1.2 };
const CART: Row = { kind: 'cart', forms: [0, 1, 2], everyM: 33, chance: 0.4, gapM: 0.95, wallM: 0.8 };
const BECAK: Row = {
  kind: 'becak',
  forms: [0, 1],
  everyM: 71,
  chance: 0.35,
  gapM: 0.85,
  wallM: 0.7,
  count: [1, 3],
  stepM: 2.5,
  turn: HALF_TURN,
};
const BIKES: Row = {
  kind: 'parkedBike',
  forms: [0, 1, 2, 3],
  everyM: 27,
  chance: 0.5,
  gapM: 1.15,
  wallM: 0.75,
  count: [2, 6],
  stepM: 0.78,
  turn: Math.PI + 0.3,
};
const AVENUE: readonly Row[] = [
  { kind: 'barrier', forms: [0], everyM: 210, chance: 0.4, gapM: 0.5, wallM: 0.5, count: [3, 6], stepM: 1.5 },
  {
    kind: 'waterBarrier',
    forms: [0],
    everyM: 130,
    chance: 0.45,
    gapM: 0.5,
    wallM: 0.5,
    count: [2, 5],
    stepM: 1.4,
  },
  { kind: 'cone', forms: [1], everyM: 90, chance: 0.4, gapM: 0.35, wallM: 0.4, count: [4, 7], stepM: 1.7 },
  { ...TENT, everyM: 95, chance: 0.3 },
  { ...CART, everyM: 60, chance: 0.35 },
  { ...BECAK, everyM: 120 },
  { kind: 'bench', forms: [0], everyM: 41, chance: 0.6, gapM: 1.35, wallM: 0.45 },
  { kind: 'bin', forms: [0], everyM: 41, chance: 0.6, gapM: 1.3, wallM: 0.4 },
  { ...BIKES, everyM: 48, chance: 0.4 },
  { kind: 'planter', forms: [0, 2], everyM: 11, chance: 0.5, gapM: 0.62, wallM: 0.5 },
];
const STREET: readonly Row[] = [
  TENT,
  CART,
  BECAK,
  { kind: 'bench', forms: [0], everyM: 63, chance: 0.4, gapM: 1.3, wallM: 0.45 },
  { kind: 'bin', forms: [0], everyM: 57, chance: 0.5, gapM: 1.2, wallM: 0.4 },
  BIKES,
  { kind: 'planter', forms: [0, 2, 3], everyM: 14, chance: 0.4, gapM: 0.6, wallM: 0.4 },
];
const LANE: readonly Row[] = [
  { ...TENT, everyM: 120, chance: 0.3 },
  { ...CART, everyM: 70, chance: 0.35 },
  { ...BECAK, everyM: 150 },
  { ...BIKES, everyM: 31, chance: 0.42, count: [1, 4] },
  { kind: 'gardenLamp', forms: [1], everyM: 34, chance: 0.4, gapM: 0.4, wallM: 0.2 },
  { kind: 'planter', forms: [3, 3, 2], everyM: 8, chance: 0.45, gapM: 0.5, wallM: 0.3 },
];
/** Gang kampung: pot berderet hampir tanpa sela di kedua tepi, motor diparkir sejajar dinding. */
const KAMPUNG: readonly Row[] = [
  { kind: 'streetLamp', forms: [4], everyM: 27, chance: 0.6, gapM: 0.3, wallM: 0.12 },
  { kind: 'gardenLamp', forms: [1], everyM: 61, chance: 0.35, gapM: 0.35, wallM: 0.15 },
  { ...BIKES, everyM: 17, chance: 0.4, count: [1, 2], stepM: 1.9, gapM: 0.5, wallM: 0.3, turn: HALF_TURN },
  { kind: 'bench', forms: [3], everyM: 43, chance: 0.4, gapM: 0.5, wallM: 0.35 },
  { kind: 'bin', forms: [2], everyM: 23, chance: 0.5, gapM: 0.42, wallM: 0.25 },
  { kind: 'planter', forms: [6, 7, 8, 5, 7, 6, 1], everyM: 1.75, chance: 0.78, gapM: 0.45, wallM: 0.24 },
];
/** Jl. Tunjungan: lentera antik, patok besi, bangku, dan pot berjajar. */
const TUNJUNGAN: readonly Row[] = [
  { kind: 'gardenLamp', forms: [2], everyM: 17, chance: 1, gapM: 0.5, wallM: 0.4 },
  { kind: 'bench', forms: [0, 2], everyM: 19, chance: 0.8, gapM: 2.6, wallM: 0.5 },
  { kind: 'bin', forms: [1], everyM: 37, chance: 0.8, gapM: 1.3, wallM: 0.4 },
  { ...BECAK, everyM: 130 },
  { kind: 'planter', forms: [0, 2], everyM: 9, chance: 0.6, gapM: 0.6, wallM: 0.5 },
  { kind: 'bollard', forms: [1], everyM: 2.4, chance: 0.9, gapM: 0.28, wallM: 0.3 },
];
/** Basuki Rahmat dan Embong Malang: bola beton oranye berjajar di tepi trotoar, diselingi pot putih dan bangku. */
const BOULEVARD: readonly Row[] = [
  { kind: 'planter', forms: [4], everyM: 7.6, chance: 0.75, gapM: 0.42, wallM: 0.4 },
  { kind: 'bollard', forms: [2, 2, 3], everyM: 2.3, chance: 0.92, gapM: 0.36, wallM: 0.3 },
  { kind: 'bench', forms: [0], everyM: 23, chance: 0.75, gapM: 2.5, wallM: 0.45 },
  { kind: 'bin', forms: [0], everyM: 37, chance: 0.75, gapM: 1.25, wallM: 0.4 },
  { ...BECAK, everyM: 160 },
];
/** Jalan Pemuda dan Yos Sudarso: bola hitam bercak emas berjajar di tepi trotoar. */
const CIVIC: readonly Row[] = [
  { kind: 'bollard', forms: [4], everyM: 2.7, chance: 0.92, gapM: 0.36, wallM: 0.3 },
  { kind: 'planter', forms: [0, 4], everyM: 17, chance: 0.5, gapM: 0.5, wallM: 0.4 },
  { kind: 'bench', forms: [0], everyM: 31, chance: 0.6, gapM: 1.75, wallM: 0.45 },
  { kind: 'bin', forms: [0], everyM: 43, chance: 0.7, gapM: 1.25, wallM: 0.4 },
  { ...BECAK, everyM: 170 },
];
/** Walikota Mustajab: bola batu putih dan trotoar yang hampir kosong. */
const GARDEN: readonly Row[] = [
  { kind: 'bollard', forms: [0], everyM: 2.9, chance: 0.94, gapM: 0.38, wallM: 0.3 },
  { kind: 'planter', forms: [0], everyM: 23, chance: 0.4, gapM: 0.6, wallM: 0.5 },
  { kind: 'bin', forms: [0], everyM: 47, chance: 0.6, gapM: 1.3, wallM: 0.4 },
];
/** Jalan Pahlawan: trotoar lapang, pot besar berisi perdu bulat, dan bangku di bawah pohon. */
const MEMORIAL: readonly Row[] = [
  { kind: 'planter', forms: [0, 0, 2], everyM: 8, chance: 0.6, gapM: 0.6, wallM: 0.5 },
  { kind: 'bench', forms: [0], everyM: 29, chance: 0.7, gapM: 1.75, wallM: 0.45 },
  { kind: 'bin', forms: [0], everyM: 41, chance: 0.7, gapM: 1.25, wallM: 0.4 },
  { ...BECAK, everyM: 90 },
];
/** Koridor niaga lama: motor parkir berderet rapat di depan toko, gerobak di sela-selanya. */
const MARKET: readonly Row[] = [
  { ...BIKES, everyM: 13, chance: 0.75, count: [5, 11] },
  { ...CART, everyM: 31, chance: 0.6 },
  { ...TENT, everyM: 80, chance: 0.4 },
  { ...BECAK, everyM: 60 },
  { kind: 'bin', forms: [0], everyM: 41, chance: 0.6, gapM: 1.3, wallM: 0.4 },
  { kind: 'planter', forms: [0, 2], everyM: 17, chance: 0.4, gapM: 0.62, wallM: 0.5 },
];
/** Panglima Sudirman: tanaman di kaki pohon, bangku, dan motor yang menepi. Tanpa bola beton. */
const SOUTH: readonly Row[] = [
  { kind: 'planter', forms: [2, 0, 2], everyM: 9, chance: 0.55, gapM: 0.6, wallM: 0.45 },
  { kind: 'bench', forms: [0], everyM: 37, chance: 0.6, gapM: 1.7, wallM: 0.45 },
  { kind: 'bin', forms: [0], everyM: 43, chance: 0.7, gapM: 1.25, wallM: 0.4 },
  { ...BIKES, everyM: 67, chance: 0.35, count: [1, 4] },
  { ...CART, everyM: 83, chance: 0.4 },
  { ...BECAK, everyM: 110 },
];
/** Tepi Kayoon di dekat Pasar Bunga: tanaman jualan berderet rapat di trotoar. */
const FLOWER_MARKET: readonly Row[] = [
  { ...TENT, everyM: 37, chance: 0.45 },
  { ...BIKES, everyM: 41, chance: 0.4, count: [1, 4] },
  { kind: 'bench', forms: [0], everyM: 53, chance: 0.5, gapM: 1.35, wallM: 0.45 },
  { kind: 'planter', forms: [6, 7, 2, 5, 7, 6, 0], everyM: 1.7, chance: 0.72, gapM: 0.55, wallM: 0.24 },
];
const DISTRICT_ROWS: Record<District, readonly Row[]> = {
  heritage: TUNJUNGAN,
  boulevard: BOULEVARD,
  civic: CIVIC,
  garden: GARDEN,
  memorial: MEMORIAL,
  oldTown: MARKET,
  south: SOUTH,
};
const MARKET_STREETS: ReadonlySet<string> = new Set(['Jalan Praban', 'Jalan Blauran', 'Jalan Gemblongan']);
/** Empat bola batu di tiap sudut persimpangan jalan besar. */
export const CORNER_BOLLARDS: Row = {
  kind: 'bollard',
  forms: [0],
  everyM: 0,
  chance: 0.6,
  gapM: 0.4,
  wallM: 0.3,
  count: [4, 4],
  stepM: 1.3,
};

/** Susunan perabot menurut kelas jalan. */
export function rowsOf(edge: RoadEdge): readonly Row[] {
  const { name, cls } = edge;
  const district = districtOf(edge);
  if (district) return DISTRICT_ROWS[district];
  if (name === 'Jalan Kayoon') return FLOWER_MARKET;
  if (MARKET_STREETS.has(name)) return MARKET;
  if (BIG_ROADS.has(cls)) return AVENUE;
  if (cls === 'tertiary') return STREET;
  if (cls === 'living_street') return KAMPUNG;
  return cls === 'service' ? [] : LANE;
}
