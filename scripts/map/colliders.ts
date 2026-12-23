import type { Building } from './buildings';
import { type ChunkMeshes, QUAD_INDEX, type Vec3 } from './chunkMeshes';
import { distance, lerpPoint } from './geometry';
import type { RoadIndex } from './junctions';
import { LEVEL_M, TINT } from './palette';
import type { Point, Rect } from './project';
import { offsetLine } from './roadMesh';
import type { RoadGraph } from './roads';
import { type FlatArea, isInAny } from './water';

export type Wall = readonly [a: Point, b: Point];

const SAMPLE_M = 1;
const RAIL_OFFSET_M = 0.5;
const SHORE_CLEARANCE_M = 0.6;
const RAIL_CLEARANCE_M = 0.3;
const RAIL_OVERLAP_M = 1.5;
const FENCE_PIECE_M = 60;
const BARRIER = { height: 1, halfThickness: 0.12 } as const;

export const buildingWalls = (buildings: readonly Building[]): Wall[] =>
  buildings.flatMap(({ rings }) =>
    rings.flatMap((ring) => ring.map((a, i): Wall => [a, ring[(i + 1) % ring.length]!])),
  );

/** Bagian ruas a-b yang lolos syarat, dicek tiap satu meter lalu disambung lagi. */
function keepParts(a: Point, b: Point, accept: (middle: Point) => boolean): Wall[] {
  const steps = Math.max(1, Math.ceil(distance(a, b) / SAMPLE_M));
  const walls: Wall[] = [];
  let start = -1;
  for (let i = 0; i <= steps; i++) {
    const keep = i < steps && accept(lerpPoint(a, b, (i + 0.5) / steps));
    if (keep && start < 0) start = i;
    if (!keep && start >= 0) {
      walls.push([lerpPoint(a, b, start / steps), lerpPoint(a, b, i / steps)]);
      start = -1;
    }
  }
  return walls;
}

/** Tepi air, kecuali di tempat jalan melintas. */
export const shoreWalls = (water: readonly FlatArea[], roads: RoadIndex): Wall[] =>
  water
    .flatMap(({ rings }) => rings)
    .flatMap((ring) =>
      ring.flatMap((a, i) =>
        keepParts(a, ring[(i + 1) % ring.length]!, (p) => roads.clearance(p, 10) >= SHORE_CLEARANCE_M),
      ),
    );

/** Pagar di kedua sisi jalan yang berada di atas air, dengan atau tanpa tag jembatan. */
export function bridgeRails(graph: RoadGraph, water: readonly FlatArea[], roads: RoadIndex): Wall[] {
  const overWater = (p: Point) =>
    [0, RAIL_OVERLAP_M, -RAIL_OVERLAP_M].some((shift) =>
      [0, 1].some((axis) => isInAny(axis === 0 ? [p[0] + shift, p[1]] : [p[0], p[1] + shift], water)),
    );
  return graph.edges.flatMap((edge) =>
    [1, -1].flatMap((side) => {
      const line = offsetLine(edge.points, side * (edge.width / 2 + RAIL_OFFSET_M));
      return line
        .slice(1)
        .flatMap((b, i) =>
          keepParts(line[i]!, b, (p) => roads.clearance(p, 10) >= RAIL_CLEARANCE_M && overWater(p)),
        );
    }),
  );
}

export type Side = 'south' | 'west' | 'north' | 'east';

export function fenceWalls(bounds: Rect, side: Side): Wall[] {
  const { minX, minY, maxX, maxY } = bounds;
  const ends: Record<Side, Wall> = {
    south: [
      [minX, minY],
      [maxX, minY],
    ],
    north: [
      [maxX, maxY],
      [minX, maxY],
    ],
    west: [
      [minX, maxY],
      [minX, minY],
    ],
    east: [
      [maxX, minY],
      [maxX, maxY],
    ],
  };
  const [a, b] = ends[side];
  const pieces = Math.ceil(distance(a, b) / FENCE_PIECE_M);
  return Array.from(
    { length: pieces },
    (_, i): Wall => [lerpPoint(a, b, i / pieces), lerpPoint(a, b, (i + 1) / pieces)],
  );
}

/** Pagar rendah yang terlihat, supaya dinding batas tidak terasa seperti dinding gaib. */
export function addBarrier(out: ChunkMeshes, [a, b]: Wall): void {
  const length = distance(a, b);
  if (length < 0.05) return;
  const n: Point = [(b[1] - a[1]) / length, -(b[0] - a[0]) / length];
  const at = ([x, y]: Point, side: number, z: number): Vec3 => [
    x + n[0] * BARRIER.halfThickness * side,
    y + n[1] * BARRIER.halfThickness * side,
    z,
  ];
  const { height } = BARRIER;
  const low = LEVEL_M.ground;
  const base = { index: QUAD_INDEX, tint: TINT.sidewalk };
  const faces = [
    { vertices: [at(a, 1, low), at(b, 1, low), at(b, 1, height), at(a, 1, height)], normal: [n[0], n[1], 0] },
    {
      vertices: [at(b, -1, low), at(a, -1, low), at(a, -1, height), at(b, -1, height)],
      normal: [-n[0], -n[1], 0],
    },
    {
      vertices: [at(a, 1, height), at(b, 1, height), at(b, -1, height), at(a, -1, height)],
      normal: [0, 0, 1],
    },
  ] as const;
  // Lapisan atap tidak punya jendela, jadi pagar tidak ikut menyala di malam hari.
  for (const face of faces) out.addFace(lerpPoint(a, b, 0.5), { layer: 'roof', ...base, ...face });
}
