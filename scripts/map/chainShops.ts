import { CHAIN_KINDS, type ChainKind, FLOOR_M } from '../../src/world/facades';
import type { Building } from './buildings';
import { districtOf } from './districts';
import { hash01, rectOf } from './geometry';
import type { RoadIndex } from './junctions';
import type { PropPlacer } from './propPlacer';
import { beside } from './roadLine';
import type { Trade } from './shopTrades';
import type { Front } from './signHanger';

const TRADE_OF: Record<ChainKind, Trade> = { fastfood: 'fastfood', minimart: 'store', cafe: 'cafe' };
/** Mal dan menara tetap memakai mukanya sendiri. */
const FIT = { minM2: 60, maxM2: 700, maxFloors: 4, roadM: 40 } as const;

/** Gedung yang menurut OSM berisi minimarket, restoran cepat saji, atau kafe. */
export function chainBuildings(
  trades: ReadonlyMap<Building, readonly Trade[]>,
  roads: RoadIndex,
): Map<Building, ChainKind> {
  const chains = new Map<Building, ChainKind>();
  for (const [building, known] of trades) {
    const { area, height, rings } = building;
    const kind = CHAIN_KINDS.find((chain) => known.includes(TRADE_OF[chain]));
    const fits = area >= FIT.minM2 && area <= FIT.maxM2 && height <= FIT.maxFloors * FLOOR_M + 0.5;
    if (!kind || !fits) continue;
    const { minX, minY, maxX, maxY } = rectOf(rings[0]!);
    const reach = FIT.roadM + Math.max(maxX - minX, maxY - minY) / 2;
    const road = roads.nearest([(minX + maxX) / 2, (minY + maxY) / 2], reach, ({ name }) => name !== '');
    // Di deretan bersejarah, kafe memang menempati gedung lama.
    if (districtOf(road?.edge.name ?? '') !== 'heritage') chains.set(building, kind);
  }
  return chains;
}

const BIKE = { wallM: 1.35, stepM: 0.8, roadGapM: 0.55, most: 7, lean: 0.25 } as const;
const BESIDE_WALL_M = 0.7;

/** Motor pelanggan berjajar di depan pintu, gerobak dan pot di ujungnya. */
export function parkInFront({ a, b, length, seed, yaw }: Front, kind: ChainKind, placer: PropPlacer): void {
  const along = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const at = (metres: number, out: number) => beside({ at: a, heading: along }, metres, -out);
  const random = (salt: number) => hash01(seed, 300 + salt);
  if (random(1) < 0.7 && placer.canStand(at(0.8, 1.2), 0.6, BESIDE_WALL_M, 'cart') && kind !== 'fastfood')
    placer.stand('cart', Math.floor(random(2) * 3), at(0.8, 1.2), yaw);
  const count = Math.min(BIKE.most, Math.floor((length - 2) / BIKE.stepM / 1.4));
  const first = 1.9 + random(3) * Math.max(0, length - 2.8 - count * BIKE.stepM);
  for (let n = 0; n < count; n++) {
    const p = at(first + n * BIKE.stepM, BIKE.wallM);
    if (!placer.canStand(p, BIKE.roadGapM, BESIDE_WALL_M, 'parkedBike')) continue;
    if (random(10 + n) < 0.82)
      placer.stand('parkedBike', Math.floor(random(20 + n) * 4), p, yaw + Math.PI + BIKE.lean);
  }
  if (kind === 'minimart') return;
  for (const metres of [0.6, length - 0.6])
    if (placer.canStand(at(metres, 0.75), 0.4, 0.4, 'planter'))
      placer.stand('planter', 2, at(metres, 0.75), yaw);
}
