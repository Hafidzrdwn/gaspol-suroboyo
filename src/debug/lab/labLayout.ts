import type { DriveWorld } from '../../game/driveSession';
import { type Segment, SegmentGrid } from '../../sim/collide';

export interface Zone {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const LAB_HALF_M = 150;
export const ROAD_WIDTH_M = 10;
export const STRAIGHT = { y: -125, fromX: -140, toX: 110 } as const;
export const BEND = { x: 110, y: -100, radius: 25 } as const;
export const NORTH_END_Y = 110;
export const PAVING: Zone = { minX: -140, minY: -60, maxX: -80, maxY: 60 };
export const DIRT: Zone = { minX: -60, minY: 60, maxX: 60, maxY: 135 };
export const CONE_SPACING_M = 14;
export const CONES: ReadonlyArray<readonly [x: number, y: number]> = Array.from({ length: 10 }, (_, i) => [
  -60 + i * CONE_SPACING_M,
  -20,
]);
export const BUILDINGS: readonly Zone[] = [
  { minX: 70, minY: 20, maxX: 95, maxY: 45 },
  { minX: -30, minY: 15, maxX: -5, maxY: 20 },
  { minX: -30, minY: 23.5, maxX: -5, maxY: 28.5 },
];
const FENCE: Zone = { minX: -LAB_HALF_M, minY: -LAB_HALF_M, maxX: LAB_HALF_M, maxY: LAB_HALF_M };

const wallsOf = ({ minX, minY, maxX, maxY }: Zone): Segment[] => [
  { ax: minX, ay: minY, bx: maxX, by: minY },
  { ax: maxX, ay: minY, bx: maxX, by: maxY },
  { ax: maxX, ay: maxY, bx: minX, by: maxY },
  { ax: minX, ay: maxY, bx: minX, by: minY },
];
const contains = (zone: Zone, x: number, y: number) =>
  x > zone.minX && x < zone.maxX && y > zone.minY && y < zone.maxY;

const START = { x: STRAIGHT.fromX + 8, y: STRAIGHT.y + ROAD_WIDTH_M / 4, yaw: 0 };

export const labWorld: DriveWorld = {
  grid: new SegmentGrid([FENCE, ...BUILDINGS].flatMap(wallsOf)),
  start: START,
  recover: () => START,
  surfaceAt(x, y) {
    if (contains(PAVING, x, y)) return 'paving';
    return contains(DIRT, x, y) ? 'dirt' : 'asphalt';
  },
};
