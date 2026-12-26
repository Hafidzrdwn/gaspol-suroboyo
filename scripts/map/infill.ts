import { FLOOR_M } from '../../src/world/facades';
import type { Building } from './buildings';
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
const LOT = { leastM: 4.4, mostM: 6.4, wallGapM: 0.12, stepM: 1.2, clearOfEndM: 2.5 } as const;
const DEPTHS_M = [9, 7, 5.2] as const;
const SETBACK = { leastM: 0.62, mostM: 1.5 } as const;
const ROAD_GAP_M = 0.5;
const PROBE_M = 1.4;
const TWO_FLOORS_SHARE = 0.42;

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

/**
 * Mengisi tepi gang yang kosong di OSM dengan rumah petak. Di foto kampung, rumahnya menempel tanpa sela,
 * sedangkan OSM tidak memetakan sepertiganya.
 */
export function fillGangs({ zone, graph, roads, built, open }: EmptyLand): Building[] {
  const taken = new SpatialIndex<{ ring: readonly Point[]; rect: Rect }>();
  const occupy = (ring: readonly Point[]) => {
    const rect = rectOf(ring);
    taken.add(rect, { ring, rect });
  };
  for (const { rings } of built) occupy(rings[0]!);
  const isEmpty = (quad: Quad) => {
    if (!quad.every((p) => inRect(p, zone))) return false;
    const own = rectOf(quad);
    for (const { ring, rect } of taken.near(own))
      if (touches(own, rect) && overlaps(quad, ring)) return false;
    const lanes = [...roads.near(quad, ROAD_GAP_M)];
    const isClear = (p: Point) =>
      lanes.every(({ a, b, edge }) => distanceToSegment(p, a, b) - edge.width / 2 > ROAD_GAP_M);
    return probes(quad).every((p) => isClear(p) && !isInAny(p, open));
  };

  const added: Building[] = [];
  const fillSide = (edge: RoadEdge, side: 1 | -1) => {
    const end = edgeLength(edge) - LOT.clearOfEndM;
    const random = (along: number, salt: number) =>
      hash01((edge.wayId + edge.from + Math.round(along * 10) + side * 6007) % 1e9, salt);
    let along: number = LOT.clearOfEndM;
    while (along + LOT.leastM < end) {
      const width = LOT.leastM + (LOT.mostM - LOT.leastM) * random(along, 401);
      const setback = SETBACK.leastM + (SETBACK.mostM - SETBACK.leastM) * random(along, 402);
      const quad = DEPTHS_M.map((depth) => lotAt(edge, along, side, setback, [width, depth])).find(isEmpty);
      if (!quad) {
        along += LOT.stepM;
        continue;
      }
      occupy(quad);
      const seed = Math.floor(random(along, 403) * 1e9);
      const height = FLOOR_M * (random(along, 404) < TWO_FLOORS_SHARE ? 2 : 1);
      const area = distance(quad[0], quad[1]) * distance(quad[1], quad[2]);
      const id = `infill/${edge.wayId}/${edge.from}/${side}/${Math.round(along)}`;
      added.push({ id, seed, name: '', rings: [[...quad]], area, height, isGuessed: true });
      along += width + LOT.wallGapM;
    }
  };
  for (const edge of graph.edges)
    if (edge.cls === 'living_street' && !edge.bridge)
      for (const side of [1, -1] as const) fillSide(edge, side);
  return added;
}
