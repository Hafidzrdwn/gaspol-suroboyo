import { distance, lerpPoint } from './geometry';
import type { Point } from './project';

const MITER_LIMIT = 2;

/** Titik di jalan beserta arah hadapnya. */
export interface Frame {
  at: Point;
  heading: number;
}

/** Titik `ahead` meter ke depan dan `left` meter ke kiri dari `frame`. */
export function beside({ at: [x, y], heading }: Frame, ahead: number, left: number): Point {
  const [c, s] = [Math.cos(heading), Math.sin(heading)];
  return [x + c * ahead - s * left, y + s * ahead + c * left];
}

/** Titik sejauh `along` meter dari awal garis, dengan arah ruas tempatnya berada. */
export function frameAlong(points: readonly Point[], along: number): Frame {
  let left = along;
  for (let i = 1; ; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const length = distance(a, b);
    if (left <= length || i === points.length - 1) {
      const at = lerpPoint(a, b, Math.min(1, Math.max(0, left / (length || 1))));
      return { at, heading: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    }
    left -= length;
  }
}

/** Arah samping kiri tiap titik, dipanjangkan di tikungan supaya lebar pita tetap. */
function sideVectors(points: readonly Point[]): Point[] {
  const normals = points.slice(1).map((b, i): Point => {
    const a = points[i]!;
    const length = distance(a, b) || 1;
    return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
  });
  return points.map((_, i) => {
    const before = normals[i - 1] ?? normals[i]!;
    const after = normals[i] ?? before;
    const sum: Point = [before[0] + after[0], before[1] + after[1]];
    const length = Math.hypot(...sum) || 1;
    const cosHalf = (sum[0] * after[0] + sum[1] * after[1]) / length;
    const stretch = Math.min(MITER_LIMIT, 1 / Math.max(cosHalf, 0.01)) / length;
    return [sum[0] * stretch, sum[1] * stretch];
  });
}

/** Garis sejajar sumbu jalan. Offset positif ada di kiri arah jalan. */
export function offsetLine(points: readonly Point[], offset: number): Point[] {
  const sides = sideVectors(points);
  return points.map(([x, y], i) => [x + sides[i]![0] * offset, y + sides[i]![1] * offset]);
}

/** Potongan garis dari jarak `from` sampai `to` di sepanjang jalan. */
export function sliceLine(points: readonly Point[], from: number, to: number): Point[] {
  const out: Point[] = [];
  let walked = 0;
  points.slice(1).forEach((b, i) => {
    const a = points[i]!;
    const length = distance(a, b);
    const start = Math.max(from - walked, 0);
    const end = Math.min(to - walked, length);
    if (start < end) {
      if (out.length === 0) out.push(lerpPoint(a, b, start / length));
      out.push(lerpPoint(a, b, end / length));
    }
    walked += length;
  });
  return out;
}

export interface Station {
  at: Point;
  along: number;
}

/** Semua titik lengkung ditambah titik di jarak `extra`, dengan ruas terpanjang `maxPiece`. */
export function stationsOf(points: readonly Point[], extra: readonly number[], maxPiece: number): Station[] {
  let length = 0;
  const marks = points.map((p, i) => {
    if (i > 0) length += distance(points[i - 1]!, p);
    return length;
  });
  marks.push(...extra.filter((along) => along > 0 && along < length));
  marks.sort((a, b) => a - b);
  const alongs = marks.flatMap((to, i) => {
    const from = marks[i - 1];
    if (from === undefined) return [to];
    const pieces = Math.ceil((to - from) / maxPiece);
    return Array.from({ length: pieces }, (_, n) => from + ((to - from) * (n + 1)) / pieces);
  });
  return alongs.map((along) => ({ at: frameAlong(points, along).at, along }));
}
