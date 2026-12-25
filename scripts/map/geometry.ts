import earcut from 'earcut';
import type { Point, Rect } from './project';

export const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const lerpPoint = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];
export const inRect = ([x, y]: Point, r: Rect) => x >= r.minX && x <= r.maxX && y >= r.minY && y <= r.maxY;

/** Selisih dua arah garis, 0 sampai 90 derajat. Berlawanan arah dianggap sejajar. */
export function axisGap(a: number, b: number): number {
  const turn = Math.abs(a - b) % Math.PI;
  return Math.min(turn, Math.PI - turn);
}

export function rectOf(points: readonly Point[], margin = 0): Rect {
  const rect = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const [x, y] of points) {
    rect.minX = Math.min(rect.minX, x - margin);
    rect.minY = Math.min(rect.minY, y - margin);
    rect.maxX = Math.max(rect.maxX, x + margin);
    rect.maxY = Math.max(rect.maxY, y + margin);
  }
  return rect;
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1);
  return distance(p, lerpPoint(a, b, Math.min(1, Math.max(0, t))));
}

/** Luas bertanda: positif kalau titiknya berlawanan jarum jam. */
export function signedArea(ring: readonly Point[]): number {
  return ring.reduce((sum, [x, y], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length]!;
    return sum + (x * ny - nx * y) / 2;
  }, 0);
}

export const oriented = (ring: Point[], ccw: boolean) =>
  signedArea(ring) > 0 === ccw ? ring : [...ring].reverse();

export function insideRings([x, y]: Point, rings: ReadonlyArray<readonly Point[]>): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[i]!;
      const [bx, by] = ring[j]!;
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
  }
  return inside;
}

export function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

function simplifyLine(points: readonly Point[], tolerance: number): Point[] {
  const first = points[0]!;
  const last = points.at(-1)!;
  let worst = 0;
  let split = 0;
  points.forEach((p, i) => {
    const off = distanceToSegment(p, first, last);
    if (off > worst) [worst, split] = [off, i];
  });
  if (worst <= tolerance) return [first, last];
  return [
    ...simplifyLine(points.slice(0, split + 1), tolerance).slice(0, -1),
    ...simplifyLine(points.slice(split), tolerance),
  ];
}

/** Douglas-Peucker untuk cincin: dibelah di titik terjauh dari titik pertama. */
export function simplifyRing(ring: readonly Point[], tolerance: number): Point[] {
  const first = ring[0]!;
  const far = ring.reduce((best, p, i) => (distance(first, p) > distance(first, ring[best]!) ? i : best), 0);
  const there = simplifyLine(ring.slice(0, far + 1), tolerance);
  const back = simplifyLine([...ring.slice(far), first], tolerance);
  return [...there.slice(0, -1), ...back.slice(0, -1)];
}

function clipHalf(ring: readonly Point[], axis: 0 | 1, limit: number, keepAbove: boolean): Point[] {
  const inside = (p: Point) => (keepAbove ? p[axis] >= limit : p[axis] <= limit);
  return ring.flatMap((b, i) => {
    const a = ring.at(i - 1)!;
    const crossing =
      inside(a) !== inside(b) ? [lerpPoint(a, b, (limit - a[axis]) / (b[axis] - a[axis]))] : [];
    return inside(b) ? [...crossing, b] : crossing;
  });
}

export function clipRing(ring: readonly Point[], rect: Rect): Point[] {
  const left = clipHalf(ring, 0, rect.minX, true);
  const right = clipHalf(left, 0, rect.maxX, false);
  return clipHalf(clipHalf(right, 1, rect.minY, true), 1, rect.maxY, false);
}

/** Segitiga berlawanan jarum jam, sebagai nomor titik dari gabungan semua cincin. */
export function triangulate(rings: ReadonlyArray<readonly Point[]>): number[] {
  const points = rings.flat();
  const holes = rings
    .slice(1)
    .map((_, i) => rings.slice(0, i + 1).reduce((sum, ring) => sum + ring.length, 0));
  const flat = earcut(points.flat(), holes);
  for (let i = 0; i < flat.length; i += 3) {
    const corner = [flat[i]!, flat[i + 1]!, flat[i + 2]!] as const;
    if (signedArea(corner.map((n) => points[n]!)) < 0) [flat[i + 1], flat[i + 2]] = [corner[2], corner[1]];
  }
  return flat;
}

/** Angka 0 sampai 1 yang selalu sama untuk ID yang sama. */
export function hash01(id: number, salt: number): number {
  let h = Math.imul(id ^ (id / 2 ** 32), 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13), 0x27d4eb2f);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}
