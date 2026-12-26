import { type FacadeKind, FLOOR_M } from '../../src/world/facades';
import type { Building } from './buildings';
import { FLOWER_STREET } from './districts';
import { MARKET_GATE } from './flowerStreet';
import {
  distance,
  distanceToSegment,
  hash01,
  inRect,
  insideRings,
  lerpPoint,
  rectOf,
  segmentsCross,
} from './geometry';
import { edgeLength, type RoadIndex } from './junctions';
import type { Point, Rect } from './project';
import { beside, frameAlong } from './roadLine';
import type { RoadEdge, RoadGraph } from './roads';
import { SpatialIndex } from './spatialIndex';
import { type FlatArea, isInAny } from './water';

/** Rumah petak kampung: muka sempit, badan panjang, rapat dengan tetangganya. */
const HOME: Lot = {
  widthM: [4.4, 6.4],
  depthsM: [9, 7, 5.2],
  setbackM: [0.62, 1.5],
  twoFloors: 0.42,
  skip: 0,
};
/** Kios bunga Kayoon tepat di belakang trotoar, terputus di jalan masuk gedung di belakangnya. */
const KIOSK: Lot = {
  widthM: [3.4, 5.4],
  depthsM: [6, 4.6, 3.4],
  setbackM: [3.3, 3.5],
  twoFloors: 0.1,
  skip: 0.13,
  kind: 'flowerKiosk',
};
const KIOSK_WALLS = [29, 29, 5, 40, 26] as const;
const LOT = { wallGapM: 0.12, stepM: 1.2, clearOfEndM: 2.5, drivewayM: 5 } as const;
const ROAD_GAP_M = 0.5;
const PROBE_M = 1.4;

type Span = readonly [least: number, most: number];
interface Lot {
  widthM: Span;
  depthsM: readonly number[];
  setbackM: Span;
  /** Peluang berlantai dua, dan peluang dikosongkan untuk jalan masuk. */
  twoFloors: number;
  skip: number;
  kind?: FacadeKind;
}

const lotOf = ({ cls, name, bridge }: RoadEdge): Lot | null => {
  if (bridge) return null;
  if (name === FLOWER_STREET) return KIOSK;
  return cls === 'living_street' ? HOME : null;
};
const between = ([least, most]: Span, share: number) => least + (most - least) * share;

const lookOf = ({ kind }: Lot, random: number): Pick<Building, 'look'> =>
  kind ? { look: { kind, wall: KIOSK_WALLS[Math.floor(random * KIOSK_WALLS.length)]! } } : {};

export interface EmptyLand {
  zone: Rect;
  graph: RoadGraph;
  roads: RoadIndex;
  /** Tapak yang sudah ada, termasuk landmark. */
  built: readonly Pick<Building, 'rings'>[];
  /** Air, taman, lapangan, dan tanggul kereta. */
  open: readonly FlatArea[];
}

type Quad = readonly [Point, Point, Point, Point];

const sidesOf = (ring: readonly Point[]) =>
  ring.map((a, i): readonly [Point, Point] => [a, ring[(i + 1) % ring.length]!]);

const touches = (a: Rect, b: Rect) =>
  a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;

const overlaps = (quad: Quad, ring: readonly Point[]) =>
  quad.some((p) => insideRings(p, [ring])) ||
  ring.some((p) => insideRings(p, [quad])) ||
  sidesOf(quad).some(([a, b]) => sidesOf(ring).some(([c, d]) => segmentsCross(a, b, c, d)));

/** Titik-titik di seluruh tapak, cukup rapat supaya gang selebar 2 m tidak terlewat. */
function probes([a, b, c, d]: Quad): Point[] {
  const [across, deep] = [distance(a, b), distance(b, c)].map((m) => Math.ceil(m / PROBE_M)) as [
    number,
    number,
  ];
  return Array.from({ length: across + 1 }, (_, i) =>
    Array.from({ length: deep + 1 }, (_, j) =>
      lerpPoint(lerpPoint(a, b, i / across), lerpPoint(d, c, i / across), j / deep),
    ),
  ).flat();
}

/** Persegi di sisi `side` jalan, berlawanan jarum jam. */
function lotAt(edge: RoadEdge, along: number, side: 1 | -1, setback: number, size: readonly number[]): Quad {
  const [width, depth] = size as [number, number];
  const frame = frameAlong(edge.points, along + width / 2);
  const near = side * (edge.width / 2 + setback);
  const far = near + side * depth;
  const corners = [
    beside(frame, -width / 2, near),
    beside(frame, width / 2, near),
    beside(frame, width / 2, far),
    beside(frame, -width / 2, far),
  ] as const;
  return side === 1 ? corners : [corners[3], corners[2], corners[1], corners[0]];
}

/** Petak yang masih kosong: bukan jalan, air, gedung, atau petak yang baru diisi. */
class LotMap {
  private readonly taken = new SpatialIndex<{ ring: readonly Point[]; rect: Rect }>();
  private readonly land: EmptyLand;

  constructor(land: EmptyLand) {
    this.land = land;
    for (const { rings } of land.built) this.occupy(rings[0]!);
  }

  occupy(ring: readonly Point[]): void {
    const rect = rectOf(ring);
    this.taken.add(rect, { ring, rect });
  }

  readonly isEmpty = (quad: Quad): boolean => {
    const { zone, roads, open } = this.land;
    const isAllowed = (p: Point) => inRect(p, zone) && distance(p, [...MARKET_GATE.at]) > MARKET_GATE.clearM;
    if (!quad.every(isAllowed)) return false;
    const own = rectOf(quad);
    for (const { ring, rect } of this.taken.near(own))
      if (touches(own, rect) && overlaps(quad, ring)) return false;
    const lanes = [...roads.near(quad, ROAD_GAP_M)];
    const isClear = (p: Point) =>
      lanes.every(({ a, b, edge }) => distanceToSegment(p, a, b) - edge.width / 2 > ROAD_GAP_M);
    return probes(quad).every((p) => isClear(p) && !isInAny(p, open));
  };
}

function* lotsBeside(edge: RoadEdge, side: 1 | -1, lot: Lot, map: LotMap): Generator<Building> {
  const end = edgeLength(edge) - LOT.clearOfEndM;
  const random = (along: number, salt: number) =>
    hash01((edge.wayId + edge.from + Math.round(along * 10) + side * 6007) % 1e9, salt);
  let along: number = LOT.clearOfEndM;
  while (along + lot.widthM[0] < end) {
    if (random(along, 405) < lot.skip) {
      along += LOT.drivewayM;
      continue;
    }
    const width = between(lot.widthM, random(along, 401));
    const setback = between(lot.setbackM, random(along, 402));
    const quad = lot.depthsM
      .map((depth) => lotAt(edge, along, side, setback, [width, depth]))
      .find(map.isEmpty);
    if (!quad) {
      along += LOT.stepM;
      continue;
    }
    yield {
      id: `infill/${edge.wayId}/${edge.from}/${side}/${Math.round(along)}`,
      seed: Math.floor(random(along, 403) * 1e9),
      name: '',
      rings: [[...quad]],
      area: distance(quad[0], quad[1]) * distance(quad[1], quad[2]),
      height: FLOOR_M * (random(along, 404) < lot.twoFloors ? 2 : 1),
      isGuessed: true,
      ...lookOf(lot, random(along, 406)),
    };
    along += width + LOT.wallGapM;
  }
}

/**
 * Mengisi tepi gang yang kosong di OSM dengan rumah petak, dan tepi Jalan Kayoon dengan kios bunga.
 * Di foto kampung, rumahnya menempel tanpa sela, sedangkan OSM tidak memetakan sepertiganya.
 */
export function fillEmptyLots(land: EmptyLand): Building[] {
  const map = new LotMap(land);
  const added: Building[] = [];
  for (const edge of land.graph.edges) {
    const lot = lotOf(edge);
    if (!lot) continue;
    for (const side of [1, -1] as const)
      for (const building of lotsBeside(edge, side, lot, map)) {
        map.occupy(building.rings[0]!);
        added.push(building);
      }
  }
  return added;
}
