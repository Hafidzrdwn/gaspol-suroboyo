import type { Building } from './buildings';
import { distance, lerpPoint } from './geometry';
import type { Point, Rect } from './project';

export type Wall = readonly [a: Point, b: Point];

const FENCE_PIECE_M = 60;

export const buildingWalls = (buildings: readonly Pick<Building, 'rings'>[]): Wall[] =>
  buildings.flatMap(({ rings }) =>
    rings.flatMap((ring) => ring.map((a, i): Wall => [a, ring[(i + 1) % ring.length]!])),
  );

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
