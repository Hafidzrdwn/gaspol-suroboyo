import type { SolidKind } from './solidRules';
import type { VehicleSpec, VehicleState } from './types';

export interface Segment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

export type ImpactSide = 'front' | 'flank' | 'rear';

/** Yang menahan kendaraan. `null` untuk benda yang roboh, karena sudah dicatat tersendiri. */
export type Struck = 'wall' | { kind: SolidKind; form: number } | null;

export interface Impact {
  speed: number;
  side: ImpactSide;
  /** Titik kena dari tengah kendaraan: ke depan dan ke kiri, dalam meter. */
  aheadM: number;
  leftM: number;
  struck: Struck;
}

const CELL_M = 16;
const RESTITUTION = 0.18;
const WALL_FRICTION = 0.12;
const HEAD_ON_COS = Math.SQRT1_2;
export const cellKey = (cx: number, cy: number) => cx * 73856093 + cy;

export class SegmentGrid {
  private readonly cells = new Map<number, Segment[]>();

  constructor(segments: readonly Segment[]) {
    for (const seg of segments) this.insert(seg);
  }

  insert(seg: Segment): void {
    const x0 = Math.floor(Math.min(seg.ax, seg.bx) / CELL_M);
    const x1 = Math.floor(Math.max(seg.ax, seg.bx) / CELL_M);
    const y0 = Math.floor(Math.min(seg.ay, seg.by) / CELL_M);
    const y1 = Math.floor(Math.max(seg.ay, seg.by) / CELL_M);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const bucket = this.cells.get(cellKey(cx, cy));
        if (bucket) bucket.push(seg);
        else this.cells.set(cellKey(cx, cy), [seg]);
      }
    }
  }

  forEachNear(x: number, y: number, visit: (seg: Segment) => void): void {
    const cx = Math.floor(x / CELL_M);
    const cy = Math.floor(y / CELL_M);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) this.cells.get(cellKey(cx + i, cy + j))?.forEach(visit);
    }
  }
}

export const createImpact = (): Impact => ({ speed: 0, side: 'front', aheadM: 0, leftM: 0, struck: null });

/** Mendorong kendaraan keluar dari dinding dan menulis tumbukan terkeras langkah ini ke `impact`. */
export function resolveWalls(spec: VehicleSpec, s: VehicleState, grid: SegmentGrid, impact: Impact): void {
  impact.speed = 0;
  for (const [forward, radius] of spec.hull) {
    const cx = s.x + Math.cos(s.yaw) * forward;
    const cy = s.y + Math.sin(s.yaw) * forward;
    grid.forEachNear(cx, cy, (seg) => {
      pushOut(s, seg, forward, radius, impact);
    });
  }
}

export function impactSideOf(towardWall: number): ImpactSide {
  if (towardWall > HEAD_ON_COS) return 'front';
  return towardWall < -HEAD_ON_COS ? 'rear' : 'flank';
}

function pushOut(s: VehicleState, seg: Segment, forward: number, radius: number, impact: Impact): void {
  const cx = s.x + Math.cos(s.yaw) * forward;
  const cy = s.y + Math.sin(s.yaw) * forward;
  const ex = seg.bx - seg.ax;
  const ey = seg.by - seg.ay;
  const t = Math.min(1, Math.max(0, ((cx - seg.ax) * ex + (cy - seg.ay) * ey) / (ex * ex + ey * ey || 1)));
  const dx = cx - (seg.ax + ex * t);
  const dy = cy - (seg.ay + ey * t);
  const dist = Math.hypot(dx, dy);
  if (dist >= radius || dist < 1e-6) return;
  const [nx, ny] = [dx / dist, dy / dist];
  if (bounceOff(s, nx, ny, radius - dist, impact)) markContact(s, forward, radius, nx, ny, impact);
}

/** Mencatat titik di tepi lingkaran badan yang menghadap ke benda, berlawanan dengan `n`. */
export function markContact(
  { yaw }: VehicleState,
  forward: number,
  radius: number,
  nx: number,
  ny: number,
  impact: Impact,
): void {
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
  impact.aheadM = forward - radius * (nx * cos + ny * sin);
  impact.leftM = radius * (nx * sin - ny * cos);
}

/** Mendorong keluar sejauh `overlap` ke arah `n`, lalu memantulkan. Benar kalau ini tumbukan terkeras. */
export function bounceOff(s: VehicleState, nx: number, ny: number, overlap: number, impact: Impact): boolean {
  s.x += nx * overlap;
  s.y += ny * overlap;
  const cos = Math.cos(s.yaw);
  const sin = Math.sin(s.yaw);
  let vx = s.speed * cos - s.slip * sin;
  let vy = s.speed * sin + s.slip * cos;
  const into = vx * nx + vy * ny;
  if (into >= 0) return false;
  const along = 1 - WALL_FRICTION * Math.min(1, -into / 5);
  vx = (vx - into * nx) * along - RESTITUTION * into * nx;
  vy = (vy - into * ny) * along - RESTITUTION * into * ny;
  s.speed = vx * cos + vy * sin;
  s.slip = -vx * sin + vy * cos;
  if (-into <= impact.speed) return false;
  impact.speed = -into;
  impact.struck = 'wall';
  impact.side = impactSideOf(-(nx * cos + ny * sin));
  return true;
}

/** Kecepatan mendekat ke arah berlawanan `n`, 0 kalau sedang menjauh. */
export const approachSpeed = (s: VehicleState, nx: number, ny: number) => {
  const [cos, sin] = [Math.cos(s.yaw), Math.sin(s.yaw)];
  return Math.max(0, -(s.speed * (cos * nx + sin * ny) + s.slip * (cos * ny - sin * nx)));
};

/** Laju yang hilang, dan kerasnya benturan di badan kendaraan, dalam m/s. */
interface Blow {
  lost: number;
  felt: number;
}

/** Kendaraan terus melaju, tapi kehilangan tenaga yang dipakai merobohkan. Benar kalau ini tumbukan terkeras. */
export function slowDown(
  s: VehicleState,
  nx: number,
  ny: number,
  { lost, felt }: Blow,
  impact: Impact,
): boolean {
  const [cos, sin] = [Math.cos(s.yaw), Math.sin(s.yaw)];
  const ahead = nx * cos + ny * sin;
  s.speed += lost * ahead;
  s.slip += lost * (ny * cos - nx * sin);
  if (felt <= impact.speed) return false;
  impact.speed = felt;
  impact.struck = null;
  impact.side = impactSideOf(-ahead);
  return true;
}
