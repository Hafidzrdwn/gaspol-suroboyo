import type { RoadClass } from '../../src/world/mapFormat';
import type { ChunkMeshes } from './chunkMeshes';
import { Spacing } from './freeSpot';
import { hash01 } from './geometry';
import { edgeLength, type RoadIndex } from './junctions';
import type { Point } from './project';
import { beside, frameAlong } from './roadLine';
import { toneOf } from './roadSurface';
import type { RoadEdge, RoadGraph } from './roads';

const GANG: ReadonlySet<RoadClass> = new Set(['residential', 'living_street']);
const HUMP = {
  clearOfEndM: 14,
  everyM: 44,
  chance: 0.5,
  apartM: 40,
  halfLengthM: 0.45,
  maxRoadM: 7,
} as const;
/** Usia aspal dari `toneOf`: 0 baru, 7 paling tua. */
const HOLE = { minTone: 4, clearOfEndM: 15, everyM: 31, chance: 0.34, apartM: 28 } as const;
const PATCH = { minTone: 2, clearOfEndM: 12, everyM: 37, chance: 0.3, apartM: 9 } as const;
/** Jarak jejak ban dari tengah lajur. */
const WHEEL_ASIDE_M = 0.74;

type Visit = (along: number, random: (salt: number) => number) => void;

/** Mengunjungi titik berjarak `everyM` di satu ruas, digeser acak, jauh dari kedua ujungnya. */
function eachSpot(
  edge: RoadEdge,
  salt: number,
  { clearOfEndM, everyM, chance }: { clearOfEndM: number; everyM: number; chance: number },
  visit: Visit,
): void {
  const length = edgeLength(edge);
  for (let n = 0; ; n++) {
    const random = (extra: number) => hash01(edge.wayId + edge.from + n * 131, salt + extra);
    const along = clearOfEndM + (n + 0.7 * random(0)) * everyM;
    if (along > length - clearOfEndM) return;
    if (random(1) < chance) visit(along, random);
  }
}

class RoughRoadPlacer {
  private readonly out: ChunkMeshes;
  private readonly roads: RoadIndex;
  private readonly humps = new Spacing();
  private readonly all = new Spacing();

  constructor(out: ChunkMeshes, roads: RoadIndex) {
    this.out = out;
    this.roads = roads;
  }

  addHumps(edge: RoadEdge): void {
    if (!GANG.has(edge.cls) || edge.width > HUMP.maxRoadM) return;
    eachSpot(edge, 300, HUMP, (along) => {
      const { at, heading } = frameAlong(edge.points, along);
      if (!this.humps.isApart(at, HUMP.apartM) || this.roads.crosses(at, heading, edge)) return;
      this.humps.add(at);
      this.put(edge, at, heading, 'speedBump', HUMP.halfLengthM, edge.width / 2);
    });
  }

  /** Lubang ada di satu jejak ban saja, jadi selalu bisa dihindari di lajur yang sama atau sebelahnya. */
  addHoles(edge: RoadEdge): void {
    if (edge.surface !== 'asphalt' || edge.cls === 'service') return;
    const tone = toneOf(edge);
    if (tone >= HOLE.minTone)
      eachSpot(edge, 320, HOLE, (along, random) => {
        const size = 0.34 + 0.2 * random(2);
        this.inTrack(edge, along, random, 'pothole', size * (1 + 0.5 * random(3)), size, HOLE.apartM);
      });
    if (tone >= PATCH.minTone)
      eachSpot(edge, 340, PATCH, (along, random) => {
        this.inTrack(edge, along, random, 'patch', 0.8 + random(2), 0.5 + 0.35 * random(3), PATCH.apartM);
      });
  }

  private inTrack(
    edge: RoadEdge,
    along: number,
    random: (salt: number) => number,
    kind: 'pothole' | 'patch',
    halfLength: number,
    halfWidth: number,
    apartM: number,
  ): void {
    const frame = frameAlong(edge.points, along);
    const lane = edge.width / edge.lanes;
    const wheel = random(4) < 0.5 ? -1 : 1;
    const left = -edge.width / 2 + (Math.floor(random(5) * edge.lanes) + 0.5) * lane + wheel * WHEEL_ASIDE_M;
    if (Math.abs(left) + halfWidth > edge.width / 2) return;
    const at = beside(frame, 0, left);
    if (!this.all.isApart(at, apartM) || this.roads.crosses(at, frame.heading, edge)) return;
    this.put(edge, at, frame.heading, kind, halfLength, halfWidth);
  }

  private put(
    { bridge }: RoadEdge,
    at: Point,
    yaw: number,
    kind: Parameters<ChunkMeshes['addBump']>[0]['kind'],
    halfLengthM: number,
    halfWidthM: number,
  ): void {
    if (bridge) return;
    this.all.add(at);
    this.out.addBump({ kind, x: at[0], y: at[1], yaw, halfLengthM, halfWidthM });
  }
}

/** Polisi tidur di gang, lubang dan tambalan amblas di aspal tua. */
export function addRoughRoad(out: ChunkMeshes, graph: RoadGraph, roads: RoadIndex): void {
  const placer = new RoughRoadPlacer(out, roads);
  for (const edge of graph.edges) placer.addHumps(edge);
  for (const edge of graph.edges) placer.addHoles(edge);
}
