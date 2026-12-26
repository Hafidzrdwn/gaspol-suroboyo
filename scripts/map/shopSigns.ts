import { CHAIN_KINDS, type ChainKind, type FacadeKind, type WallSide } from '../../src/world/facades';
import type { BuildingStyles } from './buildingStyles';
import type { Building } from './buildings';
import type { ChunkMeshes } from './chunkMeshes';
import type { District } from './districts';
import { distance, hash01, lerpPoint } from './geometry';
import type { RoadIndex } from './junctions';
import type { Trade } from './shopTrades';
import { type Front, MURAL, SignHanger } from './signHanger';

const SHOPHOUSES: ReadonlySet<FacadeKind> = new Set([
  'oldShop',
  'newShop',
  'colonial',
  'artDeco',
  'flowerKiosk',
]);
const HOMES: ReadonlySet<FacadeKind> = new Set(['house', 'veranda', 'mosque', 'oldHouse']);
const HOME_SIGN_CHANCE = 0.2;
const POSTER_CHANCE = { home: 0.04, business: 0.32 } as const;
const MIN_FRONT_M = 2.6;

const isOfficeRow = (district: District | undefined) => district === 'boulevard' || district === 'civic';

const isChain = (kind: FacadeKind): kind is ChainKind =>
  (CHAIN_KINDS as readonly FacadeKind[]).includes(kind);

function frontsOf(
  { rings, height, seed }: Building,
  { kind, sides, district, sign }: ReturnType<BuildingStyles['of']>,
  wanted: readonly WallSide[] = ['front', 'tight'],
): Front[] {
  const ring = rings[0]!;
  return ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const side = sides[0]![i]!;
    const length = distance(a, b);
    if (!wanted.includes(side) || length < MIN_FRONT_M) return [];
    const yaw = Math.atan2(a[0] - b[0], b[1] - a[1]);
    return [
      { edge: i, a, b, length, yaw, height, kind, seed: seed + i, isTight: side === 'tight', district, sign },
    ];
  });
}

/** Dinding depan waralaba. Papannya dibuat saat chunk dibuka, bersama bangunannya. */
export const chainFronts = (buildings: readonly Building[], styles: BuildingStyles) =>
  buildings.flatMap((building) => {
    const style = styles.of(building);
    const { kind } = style;
    return isChain(kind) ? frontsOf(building, style, ['front']).map((front) => ({ front, kind })) : [];
  });

/** Muka gedung kantor, hotel, dan bank di koridor gedung tinggi. */
export const officeFronts = (buildings: readonly Building[], styles: BuildingStyles): Front[] =>
  buildings.flatMap((building) => {
    const style = styles.of(building);
    const isTower = !SHOPHOUSES.has(style.kind) && !HOMES.has(style.kind) && style.kind !== 'mall';
    return isOfficeRow(style.district) && isTower ? frontsOf(building, style, ['front']) : [];
  });

/** Papan toko, nama gedung, dan poster di semua dinding yang menghadap jalan. */
export function addShopSigns(
  out: ChunkMeshes,
  buildings: readonly Building[],
  styles: BuildingStyles,
  trades: ReadonlyMap<Building, Trade[]>,
): void {
  const hanger = new SignHanger(out);
  for (const building of buildings) {
    if (isChain(styles.of(building).kind)) continue;
    const known = trades.get(building) ?? [];
    for (const front of frontsOf(building, styles.of(building))) {
      const random = hash01(front.seed, 5);
      const isShop = SHOPHOUSES.has(front.kind) || (front.kind === 'house' && known.length > 0);
      if (isShop) hanger.shopfront(front, known);
      else if (!HOMES.has(front.kind)) hanger.towerName(front, known);
      else if (front.kind === 'house' && random < HOME_SIGN_CHANCE) hanger.homeSign(front);
      const posters = POSTER_CHANCE[HOMES.has(front.kind) ? 'home' : 'business'];
      if (!front.district && hash01(front.seed, 7) < posters) hanger.posterRow(front);
      if (isOfficeRow(front.district) && isShop) hanger.roofBoard(front);
    }
  }
}

/** Mural di dinding samping rumah pendek dekat jalan. Dipanggil sebelum dinding dibangun, karena dindingnya jadi tanpa jendela. */
export function addMurals(
  out: ChunkMeshes,
  buildings: readonly Building[],
  styles: BuildingStyles,
  roads: RoadIndex,
): void {
  const hanger = new SignHanger(out);
  for (const building of buildings.filter(({ height }) => height < MURAL.maxHeightM)) {
    const style = styles.of(building);
    for (const wall of frontsOf(building, style, ['side'])) {
      const isSeen = roads.clearance(lerpPoint(wall.a, wall.b, 0.5), MURAL.nearRoadM) < MURAL.nearRoadM;
      if (!isSeen || wall.length < MURAL.minM || hash01(wall.seed, 9) > MURAL.chance) continue;
      style.sides[0]![wall.edge] = 'blind';
      hanger.mural(wall);
    }
  }
}
