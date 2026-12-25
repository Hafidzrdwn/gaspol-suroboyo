import type { RoadClass } from '../../src/world/mapFormat';
import { inRect, lerpPoint } from './geometry';
import { isOneway, laneBookOf, usualLanes } from './lanes';
import { type OsmData, type OsmWay, toPoints } from './osm';
import type { Point, Rect } from './project';
import { type RoadSurface, readSurface } from './roadSurface';

export interface RoadEdge {
  wayId: number;
  from: number;
  to: number;
  name: string;
  cls: RoadClass;
  width: number;
  lanes: number;
  surface: RoadSurface;
  oneway: boolean;
  bridge: boolean;
  /** Terowongan atau jalan beratap boleh lewat di bawah gedung. */
  covered: boolean;
  points: Point[];
}

export interface RoadGraph {
  nodes: Map<number, Point>;
  edges: RoadEdge[];
}

interface Stop {
  id: number;
  at: Point;
}

const LANE_M = 3.2;
const LINK_WIDTH_M = 5;
const MIN_WIDTH_M = 2;
const CLIP_IDS_PER_WAY = 4096;
const DEFAULT_WIDTH_M: Record<RoadClass, number> = {
  motorway: 12,
  trunk: 12,
  primary: 12,
  secondary: 10,
  tertiary: 8,
  unclassified: 5.5,
  residential: 5.5,
  living_street: 4,
  service: 4,
};
const MAJOR_ROADS: ReadonlySet<RoadClass> = new Set([
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
]);
const MIN_TWO_LANE_M = 5;
const INDOOR_SERVICE = new Set(['parking_aisle', 'drive-through']);

/** Di jalan besar Surabaya, tag `width` sering berisi lebar satu lajur saja. */
function readWidth(tags: Record<string, string>, cls: RoadClass, lanes: number): number {
  const tagged = Number.parseFloat(tags.width ?? '') || 0;
  const isLaneWidth = MAJOR_ROADS.has(cls) && lanes > 1 && tagged < MIN_TWO_LANE_M;
  const fallback = tags.highway?.endsWith('_link') ? LINK_WIDTH_M : DEFAULT_WIDTH_M[cls];
  return Math.max(MIN_WIDTH_M, (isLaneWidth ? 0 : tagged) || lanes * LANE_M || fallback);
}

type LaneBook = ReturnType<typeof laneBookOf>;
type RoadTraits = Omit<RoadEdge, 'from' | 'to' | 'points'>;

function readTraits(way: OsmWay, laneBook: LaneBook): RoadTraits | null {
  const tags = way.tags ?? {};
  const cls = (tags.highway ?? '').replace('_link', '') as RoadClass;
  if (!(cls in DEFAULT_WIDTH_M) || tags.area === 'yes' || INDOOR_SERVICE.has(tags.service ?? '')) return null;
  const knownLanes = Number.parseInt(tags.lanes ?? '', 10) || laneBook(tags);
  const width = readWidth(tags, cls, knownLanes);
  return {
    wayId: way.id,
    name: tags.name ?? '',
    cls,
    width,
    lanes: knownLanes || usualLanes(cls, tags, width),
    surface: readSurface(tags.surface, cls),
    oneway: isOneway(tags),
    bridge: tags.bridge !== undefined && tags.bridge !== 'no',
    covered: (tags.tunnel ?? 'no') !== 'no' || (tags.covered ?? 'no') !== 'no',
  };
}

/** Titik potong ruas a-b dengan tepi kotak, urut dari a. */
function rectCrossings(a: Point, b: Point, rect: Rect): Point[] {
  const ts = [
    (rect.minX - a[0]) / (b[0] - a[0]),
    (rect.maxX - a[0]) / (b[0] - a[0]),
    (rect.minY - a[1]) / (b[1] - a[1]),
    (rect.maxY - a[1]) / (b[1] - a[1]),
  ].filter((t) => t > 0 && t < 1);
  const nearly = {
    minX: rect.minX - 1e-6,
    minY: rect.minY - 1e-6,
    maxX: rect.maxX + 1e-6,
    maxY: rect.maxY + 1e-6,
  };
  return ts
    .sort((s, t) => s - t)
    .map((t) => lerpPoint(a, b, t))
    .filter((p) => inRect(p, nearly));
}

/** Memotong way di tepi petak. ID titik potong sama di kedua petak yang bertetangga. */
function clipWay(way: OsmWay, rect: Rect): Stop[][] {
  const points = toPoints(way.geometry);
  const ids = way.tags?.oneway === '-1' ? [...way.nodes].reverse() : way.nodes;
  if (way.tags?.oneway === '-1') points.reverse();
  const runs: Stop[][] = [];
  let run: Stop[] = [];
  points.forEach((at, i) => {
    const previous = points[i - 1];
    if (previous) {
      rectCrossings(previous, at, rect).forEach((crossing, n) => {
        run.push({ id: -(way.id * CLIP_IDS_PER_WAY + i * 4 + n), at: crossing });
        if (run.length > 1) {
          runs.push(run);
          run = [];
        }
      });
    }
    if (inRect(at, rect)) run.push({ id: ids[i]!, at });
  });
  if (run.length > 1) runs.push(run);
  return runs;
}

function countUses(runs: ReadonlyArray<readonly Stop[]>): Map<number, number> {
  const uses = new Map<number, number>();
  for (const run of runs) {
    run.forEach(({ id }, i) => {
      const isEnd = i === 0 || i === run.length - 1;
      uses.set(id, (uses.get(id) ?? 0) + (isEnd ? 2 : 1));
    });
  }
  return uses;
}

export function buildRoadGraph(data: OsmData, zone: Rect): RoadGraph {
  const laneBook = laneBookOf(data);
  const roads = data.elements.flatMap((element) => {
    const traits = element.type === 'way' ? readTraits(element, laneBook) : null;
    return traits ? clipWay(element as OsmWay, zone).map((run) => ({ traits, run })) : [];
  });
  const uses = countUses(roads.map(({ run }) => run));
  const graph: RoadGraph = { nodes: new Map(), edges: [] };
  for (const { traits, run } of roads) {
    let start = 0;
    for (let i = 1; i < run.length; i++) {
      const stop = run[i]!;
      if (uses.get(stop.id)! < 2) continue;
      const first = run[start]!;
      graph.nodes.set(first.id, first.at);
      graph.nodes.set(stop.id, stop.at);
      const points = run.slice(start, i + 1).map(({ at }) => at);
      graph.edges.push({ ...traits, from: first.id, to: stop.id, points });
      start = i;
    }
  }
  return graph;
}
