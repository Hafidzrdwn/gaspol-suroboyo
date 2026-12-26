import type { FacadeKind } from '../../src/world/facades';
import { artOf, SHOPS } from '../../src/world/signArt';

export type Odds = Partial<Record<FacadeKind, number>>;
/** `heritage` pertokoan cagar budaya, `boulevard` koridor gedung kantor. */
export type District = 'heritage' | 'boulevard';

const STREETS: ReadonlyMap<string, District> = new Map([
  ['Jalan Tunjungan', 'heritage'],
  ['Jalan Jenderal Basuki Rachmat', 'boulevard'],
  ['Jalan Embong Malang', 'boulevard'],
]);
export const districtOf = (street: string): District | undefined => STREETS.get(street);

function boulevardOdds(floors: number, area: number): Odds {
  if (floors >= 12) return { banded: 4, glassTower: 4, hotel: 3, office: 3 };
  if (floors >= 6) return { office: 5, banded: 3, hotel: 2 };
  if (area > 600) return { office: 6, newShop: 2, banded: 1 };
  return { newShop: 5, oldShop: 4, office: area > 200 ? 2 : 0 };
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
};

/** Papan yang boleh tampil di kawasan ini, dipersempit ke usaha yang tercatat kalau ada. */
export function calmBoards(district: District, known?: string): number[] {
  const { looks, absent } = DISTRICTS[district];
  return SHOPS.flatMap(({ trade, look }, i) =>
    looks.has(look) && (known ? trade === known : !absent.has(trade)) ? [artOf('shop', i)] : [],
  );
}
