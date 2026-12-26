import type { FacadeKind } from '../../src/world/facades';
import { artOf, SHOPS } from '../../src/world/signArt';
import type { RoadEdge } from './roads';

export type Odds = Partial<Record<FacadeKind, number>>;
/**
 * `heritage` pertokoan cagar budaya, `boulevard` koridor gedung kantor, `civic` Pemuda dan sekitarnya,
 * `garden` rumah kantor beratap genteng di depan Balai Kota, `memorial` sekitar Tugu Pahlawan,
 * `oldTown` ruko tua di Bubutan dan sekitarnya, `south` Panglima Sudirman yang teduh dan berisi kantor berhalaman,
 * `flower` deretan kios bunga Jalan Kayoon.
 */
export type District =
  'heritage' | 'boulevard' | 'civic' | 'garden' | 'memorial' | 'oldTown' | 'south' | 'flower';

export const FLOWER_STREET = 'Jalan Kayoon';
const STREETS: ReadonlyMap<string, District> = new Map([
  ['Jalan Tunjungan', 'heritage'],
  ['Jalan Jenderal Basuki Rachmat', 'boulevard'],
  ['Jalan Embong Malang', 'boulevard'],
  ['Jalan Jenderal Urip Sumoharjo', 'boulevard'],
  ['Jalan Panglima Besar Sudirman', 'south'],
  [FLOWER_STREET, 'flower'],
  ['Jalan Pemuda', 'civic'],
  ['Jalan Yos Sudarso', 'civic'],
  ['Jalan Gubernur Suryo', 'civic'],
  ['Jalan Walikota Mustajab', 'garden'],
  ['Jalan Kebon Rojo', 'memorial'],
  ['Jalan Pahlawan', 'memorial'],
  ['Jalan Bubutan', 'oldTown'],
  ['Jalan Tembaan', 'oldTown'],
  ['Jalan Kramat Gantung', 'oldTown'],
  ['Jalan Pasar Besar Wetan', 'oldTown'],
  ['Jalan Raden Saleh', 'oldTown'],
]);
/** Di selatan garis ini Jalan Pahlawan masih deretan ruko tua. */
const MEMORIAL_FROM_Y_M = 1295;

export function districtOf({ name, points }: Pick<RoadEdge, 'name' | 'points'>): District | undefined {
  const district = STREETS.get(name);
  return district === 'memorial' && points[0]![1] < MEMORIAL_FROM_Y_M ? 'oldTown' : district;
}

function boulevardOdds(floors: number, area: number): Odds {
  if (floors >= 12) return { banded: 4, glassTower: 4, hotel: 3, office: 3 };
  if (floors >= 6) return { office: 5, banded: 3, hotel: 2 };
  if (area > 600) return { office: 6, newShop: 2, banded: 1 };
  return { newShop: 5, oldShop: 4, office: area > 200 ? 2 : 0 };
}

function civicOdds(floors: number, area: number): Odds {
  if (floors >= 12) return { banded: 4, hotel: 4, glassTower: 2 };
  if (floors >= 5) return { office: 5, glassTower: 3, banded: 3 };
  if (area > 700) return { office: 5, colonial: 3 };
  return { house: 5, office: 2, newShop: 2 };
}

function memorialOdds(floors: number, area: number): Odds {
  if (floors >= 5) return { finned: 4, office: 3 };
  return area > 700 ? { finned: 4, terrace: 2 } : { colonial: 3, finned: 2, oldShop: 2 };
}

function oldTownOdds(floors: number, area: number): Odds {
  if (floors >= 5) return { office: 4, finned: 3, hotel: 1 };
  if (area > 700) return { office: 2, colonial: 2, oldShop: 2 };
  return { oldShop: 7, colonial: 1.5, artDeco: 1, newShop: 1.5 };
}

function southOdds(floors: number, area: number): Odds {
  if (floors >= 12) return { slabHotel: 4, office: 3, banded: 2 };
  if (floors >= 5) return { office: 5, banded: 2, glassTower: 2 };
  if (area > 600) return { office: 6, colonial: 1 };
  return { house: 5, office: 3, oldHouse: 1.5, newShop: 1 };
}

function flowerOdds(floors: number, area: number): Odds {
  if (floors >= 5) return { office: 4, hotel: 2, banded: 2 };
  return area > 320 ? { office: 4, newShop: 2, oldShop: 1 } : { flowerKiosk: 6, oldShop: 0.6 };
}

interface DistrictRules {
  /** Dari as jalan sampai dinding yang masih dianggap menghadapnya. */
  reachM: number;
  maxFloors: number;
  odds: (floors: number, area: number) => Odds;
  /** Warna dinding, kalau berbeda dari warna biasa tiap tipe. */
  tints?: readonly number[];
  /** Gaya papan yang dipakai. Papan cat tangan dan spanduk vinil tidak terlihat di foto. */
  looks: ReadonlySet<string>;
  /** Usaha yang tidak dipilih kalau OSM tidak mencatat apa pun. */
  absent: ReadonlySet<string>;
  maxBoardM: number;
  bladeChance: number;
}

export const DISTRICTS: Record<District, DistrictRules> = {
  heritage: {
    reachM: 24,
    maxFloors: 5,
    odds: () => ({ colonial: 1, artDeco: 1 }),
    tints: [29, 5, 11],
    looks: new Set(['neon', 'timbul', 'plat', 'lama']),
    absent: new Set(['home', 'motor', 'build', 'school', 'store', 'mall']),
    maxBoardM: 3.8,
    bladeChance: 0.18,
  },
  boulevard: {
    reachM: 34,
    maxFloors: Number.POSITIVE_INFINITY,
    odds: boulevardOdds,
    looks: new Set(['neon', 'timbul', 'plat', 'sinar', 'batik']),
    absent: new Set(['home', 'motor', 'build', 'school', 'mall']),
    maxBoardM: 6.4,
    bladeChance: 0.45,
  },
  civic: {
    reachM: 34,
    maxFloors: Number.POSITIVE_INFINITY,
    odds: civicOdds,
    looks: new Set(['neon', 'timbul', 'plat']),
    absent: new Set(['home', 'motor', 'build', 'school', 'mall', 'print', 'beauty']),
    maxBoardM: 5.2,
    bladeChance: 0.2,
  },
  garden: {
    reachM: 34,
    maxFloors: 4,
    odds: () => ({ house: 1 }),
    tints: [29, 5, 28, 11],
    looks: new Set(['timbul', 'plat']),
    absent: new Set(['home', 'motor', 'build', 'mall', 'print', 'beauty', 'fashion', 'gold', 'tech']),
    maxBoardM: 3.2,
    bladeChance: 0,
  },
  memorial: {
    reachM: 34,
    maxFloors: Number.POSITIVE_INFINITY,
    odds: memorialOdds,
    looks: new Set(['timbul', 'plat', 'lama']),
    absent: new Set(['home', 'motor', 'build', 'mall', 'print', 'beauty', 'fashion', 'fastfood', 'tech']),
    maxBoardM: 4,
    bladeChance: 0,
  },
  oldTown: {
    reachM: 26,
    maxFloors: Number.POSITIVE_INFINITY,
    odds: oldTownOdds,
    looks: new Set(['lama', 'cat', 'vinil', 'garis', 'putih', 'plat', 'sinar']),
    absent: new Set(['home', 'mall', 'school']),
    maxBoardM: 4.6,
    bladeChance: 0.3,
  },
  south: {
    reachM: 38,
    maxFloors: Number.POSITIVE_INFINITY,
    odds: southOdds,
    tints: [29, 5, 33, 11],
    looks: new Set(['timbul', 'plat', 'neon']),
    absent: new Set(['home', 'motor', 'build', 'mall', 'print', 'beauty', 'fashion', 'gold']),
    maxBoardM: 4.4,
    bladeChance: 0.08,
  },
  flower: {
    reachM: 26,
    maxFloors: Number.POSITIVE_INFINITY,
    odds: flowerOdds,
    looks: new Set(['lama', 'cat', 'putih', 'garis', 'plat', 'timbul', 'vinil']),
    absent: new Set(['home', 'mall', 'school', 'motor', 'gold', 'fashion', 'tech']),
    maxBoardM: 4.2,
    bladeChance: 0.12,
  },
};

/** Usaha yang hanya ada di Kayoon. */
const LOCAL: ReadonlySet<string> = new Set(['florist', 'market']);

/** Papan yang boleh tampil di kawasan ini, dipersempit ke usaha yang tercatat kalau ada. */
export function calmBoards(district: District, known?: string): number[] {
  const { looks, absent } = DISTRICTS[district];
  return SHOPS.flatMap(({ trade, look }, i) =>
    looks.has(look) && (known ? trade === known : !absent.has(trade) && !LOCAL.has(trade))
      ? [artOf('shop', i)]
      : [],
  );
}
