import type { Building } from './buildings';
import { type ChunkMeshes, QUAD_INDEX, type Vec3 } from './chunkMeshes';
import { distance, hash01, lerpPoint, rectOf, triangulate } from './geometry';
import type { RoadIndex } from './junctions';
import { LEVEL_M, pick, TINT } from './palette';
import type { Point } from './project';

const TOWER_FROM_M = 15;
const TOWER_AREA_M2 = 600;
const GABLE_MAX_AREA_M2 = 200;
const GABLE_SHARE = 0.65;
const GABLE_SLOPE = 0.55;
const CANOPY_SHARE = 0.12;
const CANOPY = { height: 2.9, drop: 0.45, depth: 1.1, maxWall: 14, minWall: 3 } as const;
const DM_PER_M = 10;
const SEED_MAX = 65535;

const anchorOf = ({ rings }: Building): Point => {
  const { minX, minY, maxX, maxY } = rectOf(rings[0]!);
  return [(minX + maxX) / 2, (minY + maxY) / 2];
};

function outward(a: Point, b: Point): Vec3 {
  const length = distance(a, b) || 1;
  return [(b[1] - a[1]) / length, -(b[0] - a[0]) / length, 0];
}

function addWalls(out: ChunkMeshes, building: Building, tint: number): void {
  const anchor = anchorOf(building);
  const seed = Math.floor(hash01(building.seed, 3) * SEED_MAX);
  for (const ring of building.rings) {
    let along = 0;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]!;
      const next = along + distance(a, b) * DM_PER_M;
      const vertices: Vec3[] = [
        [...a, LEVEL_M.ground],
        [...b, LEVEL_M.ground],
        [...b, building.height],
        [...a, building.height],
      ];
      const facade = { along: [along, next, next, along].map((dm) => Math.min(SEED_MAX, dm)), seed };
      out.addFace(anchor, {
        layer: 'building',
        vertices,
        index: QUAD_INDEX,
        normal: outward(a, b),
        tint,
        facade,
      });
      along = next;
    });
  }
}

/** Atap pelana di atas tapak segi empat, dengan bubungan sejajar sisi panjang. */
function addGableRoof(out: ChunkMeshes, building: Building, roofTint: number, wallTint: number): void {
  const ring = building.rings[0]!;
  const longFirst = distance(ring[0]!, ring[1]!) >= distance(ring[1]!, ring[2]!);
  const [a, b, c, d] = (longFirst ? ring : [...ring.slice(1), ring[0]!]) as [Point, Point, Point, Point];
  const rise = (distance(b, c) / 2) * GABLE_SLOPE;
  const top = building.height + rise;
  const ridgeStart: Vec3 = [...lerpPoint(a, d, 0.5), top];
  const ridgeEnd: Vec3 = [...lerpPoint(b, c, 0.5), top];
  const eave = (p: Point): Vec3 => [...p, building.height];
  const anchor = anchorOf(building);
  const flat = Math.hypot(1, GABLE_SLOPE);
  const slope = (p: Point, q: Point): Vec3 => {
    const [x, y] = outward(p, q);
    return [(x * GABLE_SLOPE) / flat, (y * GABLE_SLOPE) / flat, 1 / flat];
  };
  const addSide = (vertices: Vec3[], normal: Vec3) =>
    out.addFace(anchor, { layer: 'roof', vertices, index: QUAD_INDEX, normal, tint: roofTint });
  addSide([eave(a), eave(b), ridgeEnd, ridgeStart], slope(a, b));
  addSide([eave(c), eave(d), ridgeStart, ridgeEnd], slope(c, d));
  const addEnd = (vertices: Vec3[], normal: Vec3) =>
    out.addFace(anchor, { layer: 'building', vertices, index: [0, 1, 2], normal, tint: wallTint });
  addEnd([eave(b), eave(c), ridgeEnd], outward(b, c));
  addEnd([eave(d), eave(a), ridgeStart], outward(d, a));
}

/** Kanopi warna di dinding yang paling dekat ke jalan. */
function addCanopy(out: ChunkMeshes, building: Building, roads: RoadIndex): void {
  const ring = building.rings[0]!;
  const walls = ring
    .map((a, i) => ({ a, b: ring[(i + 1) % ring.length]! }))
    .filter(({ a, b }) => distance(a, b) >= CANOPY.minWall && distance(a, b) <= CANOPY.maxWall)
    .map((wall) => ({ ...wall, gap: roads.clearance(lerpPoint(wall.a, wall.b, 0.5)) }))
    .sort((p, q) => p.gap - q.gap);
  const front = walls[0];
  if (!front || front.gap > 12 || front.gap < CANOPY.depth) return;
  const { a, b } = front;
  const [nx, ny] = outward(a, b);
  const out3 = ([x, y]: Point, z: number): Vec3 => [x + nx * CANOPY.depth, y + ny * CANOPY.depth, z];
  const low = CANOPY.height - CANOPY.drop;
  const vertices = [
    out3(a, low),
    out3(b, low),
    [...b, CANOPY.height] as const,
    [...a, CANOPY.height] as const,
  ];
  const tint = pick(TINT.accents, hash01(building.seed, 5));
  const normal: Vec3 = [nx * 0.38, ny * 0.38, 0.92];
  out.addFace(anchorOf(building), {
    layer: 'roof',
    vertices,
    index: [...QUAD_INDEX, 2, 1, 0, 3, 2, 0],
    normal,
    tint,
  });
}

export function addBuilding(out: ChunkMeshes, building: Building, roads: RoadIndex): void {
  const isTower = building.height >= TOWER_FROM_M || building.area > TOWER_AREA_M2;
  const wallTint = pick(isTower ? TINT.towerWalls : TINT.houseWalls, hash01(building.seed, 2));
  const roofTint = isTower ? TINT.towerWalls[1] : pick(TINT.roofs, hash01(building.seed, 4));
  addWalls(out, building, wallTint);
  const canBeGable = building.rings.length === 1 && building.rings[0]!.length === 4;
  if (canBeGable && building.area < GABLE_MAX_AREA_M2 && hash01(building.seed, 6) < GABLE_SHARE) {
    addGableRoof(out, building, roofTint, wallTint);
  } else {
    const points = building.rings.flat();
    out.addFlat(anchorOf(building), 'roof', points, triangulate(building.rings), building.height, roofTint);
  }
  if (!isTower && hash01(building.seed, 7) < CANOPY_SHARE) addCanopy(out, building, roads);
}
