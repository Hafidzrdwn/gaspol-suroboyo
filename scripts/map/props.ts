import type { PropKind } from '../../src/world/mapFormat';
import type { Building } from './buildings';
import type { ChunkMeshes } from './chunkMeshes';
import {
  distance,
  distanceToSegment,
  hash01,
  inRect,
  insideRings,
  lerpPoint,
  rectOf,
  signedArea,
} from './geometry';
import { type Junction, junctionsOf, type RoadIndex } from './junctions';
import type { OsmData } from './osm';
import { centerOf } from './osm';
import type { Point, Rect } from './project';
import { hasSidewalk } from './roadMesh';
import type { RoadEdge, RoadGraph } from './roads';
import { SpatialIndex } from './spatialIndex';
import { type FlatArea, isInAny } from './water';

const TREE_EVERY_M = 13;
const LAMP_EVERY_M = 34;
const LAMP_OFFSET_M = 0.7;
const TREE_OFFSET_M = 1.5;
const PARK_M2_PER_TREE = 110;
const MAX_TREES_PER_PARK = 160;
const GREEN = new Set(['trunk', 'primary', 'secondary', 'tertiary']);
const SIGNALED = new Set(['trunk', 'primary', 'secondary']);

export interface PropWorld {
  data: OsmData;
  zone: Rect;
  graph: RoadGraph;
  roads: RoadIndex;
  buildings: readonly Building[];
  water: readonly FlatArea[];
  parks: readonly FlatArea[];
}

type FreeSpot = (p: Point, wallGap: number, roadGap: number) => boolean;

function freeSpotCheck({ zone, roads, buildings, water }: PropWorld): FreeSpot {
  const index = new SpatialIndex<Building>();
  for (const building of buildings) index.add(rectOf(building.rings[0]!), building);
  return (p, wallGap, roadGap) => {
    if (!inRect(p, zone) || roads.clearance(p, 8) < roadGap || isInAny(p, water)) return false;
    for (const { rings } of index.near(rectOf([p], wallGap))) {
      if (insideRings(p, rings)) return false;
      const ring = rings[0]!;
      if (ring.some((a, i) => distanceToSegment(p, a, ring[(i + 1) % ring.length]!) < wallGap)) return false;
    }
    return true;
  };
}

/** Mengunjungi titik di tepi jalan pada jarak tetap, bergantian kiri dan kanan. */
function alongRoad(
  edge: RoadEdge,
  every: number,
  offset: number,
  visit: (p: Point, yaw: number, n: number) => void,
) {
  let walked = 0;
  let n = 0;
  edge.points.slice(1).forEach((b, i) => {
    const a = edge.points[i]!;
    const length = distance(a, b);
    const yaw = Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (; (n + 0.5) * every < walked + length; n++) {
      const [x, y] = lerpPoint(a, b, ((n + 0.5) * every - walked) / length);
      const side = n % 2 === 0 ? 1 : -1;
      const reach = side * (edge.width / 2 + offset);
      visit([x - Math.sin(yaw) * reach, y + Math.cos(yaw) * reach], yaw - (side * Math.PI) / 2, n);
    }
    walked += length;
  });
}

function addRoadside(out: ChunkMeshes, edge: RoadEdge, isFree: FreeSpot): void {
  if (!hasSidewalk(edge)) return;
  alongRoad(edge, LAMP_EVERY_M, LAMP_OFFSET_M, (p, yaw) => {
    if (isFree(p, 0.4, LAMP_OFFSET_M - 0.2)) out.addProp('streetLamp', p, yaw, 1);
  });
  if (!GREEN.has(edge.cls)) return;
  const kind: PropKind = edge.cls === 'trunk' || edge.cls === 'primary' ? 'palm' : 'tree';
  alongRoad(edge, TREE_EVERY_M, TREE_OFFSET_M, (p, yaw, n) => {
    const random = hash01(edge.wayId, n);
    if (random < 0.75 && isFree(p, 1.6, 1.2)) out.addProp(kind, p, yaw + random * 6, 0.8 + random * 0.5);
  });
}

function addParkTrees(out: ChunkMeshes, { rings, rect }: FlatArea, salt: number, isFree: FreeSpot): void {
  const area = Math.abs(signedArea(rings[0]!));
  const width = rect.maxX - rect.minX;
  const height = rect.maxY - rect.minY;
  const wanted = Math.min(MAX_TREES_PER_PARK, area / PARK_M2_PER_TREE);
  // Titik acak disebar di kotak pembungkus, jadi jumlahnya dinaikkan sebesar porsi kotak yang kosong.
  for (let i = 0; i < (wanted * width * height) / area; i++) {
    const p: Point = [rect.minX + hash01(i, salt) * width, rect.minY + hash01(i, salt + 7919) * height];
    if (insideRings(p, rings) && isFree(p, 1.8, 1.5)) out.addProp('tree', p, i, 0.8 + hash01(i, 3) * 0.6);
  }
}

function addTrafficLights(out: ChunkMeshes, { at, edges }: Junction): void {
  const big = edges.filter((edge) => SIGNALED.has(edge.cls));
  if (big.length < 3) return;
  for (const edge of big) {
    const fromStart = distance(edge.points[0]!, at) < 0.01;
    if (edge.oneway && fromStart) continue;
    const next = fromStart ? edge.points[1]! : edge.points.at(-2)!;
    const yaw = Math.atan2(next[1] - at[1], next[0] - at[0]);
    const back = Math.max(...big.map(({ width }) => width / 2)) + 1.5;
    const left = edge.width / 2 + 0.6;
    const p: Point = [
      at[0] + Math.cos(yaw) * back + Math.sin(yaw) * left,
      at[1] + Math.sin(yaw) * back - Math.cos(yaw) * left,
    ];
    out.addProp('trafficLight', p, yaw, 1);
  }
}

export function addProps(out: ChunkMeshes, world: PropWorld): void {
  const isFree = freeSpotCheck(world);
  for (const element of world.data.elements) {
    const p = element.tags?.natural === 'tree' ? centerOf(element) : null;
    if (p && isFree(p, 0.5, 0.5)) out.addProp('tree', p, element.id % 6, 1);
  }
  for (const edge of world.graph.edges) addRoadside(out, edge, isFree);
  world.parks.forEach((park, i) => {
    addParkTrees(out, park, i, isFree);
  });
  for (const junction of junctionsOf(world.graph).values()) addTrafficLights(out, junction);
}
