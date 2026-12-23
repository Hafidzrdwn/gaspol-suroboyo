import type { VehicleSpec, VehicleState } from './types';

export interface Segment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

export type ImpactSide = 'front' | 'flank' | 'rear';

export interface Impact {
  speed: number;
  side: ImpactSide;
}

const CELL_M = 16;
const RESTITUTION = 0.18;
const WALL_FRICTION = 0.12;
const HEAD_ON_COS = Math.SQRT1_2;
const key = (cx: number, cy: number) => cx * 73856093 + cy;

export class SegmentGrid {
  private readonly cells = new Map<number, Segment[]>();

  constructor(segments: readonly Segment[]) {
    for (const seg of segments) this.insert(seg);
  }

  private insert(seg: Segment): void {
    const x0 = Math.floor(Math.min(seg.ax, seg.bx) / CELL_M);
    const x1 = Math.floor(Math.max(seg.ax, seg.bx) / CELL_M);
    const y0 = Math.floor(Math.min(seg.ay, seg.by) / CELL_M);
    const y1 = Math.floor(Math.max(seg.ay, seg.by) / CELL_M);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const bucket = this.cells.get(key(cx, cy));
        if (bucket) bucket.push(seg);
        else this.cells.set(key(cx, cy), [seg]);
      }
    }
  }

  forEachNear(x: number, y: number, visit: (seg: Segment) => void): void {
    const cx = Math.floor(x / CELL_M);
    const cy = Math.floor(y / CELL_M);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) this.cells.get(key(cx + i, cy + j))?.forEach(visit);
    }
  }
}

export const createImpact = (): Impact => ({ speed: 0, side: 'front' });

/** Mendorong kendaraan keluar dari dinding dan menulis tumbukan terkeras langkah ini ke `impact`. */
export function resolveWalls(spec: VehicleSpec, s: VehicleState, grid: SegmentGrid, impact: Impact): void {
  impact.speed = 0;
  for (const [forward, radius] of spec.hull) {
    const cx = s.x + Math.cos(s.yaw) * forward;
    const cy = s.y + Math.sin(s.yaw) * forward;
    grid.forEachNear(cx, cy, (seg) => {
      pushOut(s, seg, s.x + Math.cos(s.yaw) * forward, s.y + Math.sin(s.yaw) * forward, radius, impact);
    });
  }
}

function impactSide(towardWall: number): ImpactSide {
  if (towardWall > HEAD_ON_COS) return 'front';
  return towardWall < -HEAD_ON_COS ? 'rear' : 'flank';
}

function pushOut(
  s: VehicleState,
  seg: Segment,
  cx: number,
  cy: number,
  radius: number,
  impact: Impact,
): void {
  const ex = seg.bx - seg.ax;
  const ey = seg.by - seg.ay;
  const t = Math.min(1, Math.max(0, ((cx - seg.ax) * ex + (cy - seg.ay) * ey) / (ex * ex + ey * ey || 1)));
  const dx = cx - (seg.ax + ex * t);
  const dy = cy - (seg.ay + ey * t);
  const dist = Math.hypot(dx, dy);
  if (dist >= radius || dist < 1e-6) return;
  const nx = dx / dist;
  const ny = dy / dist;
  s.x += nx * (radius - dist);
  s.y += ny * (radius - dist);
  const cos = Math.cos(s.yaw);
  const sin = Math.sin(s.yaw);
  let vx = s.speed * cos - s.slip * sin;
  let vy = s.speed * sin + s.slip * cos;
  const into = vx * nx + vy * ny;
  if (into >= 0) return;
  const along = 1 - WALL_FRICTION * Math.min(1, -into / 5);
  vx = (vx - into * nx) * along - RESTITUTION * into * nx;
  vy = (vy - into * ny) * along - RESTITUTION * into * ny;
  s.speed = vx * cos + vy * sin;
  s.slip = -vx * sin + vy * cos;
  if (-into <= impact.speed) return;
  impact.speed = -into;
  impact.side = impactSide(-(nx * cos + ny * sin));
}
