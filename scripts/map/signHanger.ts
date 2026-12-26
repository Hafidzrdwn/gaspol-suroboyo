import { type FacadeKind, FLOOR_M } from '../../src/world/facades';
import { artOf, aspectOf, BILLBOARDS, MENUS, MURALS, POSTERS, SHOPS } from '../../src/world/signArt';
import type { SignMount } from '../../src/world/signFormat';
import type { ChunkMeshes } from './chunkMeshes';
import { calmBoards, DISTRICTS, type District } from './districts';
import { hash01, lerpPoint } from './geometry';
import { pick } from './palette';
import type { Point } from './project';
import type { Trade } from './shopTrades';
import { USUAL } from './usualTrades';
import { Variety } from './variety';

const EATERIES: ReadonlySet<Trade> = new Set(['food', 'cafe', 'fastfood']);
const CLOTH_CHANCE = 0.6;
const BLADE_CHANCE = 0.4;
const CLOTH_M = 1.7;
export const MURAL = { minM: 4.5, maxM: 6.5, low: 0.35, chance: 0.05, nearRoadM: 9, maxHeightM: 8 } as const;
/** Lebar satu petak ruko. */
const UNIT_M = 6.5;
const MAX_UNITS = 6;
/** Tepat di atas kanopi. */
const ABOVE_AWNING_M = FLOOR_M + 0.18;
const BOARD = { minM: 1.6, maxM: 6.4 } as const;
/** Papan iklan melintang di tepi atap, berdiri di atas kaki besi. */
const ROOF_BOARD = { chance: 0.4, minFrontM: 8.5, maxHeightM: 20, width: 7.6, legM: 0.9 } as const;
const BLADE = { width: 0.6, height: 2.4, low: 4.9 } as const;
const POSTER = { width: 0.42, height: 0.58, gap: 0.05 } as const;

/** Satu dinding tempat papan dipasang. */
export interface Front {
  /** Nomor ruas di cincin luar gedung. */
  edge: number;
  a: Point;
  b: Point;
  length: number;
  yaw: number;
  height: number;
  kind: FacadeKind;
  seed: number;
  isTight: boolean;
  district: District | undefined;
  /** Papan nama yang sudah ditentukan untuk gedung ini. */
  sign: number | undefined;
}

/** Memasang papan, kain, poster, dan mural di dinding. */
export class SignHanger {
  private readonly out: ChunkMeshes;
  private readonly shops = new Variety();
  private readonly posters = new Variety();
  private readonly menus = new Variety();
  private readonly murals = new Variety();
  private readonly byTrade = new Map<Trade, number[]>();
  private readonly roofs = new Variety();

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

  /** Di kawasan yang tertata, usaha yang tidak tercatat boleh memakai papan tenang mana pun. */
  private artsFor(known: Trade | undefined, { district, kind }: Front, random: number): readonly number[] {
    if (kind === 'flowerKiosk' || (district === 'flower' && !known)) return this.byTrade.get('florist')!;
    if (!district) return this.byTrade.get(known ?? pick(USUAL[kind], random))!;
    const calm = calmBoards(district, known);
    return calm.length > 0 ? calm : this.byTrade.get(known!)!;
  }

  /** Satu papan tiap petak ruko, kadang ditambah kain di bawahnya dan papan yang menjorok. */
  shopfront(front: Front, trades: readonly Trade[]): void {
    const { length, height, seed } = front;
    const units = Math.min(MAX_UNITS, Math.max(1, Math.round(length / UNIT_M)));
    const unit = length / units;
    const rules = front.district && DISTRICTS[front.district];
    for (let n = 0; n < units; n++) {
      const random = (salt: number) => hash01(seed + n * 101, salt);
      const at = (n + 0.5) * unit;
      const middle = lerpPoint(front.a, front.b, at / length);
      const art = front.sign ?? this.shops.pick(this.artsFor(trades[n], front, random(1)), middle, seed);
      const width = Math.min(
        rules?.maxBoardM ?? BOARD.maxM,
        Math.max(BOARD.minM, unit * (0.78 + 0.16 * random(2))),
      );
      const tall = width / aspectOf('shop');
      const low = height > FLOOR_M + 1 ? ABOVE_AWNING_M : height - 0.1;
      this.hang(front, at, low + tall / 2, [width, tall], art, 'board');
      if (!rules && EATERIES.has(SHOPS[art - artOf('shop', 0)]!.trade) && random(3) < CLOTH_CHANCE)
        this.hangCloth(front, at);
      const hasBlade =
        !front.isTight &&
        height > BLADE.low + BLADE.height &&
        random(4) < (rules?.bladeChance ?? BLADE_CHANCE);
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

  /** Kain bergambar makanan di meja depan warung. */
  private hangCloth(front: Front, at: number): void {
    const arts = MENUS.map((_, i) => artOf('menu', i));
    const art = this.menus.pick(arts, lerpPoint(front.a, front.b, at / front.length), front.seed);
    this.hang(front, at, 0.8, [CLOTH_M, CLOTH_M / aspectOf('menu')], art, 'flat');
  }

  /** Lukisan kampung di dinding samping yang menghadap ke jalan atau halaman. */
  mural(front: Front): void {
    const arts = MURALS.map((_, i) => artOf('mural', i));
    const art = this.murals.pick(arts, lerpPoint(front.a, front.b, 0.5), front.seed);
    const width = Math.min(MURAL.maxM, front.length - 0.6);
    this.hang(
      front,
      front.length / 2,
      MURAL.low + width / aspectOf('mural') / 2,
      [width, width / aspectOf('mural')],
      art,
      'flat',
    );
  }

  /** Nama gedung di atas pintu masuk, dan sekali lagi di puncak kalau gedungnya tinggi. */
  towerName(front: Front, trades: readonly Trade[]): void {
    // Mal memakai namanya sendiri walaupun OSM mencatat banyak toko di dalamnya.
    const known = front.kind === 'mall' ? undefined : trades[0];
    const trade = known ?? pick(USUAL[front.kind], hash01(front.seed, 1));
    const middle = lerpPoint(front.a, front.b, 0.5);
    const art = front.sign ?? this.shops.pick(this.artsFor(trade, front, 0), middle, front.seed);
    const width = Math.min(BOARD.maxM, front.length * 0.6);
    const tall = width / aspectOf('shop');
    this.hang(front, front.length / 2, 3.65 + tall / 2, [width, tall], art, 'board');
    // Di muka bergaris, tengahnya ditempati inti gedung.
    const share = front.kind === 'banded' ? 0.22 : 0.5;
    const crown = Math.min(12, front.length * (front.kind === 'banded' ? 0.34 : 0.55));
    if (front.height > 6 * FLOOR_M)
      this.hang(
        front,
        front.length * share,
        front.height - 1.9,
        [crown, crown / aspectOf('shop')],
        art,
        'board',
      );
  }

  roofBoard(front: Front): void {
    const { chance, minFrontM, maxHeightM, width, legM } = ROOF_BOARD;
    if (front.length < minFrontM || front.height > maxHeightM || hash01(front.seed, 12) > chance) return;
    const arts = BILLBOARDS.map((_, i) => artOf('wide', i));
    const art = this.roofs.pick(arts, lerpPoint(front.a, front.b, 0.5), front.seed);
    const tall = width / aspectOf('wide');
    this.hang(front, front.length / 2, front.height + legM + tall / 2, [width, tall], art, 'roof');
  }

  homeSign(front: Front): void {
    const at = front.length * (0.25 + 0.5 * hash01(front.seed, 6));
    // Rumah di depan Balai Kota dipakai sebagai kantor.
    const trade = front.district ? 'office' : 'home';
    const art = this.shops.pick(
      this.artsFor(trade, front, 0),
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
