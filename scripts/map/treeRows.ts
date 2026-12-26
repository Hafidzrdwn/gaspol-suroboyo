import type { RoadClass } from '../../src/world/mapFormat';
import type { TreeKind } from '../../src/world/treeKinds';
import { type District, districtOf } from './districts';
import type { RoadEdge } from './roads';

export type Mix = ReadonlyArray<readonly [kind: TreeKind, share: number]>;

export interface TreeRow {
  everyM: number;
  /** Bagian titik yang ditanami. */
  filled: number;
  mix: Mix;
  /** Dari tepi aspal ke batangnya. */
  offsetM?: number;
  /** Ukuran terhadap pohon biasa. */
  size?: number;
}

const AVENUE: TreeRow = {
  everyM: 9.5,
  filled: 0.9,
  mix: [
    ['rainTree', 0.52],
    ['shadeTree', 0.18],
    ['tabebuya', 0.14],
    ['palm', 0.1],
    ['columnTree', 0.06],
  ],
};
export const STREET: TreeRow = {
  everyM: 9,
  filled: 0.75,
  mix: [
    ['shadeTree', 0.5],
    ['tabebuya', 0.24],
    ['rainTree', 0.16],
    ['columnTree', 0.1],
  ],
};
const LANE: TreeRow = {
  everyM: 13,
  filled: 0.4,
  mix: [
    ['shadeTree', 0.5],
    ['tabebuya', 0.3],
    ['columnTree', 0.2],
  ],
};
/** Jl. Tunjungan: peneduh rapat di kedua sisi, diselingi tabebuya dan palem kipas kecil. */
const TUNJUNGAN: TreeRow = {
  everyM: 7,
  filled: 0.9,
  mix: [
    ['shadeTree', 0.52],
    ['tabebuya', 0.3],
    ['fanPalm', 0.18],
  ],
};
/** Basuki Rahmat dan Embong Malang: trembesi tua yang tajuknya bertemu di atas trotoar. */
const BOULEVARD: TreeRow = {
  everyM: 7.2,
  filled: 0.95,
  offsetM: 2.1,
  mix: [
    ['rainTree', 0.6],
    ['shadeTree', 0.32],
    ['tabebuya', 0.08],
  ],
};
/** Pemuda dan Yos Sudarso: tajuk tua yang gelap di kedua sisi, diselingi palem. */
const CIVIC: TreeRow = {
  everyM: 7.6,
  filled: 0.92,
  offsetM: 1.75,
  mix: [
    ['rainTree', 0.5],
    ['shadeTree', 0.36],
    ['palm', 0.08],
    ['tabebuya', 0.06],
  ],
};
/** Walikota Mustajab: peneduh tinggi yang ramping, dekat dengan tepi jalan. */
const GARDEN: TreeRow = {
  everyM: 7,
  filled: 0.92,
  offsetM: 1.7,
  mix: [
    ['shadeTree', 0.62],
    ['rainTree', 0.26],
    ['columnTree', 0.12],
  ],
};
/** Jalan Pahlawan: dinding daun yang gelap dan rapat di sepanjang kompleks Tugu Pahlawan. */
const MEMORIAL: TreeRow = {
  everyM: 7.4,
  filled: 0.97,
  offsetM: 1.9,
  mix: [
    ['shadeTree', 0.72],
    ['rainTree', 0.18],
    ['palm', 0.1],
  ],
};
/** Bubutan: pohon jarang di depan ruko, supaya papan dan kabelnya terlihat. */
const OLD_TOWN: TreeRow = {
  everyM: 13,
  filled: 0.62,
  mix: [
    ['shadeTree', 0.62],
    ['tabebuya', 0.2],
    ['rainTree', 0.18],
  ],
};
/** Panglima Sudirman: trembesi dan peneduh tua berbatang miring, tajuknya hampir bertemu di atas jalan. */
const SOUTH: TreeRow = {
  everyM: 7.4,
  filled: 0.96,
  offsetM: 1.5,
  size: 1.3,
  mix: [
    ['rainTree', 0.66],
    ['shadeTree', 0.3],
    ['palm', 0.04],
  ],
};
/** Kayoon: peneduh di antara lapak bunga, cukup jarang supaya kiosnya terlihat dari jalan. */
const FLOWER: TreeRow = {
  everyM: 10.5,
  filled: 0.85,
  offsetM: 1.35,
  mix: [
    ['shadeTree', 0.55],
    ['rainTree', 0.3],
    ['tabebuya', 0.15],
  ],
};
/** Halaman di balik pagar. */
const YARD: TreeRow = {
  everyM: 10,
  filled: 0.8,
  offsetM: 6.2,
  mix: [
    ['rainTree', 0.55],
    ['shadeTree', 0.45],
  ],
};
const YARD_TREES: ReadonlySet<District | undefined> = new Set(['civic', 'garden', 'memorial', 'south']);
const DISTRICT_TREES: Record<District, TreeRow> = {
  heritage: TUNJUNGAN,
  boulevard: BOULEVARD,
  civic: CIVIC,
  garden: GARDEN,
  memorial: MEMORIAL,
  oldTown: OLD_TOWN,
  south: SOUTH,
  flower: FLOWER,
};
export const PARK: Mix = [
  ['rainTree', 0.42],
  ['shadeTree', 0.28],
  ['tabebuya', 0.18],
  ['palm', 0.12],
];
const ROWS: Partial<Record<RoadClass, TreeRow>> = {
  trunk: AVENUE,
  primary: AVENUE,
  secondary: AVENUE,
  tertiary: STREET,
  unclassified: LANE,
  residential: LANE,
};

type Street = Pick<RoadEdge, 'name' | 'points' | 'cls'>;

/** Susunan pohon trotoar menurut kawasan, lalu kelas jalan. */
export function rowOf(street: Street): TreeRow | undefined {
  const district = districtOf(street);
  return district ? DISTRICT_TREES[district] : ROWS[street.cls];
}

export const yardRowOf = (street: Street) => (YARD_TREES.has(districtOf(street)) ? YARD : undefined);
