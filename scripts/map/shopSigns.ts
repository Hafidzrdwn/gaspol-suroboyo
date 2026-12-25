import { type FacadeKind, FLOOR_M } from '../../src/world/facades';
import type { SignMount } from '../../src/world/mapFormat';
import { artOf, aspectOf, POSTERS, SHOPS } from '../../src/world/signArt';
import type { BuildingStyles } from './buildingStyles';
import type { Building } from './buildings';
import type { ChunkMeshes } from './chunkMeshes';
import { distance, hash01, lerpPoint } from './geometry';
import type { OsmData } from './osm';
import { pick } from './palette';
import type { Point } from './project';
import { type Trade, tradesByBuilding } from './shopTrades';
import { Variety } from './variety';

const STREET_TRADES: readonly Trade[] = [
  'food',
  'food',
  'food',
  'cafe',
  'store',
  'store',
  'health',
  'fashion',
  'fashion',
  'tech',
  'motor',
  'motor',
  'build',
  'print',
  'beauty',
  'gold',
  'bakery',
  'school',
];
/** Usaha yang dipilih kalau OSM tidak mencatat apa pun di gedung itu. */
const USUAL: Record<FacadeKind, readonly Trade[]> = {
  house: ['home'],
  oldShop: STREET_TRADES,
  newShop: [...STREET_TRADES, 'fastfood', 'bank', 'office'],
  colonial: ['cafe', 'cafe', 'food', 'bakery', 'fashion', 'bank', 'gold'],
  artDeco: ['cafe', 'fashion', 'office', 'bank', 'food', 'gold'],
  office: ['office', 'office', 'bank'],
  glassTower: ['office', 'bank'],
  hotel: ['hotel'],
  warehouse: ['motor', 'build', 'print'],
};
const EATERIES: ReadonlySet<Trade> = new Set(['food', 'cafe', 'fastfood']);
const SHOPHOUSES: ReadonlySet<FacadeKind> = new Set(['oldShop', 'newShop', 'colonial', 'artDeco']);
const HOME_SIGN_CHANCE = 0.2;
const POSTER_CHANCE = { home: 0.1, business: 0.32 } as const;
const CLOTH_CHANCE = 0.6;
const BLADE_CHANCE = 0.4;
const MIN_FRONT_M = 2.6;
/** Lebar satu petak ruko. */
const UNIT_M = 6.5;
const MAX_UNITS = 6;
/** Tepat di atas kanopi. */
const ABOVE_AWNING_M = FLOOR_M + 0.18;
const BOARD = { minM: 1.6, maxM: 6.4 } as const;
const BLADE = { width: 0.6, height: 2.4, low: 4.9 } as const;
const POSTER = { width: 0.42, height: 0.58, gap: 0.05 } as const;

interface Front {
  a: Point;
  b: Point;
  length: number;
  yaw: number;
  height: number;
  kind: FacadeKind;
  seed: number;
  isTight: boolean;
}

class SignHanger {
  private readonly out: ChunkMeshes;
  private readonly shops = new Variety();
  private readonly posters = new Variety();
  private readonly byTrade = new Map<Trade, number[]>();

  constructor(out: ChunkMeshes) {
    this.out = out;
    SHOPS.forEach(({ trade }, i) => {
      this.byTrade.set(trade, [...(this.byTrade.get(trade) ?? []), artOf('shop', i)]);
    });
  }

  private hang(
    { a, b, length, yaw }: Front,
    along: number,
    z: number,
    size: readonly [width: number, height: number],
    art: number,
    mount: SignMount,
  ): void {
    const [x, y] = lerpPoint(a, b, along / length);
    this.out.addSign({ x, y, z, yaw, width: size[0], height: size[1], art, mount, poleAside: 0 });
  }

  /** Satu papan tiap petak ruko, kadang ditambah kain di bawahnya dan papan yang menjorok. */
  shopfront(front: Front, trades: readonly Trade[]): void {
    const { length, height, seed } = front;
    const units = Math.min(MAX_UNITS, Math.max(1, Math.round(length / UNIT_M)));
    const unit = length / units;
    for (let n = 0; n < units; n++) {
      const random = (salt: number) => hash01(seed + n * 101, salt);
      const trade = trades[n] ?? pick(USUAL[front.kind], random(1));
      const at = (n + 0.5) * unit;
      const art = this.shops.pick(this.byTrade.get(trade)!, lerpPoint(front.a, front.b, at / length), seed);
      const width = Math.min(BOARD.maxM, Math.max(BOARD.minM, unit * (0.78 + 0.16 * random(2))));
      const tall = width / aspectOf('shop');
      const low = height > FLOOR_M + 1 ? ABOVE_AWNING_M : height - 0.1;
      this.hang(front, at, low + tall / 2, [width, tall], art, 'board');
      if (EATERIES.has(trade) && random(3) < CLOTH_CHANCE)
        this.hang(front, at, 0.95, [width * 0.62, (width * 0.62) / aspectOf('shop')], art, 'flat');
      const hasBlade = !front.isTight && height > BLADE.low + BLADE.height && random(4) < BLADE_CHANCE;
      if (hasBlade)
        this.hang(
          front,
          at + unit * 0.4,
          BLADE.low + BLADE.height / 2,
          [BLADE.width, BLADE.height],
          art,
          'blade',
        );
    }
  }

  /** Nama gedung di atas pintu masuk, dan sekali lagi di puncak kalau gedungnya tinggi. */
  towerName(front: Front, trades: readonly Trade[]): void {
    const trade = trades[0] ?? pick(USUAL[front.kind], hash01(front.seed, 1));
    const middle = lerpPoint(front.a, front.b, 0.5);
    const art = this.shops.pick(this.byTrade.get(trade)!, middle, front.seed);
    const width = Math.min(BOARD.maxM, front.length * 0.6);
    const tall = width / aspectOf('shop');
    this.hang(front, front.length / 2, 3.65 + tall / 2, [width, tall], art, 'board');
    const crown = Math.min(12, front.length * 0.55);
    if (front.height > 6 * FLOOR_M)
      this.hang(front, front.length / 2, front.height - 1.9, [crown, crown / aspectOf('shop')], art, 'board');
  }

  homeSign(front: Front): void {
    const at = front.length * (0.25 + 0.5 * hash01(front.seed, 6));
    const art = this.shops.pick(
      this.byTrade.get('home')!,
      lerpPoint(front.a, front.b, at / front.length),
      front.seed,
    );
    this.hang(front, at, 2.05, [1.5, 1.5 / aspectOf('shop')], art, 'flat');
  }

  /** Beberapa poster berjajar dekat ujung dinding. */
  posterRow(front: Front): void {
    const count = 2 + Math.floor(hash01(front.seed, 8) * 4);
    const step = POSTER.width + POSTER.gap;
    for (let n = 0; n < count && (n + 1) * step + 0.3 < front.length; n++) {
      const at = 0.3 + (n + 0.5) * step;
      const arts = POSTERS.map((_, i) => artOf('poster', i));
      const art = this.posters.pick(arts, lerpPoint(front.a, front.b, at / front.length), front.seed);
      const z = 1.45 + 0.18 * (hash01(front.seed + n, 9) - 0.5);
      this.hang(front, at, z, [POSTER.width, POSTER.height], art, 'flat');
    }
  }
}

function frontsOf(
  { rings, height, seed }: Building,
  { kind, sides }: ReturnType<BuildingStyles['of']>,
): Front[] {
  const ring = rings[0]!;
  return ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const side = sides[0]![i]!;
    const length = distance(a, b);
    if ((side !== 'front' && side !== 'tight') || length < MIN_FRONT_M) return [];
    const yaw = Math.atan2(a[0] - b[0], b[1] - a[1]);
    return [{ a, b, length, yaw, height, kind, seed: seed + i, isTight: side === 'tight' }];
  });
}

/** Papan toko, nama gedung, dan poster di semua dinding yang menghadap jalan. */
export function addShopSigns(
  out: ChunkMeshes,
  buildings: readonly Building[],
  styles: BuildingStyles,
  shopData: OsmData | null,
): void {
  const hanger = new SignHanger(out);
  const trades = tradesByBuilding(buildings, shopData);
  for (const building of buildings) {
    const known = trades.get(building) ?? [];
    for (const front of frontsOf(building, styles.of(building))) {
      const random = hash01(front.seed, 5);
      const isShop = SHOPHOUSES.has(front.kind) || (front.kind === 'house' && known.length > 0);
      if (isShop) hanger.shopfront(front, known);
      else if (front.kind !== 'house') hanger.towerName(front, known);
      else if (random < HOME_SIGN_CHANCE) hanger.homeSign(front);
      const posters = POSTER_CHANCE[front.kind === 'house' ? 'home' : 'business'];
      if (hash01(front.seed, 7) < posters) hanger.posterRow(front);
    }
  }
}
