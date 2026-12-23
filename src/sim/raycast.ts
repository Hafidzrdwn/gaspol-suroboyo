import type { SegmentGrid } from './collide';

/** Bagian garis a-b (0 sampai 1) sebelum terhalang dinding. Garisnya maksimal sekitar 30 m. */
export function clearShare(grid: SegmentGrid, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  let share = 1;
  grid.forEachNear((ax + bx) / 2, (ay + by) / 2, (wall) => {
    const ex = wall.bx - wall.ax;
    const ey = wall.by - wall.ay;
    const cross = dx * ey - dy * ex;
    if (Math.abs(cross) < 1e-9) return;
    const t = ((wall.ax - ax) * ey - (wall.ay - ay) * ex) / cross;
    const u = ((wall.ax - ax) * dy - (wall.ay - ay) * dx) / cross;
    if (t >= 0 && u >= 0 && u <= 1) share = Math.min(share, t);
  });
  return share;
}
