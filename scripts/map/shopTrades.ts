import type { SHOPS } from '../../src/world/signArt';
import type { Building } from './buildings';
import { distanceToSegment, insideRings, rectOf } from './geometry';
import { centerOf, type OsmData } from './osm';
import { SpatialIndex } from './spatialIndex';

/** Jenis usaha di `data/shops.json`. */
export type Trade = (typeof SHOPS)[number]['trade'];

const REACH_M = 12;

const TRADE_OF: Record<string, Trade> = {
  restaurant: 'food',
  food_court: 'food',
  fast_food: 'fastfood',
  cafe: 'cafe',
  coffee: 'cafe',
  convenience: 'store',
  supermarket: 'store',
  kiosk: 'store',
  bank: 'bank',
  pharmacy: 'health',
  clinic: 'health',
  dentist: 'health',
  optician: 'health',
  clothes: 'fashion',
  shoes: 'fashion',
  fabric: 'fashion',
  tailor: 'fashion',
  electronics: 'tech',
  mobile_phone: 'tech',
  computer: 'tech',
  car: 'motor',
  car_repair: 'motor',
  car_parts: 'motor',
  motorcycle: 'motor',
  motorcycle_repair: 'motor',
  tyres: 'motor',
  hardware: 'build',
  furniture: 'build',
  doityourself: 'build',
  copyshop: 'print',
  stationery: 'print',
  books: 'print',
  hairdresser: 'beauty',
  beauty: 'beauty',
  jewelry: 'gold',
  gold_buyer: 'gold',
  bakery: 'bakery',
  confectionery: 'bakery',
  hotel: 'hotel',
  guest_house: 'hotel',
  hostel: 'hotel',
  school: 'school',
};

function tradeOf(tags: Record<string, string> = {}): Trade | undefined {
  const known = [tags.shop, tags.amenity, tags.tourism].map((value) => TRADE_OF[value ?? '']).find(Boolean);
  if (known) return known;
  return tags.office && tags.office !== 'government' ? 'office' : undefined;
}

/** Jenis usaha yang benar-benar ada di tiap gedung menurut OSM. Nama aslinya tidak dipakai. */
export function tradesByBuilding(
  buildings: readonly Building[],
  shopData: OsmData | null,
): Map<Building, Trade[]> {
  const index = new SpatialIndex<Building>();
  for (const building of buildings) index.add(rectOf(building.rings[0]!), building);
  const trades = new Map<Building, Trade[]>();
  for (const element of shopData?.elements ?? []) {
    const trade = tradeOf(element.tags);
    if (!trade) continue;
    const at = centerOf(element);
    let [owner, best]: [Building | null, number] = [null, REACH_M];
    for (const building of index.near(rectOf([at], REACH_M))) {
      const ring = building.rings[0]!;
      const gap = insideRings(at, building.rings)
        ? 0
        : Math.min(...ring.map((a, i) => distanceToSegment(at, a, ring[(i + 1) % ring.length]!)));
      if (gap < best) [owner, best] = [building, gap];
    }
    if (owner) trades.set(owner, [...(trades.get(owner) ?? []), trade]);
  }
  return trades;
}
