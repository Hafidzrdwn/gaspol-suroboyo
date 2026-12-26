import { type ChainKind, type FacadeKind, FLOOR_M, type WallSide } from '../../src/world/facades';
import type { RoadClass } from '../../src/world/mapFormat';
import type { Building } from './buildings';
import { DISTRICTS, type District, districtOf, type Odds } from './districts';
import { distance, distanceToSegment, hash01, insideRings, lerpPoint, rectOf } from './geometry';
import type { RoadIndex } from './junctions';
import type { Point } from './project';
import { SpatialIndex } from './spatialIndex';

export interface BuildingStyle {
  kind: FacadeKind;
  /** Nomor warna dinding. */
  wall: number;
  /** Sisi tiap ruas dinding, per cincin. */
  sides: WallSide[][];
  district?: District;
}

/** Warna yang cocok untuk tiap tipe, sebagai nomor palet. */
const WALL_TINTS: Record<FacadeKind, readonly number[]> = {
  house: [5, 6, 8, 26, 27, 28, 29],
  oldShop: [5, 6, 7, 8, 26, 27],
  newShop: [7, 11, 27, 28, 29],
  colonial: [5, 6, 29],
  artDeco: [5, 6, 7, 29],
  office: [9, 11, 29],
  glassTower: [9, 10, 31],
  banded: [23, 8, 14],
  mall: [5, 29],
  terrace: [29],
  hotel: [5, 8, 11, 29],
  warehouse: [7, 10, 20],
  minimart: [29],
  fastfood: [29, 11],
  cafe: [20, 9, 5],
};
const QUIET: ReadonlySet<RoadClass> = new Set(['residential', 'living_street', 'service', 'unclassified']);
const ROAD_SEARCH_M = 40;
const NEIGHBOR_GAP_M = 3;
const BIG_M2 = 600;
const MEDIUM_M2 = 180;

/** Peluang tiap tipe dari ukuran gedung dan jalan di depannya. */
function oddsFor({ area, height }: Building, road: { cls: RoadClass; name: string } | undefined): Odds {
  const floors = Math.max(1, Math.round(height / FLOOR_M));
  if (floors >= 12) return { glassTower: 4, banded: 2, hotel: 3, office: 2 };
  if (floors >= 8) return { hotel: 5, office: 4, glassTower: 1 };
  if (area > BIG_M2 && floors === 1) return { warehouse: 6, office: 1 };
  if (area > BIG_M2 || floors >= 5) return { office: 6, artDeco: 2, newShop: 2, colonial: 1 };
  if (!road || QUIET.has(road.cls)) {
    if (area < MEDIUM_M2) return { house: 14, oldShop: 2, newShop: 1 };
    return { house: 6, oldShop: 3, newShop: 2, warehouse: floors === 1 ? 2 : 0 };
  }
  return { oldShop: 5, newShop: 5, artDeco: 1.5, colonial: 1.5, house: area < MEDIUM_M2 ? 1.5 : 0 };
}

interface Look {
  kind: FacadeKind;
  wall: number;
}

/** Semua pasangan tipe dan warna, yang paling cocok lebih dulu. */
function looksFor(odds: Odds, seed: number, tintsOf: (kind: FacadeKind) => readonly number[]): Look[] {
  return (Object.entries(odds) as Array<[FacadeKind, number]>)
    .filter(([, weight]) => weight > 0)
    .flatMap(([kind, weight], k) =>
      tintsOf(kind).map((wall, t) => ({
        look: { kind, wall },
        rank: hash01(seed, 20 + k * 11 + t) ** (tintsOf(kind).length / weight),
      })),
    )
    .sort((a, b) => b.rank - a.rank)
    .map(({ look }) => look);
}

const isTouching = (a: Building, b: Building) =>
  [
    [a, b],
    [b, a],
  ].some(([from, to]) =>
    from!.rings[0]!.some((p) => {
      const ring = to!.rings[0]!;
      return ring.some((q, i) => distanceToSegment(p, q, ring[(i + 1) % ring.length]!) < NEIGHBOR_GAP_M);
    }),
  );

const FRONT = { reachM: 30, minLengthM: 2.5, probeM: 2, roomM: 1.9 } as const;
const BLIND_GAP_M = 0.7;

/** Memilih tampang tiap gedung. Dua gedung bertetangga tidak pernah bertipe dan berwarna sama. */
export class BuildingStyles {
  private readonly styles = new Map<Building, BuildingStyle>();
  private readonly index = new SpatialIndex<Building>();
  private readonly roads: RoadIndex;
  private readonly chains: ReadonlyMap<Building, ChainKind>;

  constructor(
    buildings: readonly Building[],
    roads: RoadIndex,
    chains: ReadonlyMap<Building, ChainKind> = new Map(),
  ) {
    this.roads = roads;
    this.chains = chains;
    for (const building of buildings) this.index.add(rectOf(building.rings[0]!), building);
    for (const building of buildings) this.styles.set(building, this.choose(building));
  }

  of(building: Building): BuildingStyle {
    return this.styles.get(building)!;
  }

  neighbors(building: Building): Building[] {
    return [...this.index.near(rectOf(building.rings[0]!, NEIGHBOR_GAP_M))].filter(
      (other) => other !== building && isTouching(building, other),
    );
  }

  private choose(building: Building): BuildingStyle {
    const ring = building.rings[0]!;
    const { minX, minY, maxX, maxY } = rectOf(ring);
    const reach = ROAD_SEARCH_M + Math.max(maxX - minX, maxY - minY) / 2;
    const road = this.roads.nearest([(minX + maxX) / 2, (minY + maxY) / 2], reach, ({ name }) => name !== '');
    const chain = this.chains.get(building);
    const district = chain ? undefined : this.districtOf(building);
    const rules = district && DISTRICTS[district];
    const odds = rules
      ? rules.odds(Math.round(building.height / FLOOR_M), building.area)
      : oddsFor(building, road?.edge);
    const looks = looksFor(
      chain ? { [chain]: 1 } : odds,
      building.seed,
      (kind) => rules?.tints ?? WALL_TINTS[kind],
    );
    const taken = this.neighbors(building).flatMap((other) => this.styles.get(other) ?? []);
    const isNew = (look: Look) => !taken.some(({ kind, wall }) => kind === look.kind && wall === look.wall);
    const look = building.look ?? looks.find(isNew) ?? looks[0]!;
    return {
      ...look,
      ...(district && { district }),
      sides: building.rings.map((r) => this.sidesOf(building, r)),
    };
  }

  /** Kawasan jalan terdekat yang dihadapi salah satu dindingnya. */
  private districtOf({ rings, height }: Building): District | undefined {
    const ring = rings[0]!;
    for (const [i, a] of ring.entries()) {
      const middle = lerpPoint(a, ring[(i + 1) % ring.length]!, 0.5);
      const found = this.roads.nearest(
        middle,
        FRONT.reachM + 4,
        ({ name }) => districtOf(name) !== undefined,
      );
      const district = found && districtOf(found.edge.name);
      if (!district) continue;
      const { reachM, maxFloors } = DISTRICTS[district];
      const isNear = this.roads.nearest(middle, reachM, (edge) => edge === found.edge) !== null;
      if (isNear && height <= (maxFloors + 0.5) * FLOOR_M) return district;
    }
    return undefined;
  }

  private sidesOf(building: Building, ring: readonly Point[]): WallSide[] {
    return ring.map((a, i) => {
      const b = ring[(i + 1) % ring.length]!;
      const length = distance(a, b);
      const middle = lerpPoint(a, b, 0.5);
      const ahead = (metres: number): Point => [
        middle[0] + ((b[1] - a[1]) / (length || 1)) * metres,
        middle[1] - ((b[0] - a[0]) / (length || 1)) * metres,
      ];
      if (this.isBuilt(ahead(BLIND_GAP_M), building)) return 'blind';
      const gap = this.roads.clearance(middle, FRONT.reachM + 4);
      const isFacing = this.roads.clearance(ahead(FRONT.probeM), FRONT.reachM + 4) < gap - 1;
      if (gap > FRONT.reachM || !isFacing || length < FRONT.minLengthM) return 'side';
      const isOpen = [0.4, 0.8].every((share) => !this.isBuilt(ahead(gap * share), building));
      if (!isOpen) return 'side';
      return gap < FRONT.roomM ? 'tight' : 'front';
    });
  }

  private isBuilt(p: Point, own: Building): boolean {
    for (const other of this.index.near(rectOf([p])))
      if (other !== own && insideRings(p, other.rings)) return true;
    return false;
  }
}
