import type { Basin } from '../sim/basin';
import type { SegmentGrid } from '../sim/collide';
import type { RoadHit, RoadIndex } from './roadIndex';

export interface Pose {
  x: number;
  y: number;
  yaw: number;
}

const CLEAR_OF_WALL_M = 1.1;

function nearWall(grid: SegmentGrid, x: number, y: number): boolean {
  let blocked = false;
  grid.forEachNear(x, y, ({ ax, ay, bx, by }) => {
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(x - ax - dx * t, y - ay - dy * t) < CLEAR_OF_WALL_M) blocked = true;
  });
  return blocked;
}

/** Lajur kiri jalan terdekat, searah jalan satu arah atau mengikuti arah hadap terakhir. */
export function poseOnRoad({ road, x, y, yaw }: RoadHit, facing: number, grid: SegmentGrid): Pose {
  const turned = !road.oneway && Math.cos(facing - yaw) < 0;
  const heading = turned ? yaw + Math.PI : yaw;
  const laneOffset = road.oneway ? (road.width - road.width / road.lanes) / 2 : road.width / 4;
  const [left, up] = [x - Math.sin(heading) * laneOffset, y + Math.cos(heading) * laneOffset];
  // Beberapa tapak gedung menjorok ke jalan, jadi sumbu jalan dipakai sebagai cadangan.
  return nearWall(grid, left, up) ? { x, y, yaw: heading } : { x: left, y: up, yaw: heading };
}

/** Jalan di darat yang terdekat dari tempat tercebur. Jembatan dilewati. */
export function poseOnShore(
  { roads, walls, river }: { roads: RoadIndex; walls: SegmentGrid; river: Basin },
  { x, y, yaw }: Pose,
): Pose | null {
  const hit = roads.nearest(x, y, (road, atX, atY) => !road.bridge && !river.holds(atX, atY));
  return hit && poseOnRoad(hit, yaw, walls);
}
