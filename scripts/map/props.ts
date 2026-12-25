import type { PropKind } from '../../src/world/mapFormat';
import { hasSidewalk } from '../../src/world/roadTraits';
import type { ChunkMeshes } from './chunkMeshes';
import { type FreeSpot, freeSpotCheck, type OpenLand, Spacing } from './freeSpot';
import { distance, hash01, insideRings, lerpPoint, signedArea } from './geometry';
import type { OsmData } from './osm';
import { centerOf } from './osm';
import type { Point } from './project';
import type { RoadEdge, RoadGraph } from './roads';
import type { FlatArea } from './water';

const TREE_EVERY_M = 13;
const LAMP_EVERY_M = 34;
const LAMP_OFFSET_M = 0.7;
const TREE_OFFSET_M = 1.5;
/** Kerucut parkir berjajar tiga di tepi trotoar. */
const CONES_EVERY_M = 60;
const CONES_CHANCE = 0.3;
const CONE_OFFSET_M = 0.5;
const CONE_ROW_M = 1.4;
const CONE_SPACING_M = 1;
const LAMP_SPACING_M = 8;
const PLANT_SPACING_M = 2.5;
const PARK_M2_PER_TREE = 110;
const MAX_TREES_PER_PARK = 160;
const GREEN = new Set(['trunk', 'primary', 'secondary', 'tertiary']);

type Gaps = readonly [wallM: number, roadM: number];

export interface PropWorld extends OpenLand {
  data: OsmData;
  graph: RoadGraph;
  parks: readonly FlatArea[];
  /** Tiang lampu merah, yang dipasang lebih dulu. */
  poles: readonly Point[];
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

/** Memasang benda hanya kalau letaknya sah dan cukup jauh dari benda lain. */
class PropPlacer {
  private readonly out: ChunkMeshes;
  private readonly isFree: FreeSpot;
  private readonly all = new Spacing();
  private readonly lights = new Spacing();

  constructor(out: ChunkMeshes, isFree: FreeSpot, poles: readonly Point[]) {
    this.out = out;
    this.isFree = isFree;
    for (const pole of poles) for (const spacing of [this.all, this.lights]) spacing.add(pole);
  }

  lamp(p: Point, yaw: number): void {
    if (!this.lights.isApart(p, LAMP_SPACING_M) || !this.isFree(p, 0.4, LAMP_OFFSET_M - 0.2)) return;
    this.put('streetLamp', p, yaw, 1);
    this.lights.add(p);
  }

  plant(kind: 'tree' | 'palm', p: Point, yaw: number, scale: number, [wallGap, roadGap]: Gaps): void {
    if (this.all.isApart(p, PLANT_SPACING_M) && this.isFree(p, wallGap, roadGap))
      this.put(kind, p, yaw, scale);
  }

  cone(p: Point): void {
    if (this.all.isApart(p, CONE_SPACING_M) && this.isFree(p, 0.4, CONE_OFFSET_M - 0.2))
      this.put('cone', p, 0, 1);
  }

  private put(kind: PropKind, p: Point, yaw: number, scale: number): void {
    this.out.addProp(kind, p, yaw, scale);
    this.all.add(p);
  }
}

function addRoadside(edge: RoadEdge, placer: PropPlacer): void {
  if (!hasSidewalk(edge.cls)) return;
  alongRoad(edge, LAMP_EVERY_M, LAMP_OFFSET_M, (p, yaw) => placer.lamp(p, yaw));
  if (!GREEN.has(edge.cls)) return;
  const kind = edge.cls === 'trunk' || edge.cls === 'primary' ? 'palm' : 'tree';
  alongRoad(edge, TREE_EVERY_M, TREE_OFFSET_M, (p, yaw, n) => {
    const random = hash01(edge.wayId, n);
    if (random < 0.75) placer.plant(kind, p, yaw + random * 6, 0.8 + random * 0.5, [1.6, 1.2]);
  });
  alongRoad(edge, CONES_EVERY_M, CONE_OFFSET_M, (p, yaw, n) => {
    if (hash01(edge.wayId, n + 499) > CONES_CHANCE) return;
    for (const along of [-CONE_ROW_M, 0, CONE_ROW_M])
      placer.cone([p[0] - Math.sin(yaw) * along, p[1] + Math.cos(yaw) * along]);
  });
}

function addParkTrees({ rings, rect }: FlatArea, salt: number, placer: PropPlacer): void {
  const area = Math.abs(signedArea(rings[0]!));
  const width = rect.maxX - rect.minX;
  const height = rect.maxY - rect.minY;
  const wanted = Math.min(MAX_TREES_PER_PARK, area / PARK_M2_PER_TREE);
  // Titik acak disebar di kotak pembungkus, jadi jumlahnya dinaikkan sebesar porsi kotak yang kosong.
  for (let i = 0; i < (wanted * width * height) / area; i++) {
    const p: Point = [rect.minX + hash01(i, salt) * width, rect.minY + hash01(i, salt + 7919) * height];
    if (insideRings(p, rings)) placer.plant('tree', p, i, 0.8 + hash01(i, 3) * 0.6, [1.8, 1.5]);
  }
}

export function addProps(out: ChunkMeshes, world: PropWorld): void {
  const placer = new PropPlacer(out, freeSpotCheck(world), world.poles);
  for (const element of world.data.elements) {
    const p = element.tags?.natural === 'tree' ? centerOf(element) : null;
    if (p) placer.plant('tree', p, element.id % 6, 1, [0.5, 0.5]);
  }
  for (const edge of world.graph.edges) addRoadside(edge, placer);
  world.parks.forEach((park, i) => {
    addParkTrees(park, i, placer);
  });
}
