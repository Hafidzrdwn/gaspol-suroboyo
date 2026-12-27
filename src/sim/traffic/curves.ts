import { type Arc, type Exit, laneLeft } from './arc';
import { type Axis, createAxis, gapTo, type Spot, spotOn } from './axis';
import { axisAcross, laneAfter } from './exits';

/** Lintasan satu lajur di dalam persimpangan. */
export interface Curve {
  axis: Axis;
  /** Hasil `sharedUntil` yang sudah pernah dihitung. */
  shared: Map<Curve, number>;
}

const SAMPLE_M = 1.5;
/** Persimpangan selebar ini dilewati mengikuti jalannya, bukan memotong lurus. */
const FOLLOW_OVER_M = 18;
const SMOOTH_PASSES = 6;
const SPARE_ROAD_M = 1;
const ROUND = 0.55;
const LOOSE = 0.4;
/** Jarak antar garis tengah yang masih aman untuk dua mobil. */
const CLEAR_M = 1.9;

interface Ray extends Spot {
  dx: number;
  dy: number;
}

const rayAt = ({ x, y }: Spot, heading: number): Ray => ({
  x,
  y,
  dx: Math.cos(heading),
  dy: Math.sin(heading),
});
const onRay = ({ x, y, dx, dy }: Ray, ahead: number): Spot => ({ x: x + dx * ahead, y: y + dy * ahead });

function bezier(points: number[], p: readonly [Spot, Spot, Spot, Spot]): void {
  const spanM = Math.hypot(p[3].x - p[0].x, p[3].y - p[0].y);
  const steps = Math.max(4, Math.ceil((spanM * 1.2) / SAMPLE_M));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const w = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3] as const;
    const sum = (of: 'x' | 'y') => p.reduce((total, point, n) => total + point[of] * w[n]!, 0);
    points.push(sum('x'), sum('y'));
  }
}

/** Lurus dulu, lalu menikung selebar mungkin sampai searah jalan tujuan. */
function roundCorner(from: Ray, to: Ray): number[] {
  const [gapX, gapY] = [to.x - from.x, to.y - from.y];
  const cross = from.dx * to.dy - from.dy * to.dx;
  const before = (gapX * to.dy - gapY * to.dx) / cross;
  const after = (from.dx * gapY - from.dy * gapX) / cross;
  const points: number[] = [];
  if (Math.abs(cross) < 0.2 || before < 0.5 || after < 0.5) {
    const reach = LOOSE * Math.hypot(gapX, gapY);
    bezier(points, [from, onRay(from, reach), onRay(to, -reach), to]);
    return points;
  }
  const bend = Math.min(before, after);
  const [enter, leave] = [onRay(from, before - bend), onRay(to, bend - after)];
  for (let at = 0; at < before - bend; at += SAMPLE_M) points.push(onRay(from, at).x, onRay(from, at).y);
  bezier(points, [
    enter,
    onRay(from, before - bend * (1 - ROUND)),
    onRay(to, bend * (1 - ROUND) - after),
    leave,
  ]);
  for (let at = after - bend; at > 0; at -= SAMPLE_M) points.push(onRay(to, -at).x, onRay(to, -at).y);
  points.push(to.x, to.y);
  return points;
}

/** Mengikuti jalan di dalam persimpangan, sambil berpindah halus dari `left` ke `leftAfter`. */
function followRoad(guide: Axis, left: number, leftAfter: number): number[] {
  const count = Math.max(3, Math.ceil(guide.length / SAMPLE_M));
  let spots = Array.from({ length: count + 1 }, (_, i) => {
    const share = i / count;
    return spotOn(guide, share * guide.length, left + (leftAfter - left) * share, { x: 0, y: 0 });
  });
  for (let pass = 0; pass < SMOOTH_PASSES; pass++)
    spots = spots.map((spot, i) => {
      const [a, b] = [spots[i - 1], spots[i + 1]];
      return a && b ? { x: (a.x + 2 * spot.x + b.x) / 4, y: (a.y + 2 * spot.y + b.y) / 4 } : spot;
    });
  return spots.flatMap(({ x, y }) => [x, y]);
}

function buildCurve(from: Arc, exit: Exit, lane: number): Curve {
  const { to, side, via } = exit;
  const [left, leftAfter] = [laneLeft(from, lane), laneLeft(to, laneAfter(exit, lane))];
  const start = rayAt(spotOn(from.axis, from.end, left, { x: 0, y: 0 }), from.endYaw);
  const finish = rayAt(spotOn(to.axis, to.start, leftAfter, { x: 0, y: 0 }), to.startYaw);
  const guide = axisAcross(from, to, via);
  const round = createAxis(roundCorner(start, finish));
  const offRoadM = Math.max(from.widthM, to.widthM) / 2 + SPARE_ROAD_M;
  const isOffRoad = () => round.x.some((x, i) => gapTo(guide, { x, y: round.y[i]! }) > offRoadM);
  const isFollowing = guide.length > FOLLOW_OVER_M && (side === 'straight' || isOffRoad());
  const axis = isFollowing ? createAxis(followRoad(guide, left, leftAfter)) : round;
  return { axis, shared: new Map() };
}

/** Dibuat saat pertama kali dipakai, lalu disimpan. */
export function curveOf(from: Arc, exit: Exit, lane: number): Curve {
  exit.curves[lane] ??= buildCurve(from, exit, lane);
  return exit.curves[lane];
}

/** Jarak terakhir di `one` yang masih bersinggungan dengan `other`. Negatif kalau tidak pernah. */
export function sharedUntil(one: Curve, other: Curve): number {
  const saved = one.shared.get(other);
  if (saved !== undefined) return saved;
  const [a, b] = [one.axis, other.axis];
  let last = -1;
  for (let i = 0; i < a.x.length; i++)
    for (let j = 0; j < b.x.length; j++)
      if ((a.x[i]! - b.x[j]!) ** 2 + (a.y[i]! - b.y[j]!) ** 2 < CLEAR_M ** 2) last = a.at[i]!;
  one.shared.set(other, last);
  return last;
}
