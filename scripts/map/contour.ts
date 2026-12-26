import { distance, insideRings, signedArea, simplifyRing } from './geometry';
import type { Point } from './project';

const LAND = -1e6;
/** Selisih bentuk ini tertutup bibir tanggul. */
const SIMPLIFY_M = 0.12;
const MIN_AREA_M2 = 6;

/** Nilai di sudut-sudut kotak 1 m. Yang positif ada di dalam wilayahnya. */
export type Sample = (x: number, y: number) => number;

export interface GridRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Garis nol di satu kotak. Wilayahnya selalu di kiri arah garis. */
function* cellLines(rect: GridRect, valueAt: Sample): Generator<[from: string, to: string, at: Point]> {
  for (let y = rect.minY - 1; y <= rect.maxY; y++)
    for (let x = rect.minX - 1; x <= rect.maxX; x++) {
      const corners = [
        [x, y],
        [x + 1, y],
        [x + 1, y + 1],
        [x, y + 1],
      ] as const;
      const values = corners.map(([cx, cy]) => valueAt(cx, cy));
      const isIn = values.map((value) => value > 0);
      if (isIn.every((side) => side === isIn[0])) continue;
      const sides = [`${x},${y}h`, `${x + 1},${y}v`, `${x},${y + 1}h`, `${x},${y}v`];
      for (let side = 0; side < 4; side++) {
        if (!isIn[side] || isIn[(side + 1) % 4]) continue;
        let back = (side + 1) % 4;
        while (isIn[back] || !isIn[(back + 1) % 4]) back = (back + 1) % 4;
        const [a, b] = [corners[side]!, corners[(side + 1) % 4]!];
        const share = values[side]! / (values[side]! - values[(side + 1) % 4]!);
        yield [sides[side]!, sides[back]!, [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share]];
      }
    }
}

function ringsOf(rect: GridRect, valueAt: Sample): Point[][] {
  const next = new Map<string, { to: string; at: Point }>();
  for (const [from, to, at] of cellLines(rect, valueAt)) next.set(from, { to, at });
  const rings: Point[][] = [];
  for (const start of [...next.keys()]) {
    const ring: Point[] = [];
    for (let key = start; next.has(key); ) {
      const { to, at } = next.get(key)!;
      next.delete(key);
      if (ring.length === 0 || distance(ring.at(-1)!, at) > 1e-4) ring.push(at);
      key = to;
    }
    if (ring.length > 2 && Math.abs(signedArea(ring)) > MIN_AREA_M2)
      rings.push(simplifyRing(ring, SIMPLIFY_M));
  }
  return rings.filter((ring) => ring.length > 2);
}

/** Batas wilayah positif di dalam `rect`, yang sudutnya bilangan bulat. Tiap hasil: cincin luar lalu lubangnya. */
export function contour(rect: GridRect, sample: Sample): Point[][][] {
  const isOutside = (x: number, y: number) =>
    x < rect.minX || y < rect.minY || x > rect.maxX || y > rect.maxY;
  const rings = ringsOf(rect, (x, y) => (isOutside(x, y) ? LAND : sample(x, y)));
  const outers = rings.filter((ring) => signedArea(ring) > 0).map((ring) => [ring]);
  const sizeOf = ([outer]: Point[][]) => signedArea(outer!);
  outers.sort((a, b) => sizeOf(a) - sizeOf(b));
  for (const hole of rings)
    if (signedArea(hole) < 0) outers.find(([outer]) => insideRings(hole[0]!, [outer!]))?.push(hole);
  return outers;
}
