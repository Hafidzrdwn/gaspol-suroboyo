import type { PropKind } from '../../src/world/mapFormat';
import { BLOOM_FORM, TREE_FORMS, type TreeKind } from '../../src/world/treeKinds';
import type { ChunkMeshes } from './chunkMeshes';
import { type FreeSpot, Spacing } from './freeSpot';
import { distance, hash01, rectOf } from './geometry';
import type { Point } from './project';
import { SpatialIndex } from './spatialIndex';

const LAMP_SPACING_M = 8;
const CONE_SPACING_M = 1;
const CLEAR_OF_POST_M = 0.7;
/** Pohon tidak menutupi lampu merah. */
const CLEAR_OF_SIGNAL_M = 8;
const CLEAR_OF_PROP_M = 1.6;
const NEIGHBOR_M = 24;
/** Pohon dengan jenis dan bentuk yang sama selalu berjarak lebih dari ini. */
const TWIN_M = 15;
const BLOOM_SHARE = 0.15;

/** Ruang tambahan untuk benda yang jauh lebih besar daripada tiang, dalam meter. */
const BULK_M: Partial<Record<PropKind, number>> = {
  tent: 1.6,
  cart: 0.5,
  becak: 0.6,
  bench: 0.35,
  bin: 0.2,
  barrier: 0.3,
  waterBarrier: 0.3,
  fence: 0.35,
  yardWall: 0.35,
  planter: 0.15,
  tomb: 0.9,
  flowerStall: 0.62,
  flowerBoard: 0.6,
  railing: 0.3,
  parapet: 0.3,
};
const bulkOf = (kind: PropKind | undefined) => (kind && BULK_M[kind]) ?? 0;

interface Planting {
  /** Jarak batang ke dinding dan ke pohon lain, dalam meter. */
  wallM: number;
  apartM: number;
}

/** Yang tajuknya lebar butuh halaman lebih lebar. */
const PLANTING: Record<TreeKind, Planting> = {
  rainTree: { wallM: 3.2, apartM: 8 },
  shadeTree: { wallM: 2, apartM: 5.5 },
  tabebuya: { wallM: 1.6, apartM: 5 },
  columnTree: { wallM: 1, apartM: 3 },
  palm: { wallM: 1.2, apartM: 5 },
  fanPalm: { wallM: 0.9, apartM: 3 },
  shrub: { wallM: 0.8, apartM: 1.5 },
};
/** Pengganti kalau jenis yang diinginkan tidak muat, dari yang lebar ke yang ramping. */
const NARROWER: readonly TreeKind[] = ['shadeTree', 'tabebuya', 'columnTree'];

export interface Planted {
  at: Point;
  kind: TreeKind;
  form: number;
}

const isBloom = ({ kind, form }: Planted) => kind === 'tabebuya' && form === BLOOM_FORM;

/** Memasang benda hanya kalau letaknya sah dan cukup jauh dari benda lain. */
export class PropPlacer {
  private readonly out: ChunkMeshes;
  private readonly isFree: FreeSpot;
  private readonly all = new Spacing();
  private readonly lights = new Spacing();
  private readonly signals = new Spacing();
  private readonly trees = new SpatialIndex<Planted>();
  readonly planted: Planted[] = [];

  /** `across` pohon di petak tetangga, supaya di garis batas pun tidak ada yang kembar. */
  constructor(out: ChunkMeshes, isFree: FreeSpot, poles: readonly Point[], across: readonly Planted[]) {
    this.out = out;
    this.isFree = isFree;
    for (const pole of poles) for (const spacing of [this.all, this.lights, this.signals]) spacing.add(pole);
    for (const tree of across) this.trees.add(rectOf([tree.at]), tree);
  }

  lamp(p: Point, yaw: number, roadGap: number, form = 0): void {
    if (!this.lights.isApart(p, LAMP_SPACING_M) || !this.all.isApart(p, CLEAR_OF_POST_M)) return;
    if (!this.isFree(p, 0.4, roadGap)) return;
    this.put('streetLamp', form, p, yaw, 1);
    this.lights.add(p);
  }

  cone(p: Point, roadGap: number): void {
    if (this.all.isApart(p, CONE_SPACING_M) && this.isFree(p, 0.4, roadGap)) this.put('cone', 0, p, 0, 1);
  }

  /** `kind` hanya perlu disebut untuk benda besar. */
  canStand(p: Point, roadGap: number, wallGap = 0.2, kind?: PropKind): boolean {
    return this.all.isApart(p, CLEAR_OF_POST_M + bulkOf(kind)) && this.isFree(p, wallGap, roadGap);
  }

  /** Letaknya sudah diperiksa `canStand`. */
  stand(kind: PropKind, form: number, p: Point, yaw: number, scale = 1): void {
    this.put(kind, form, p, yaw, scale);
  }

  /** Pohon tidak menutupi palang iklan dan papan penunjuk. */
  keepInSight(p: Point): void {
    this.signals.add(p);
  }

  /** Di bawah jembatan penyeberangan tidak ada pohon dan tiang lampu. */
  keepLow(p: Point): void {
    this.signals.add(p);
    this.lights.add(p);
  }

  /** Menanam `wanted`, atau jenis lebih ramping yang muat kalau `yaw` tidak ditentukan. `roadGap` jarak batang ke tepi aspal. */
  plant(wanted: TreeKind, p: Point, roadGap: number, yaw?: number, size = 1): void {
    const options = yaw === undefined ? [wanted, ...NARROWER] : [wanted];
    const random = (salt: number) => hash01(Math.round(p[0] * 10) + salt * 7919, Math.round(p[1] * 10));
    const kind = options.find((option) => this.fits(option, p, roadGap) && this.hasNewLook(option, p));
    if (!kind) return;
    const form = this.formFor(kind, p, random);
    const tree = { at: p, kind, form };
    this.trees.add(rectOf([p]), tree);
    this.planted.push(tree);
    this.put(kind, form, p, yaw ?? random(1) * 2 * Math.PI, size * (0.84 + 0.32 * random(2)));
  }

  private fits(kind: TreeKind, p: Point, roadGap: number): boolean {
    const { wallM, apartM } = PLANTING[kind];
    return (
      this.isFree(p, wallM, roadGap) &&
      this.all.isApart(p, CLEAR_OF_PROP_M) &&
      (kind === 'shrub' || this.signals.isApart(p, CLEAR_OF_SIGNAL_M)) &&
      this.neighbors(p, apartM).every((tree) => kind !== 'shrub' && tree.kind === 'shrub')
    );
  }

  private neighbors(p: Point, withinM: number): Planted[] {
    return [...this.trees.near(rectOf([p], withinM))].filter(({ at }) => distance(at, p) < withinM);
  }

  /** Ruas pagar tanaman memang berderet, jadi hanya pohon yang diperiksa. */
  private hasNewLook(kind: TreeKind, p: Point): boolean {
    const used = this.neighbors(p, TWIN_M).filter((tree) => tree.kind === kind && !isBloom(tree));
    const count = kind === 'tabebuya' ? BLOOM_FORM : TREE_FORMS[kind];
    return kind === 'shrub' || new Set(used.map(({ form }) => form)).size < count;
  }

  /** Bentuk yang paling jauh dari kembarannya, jadi dua pohon bertetangga tidak pernah sama. */
  private formFor(kind: TreeKind, p: Point, random: (salt: number) => number): number {
    const alike = this.neighbors(p, NEIGHBOR_M).filter((tree) => tree.kind === kind);
    const roomOf = (form: number) =>
      Math.min(NEIGHBOR_M, ...alike.filter((tree) => tree.form === form).map(({ at }) => distance(at, p)));
    if (kind === 'tabebuya' && random(3) < BLOOM_SHARE && roomOf(BLOOM_FORM) === NEIGHBOR_M)
      return BLOOM_FORM;
    const count = kind === 'tabebuya' ? BLOOM_FORM : TREE_FORMS[kind];
    const first = Math.floor(random(4) * count);
    const forms = Array.from({ length: count }, (_, i) => (first + i) % count);
    return forms.reduce((best, form) => (roomOf(form) > roomOf(best) ? form : best));
  }

  private put(kind: PropKind, form: number, p: Point, yaw: number, scale: number): void {
    this.out.addProp({ kind, form }, p, yaw, scale);
    this.all.add(p, bulkOf(kind));
  }
}
