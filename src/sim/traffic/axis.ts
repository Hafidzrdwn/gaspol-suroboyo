export interface Spot {
  x: number;
  y: number;
}

/** Garis bertitik dengan arah samping di tiap titik, supaya garis sejajarnya tidak putus di tikungan. */
export interface Axis {
  x: Float32Array;
  y: Float32Array;
  /** Arah ke kiri, dipanjangkan di tikungan. */
  leftX: Float32Array;
  leftY: Float32Array;
  /** Jarak tiap titik dari awal. */
  at: Float32Array;
  length: number;
}

const SAME_POINT_M = 0.05;
const LONGEST_MITER = 1.6;
const HEADING_SPAN_M = 2;

function distinct(points: ArrayLike<number>): number[] {
  const kept: number[] = [];
  for (let i = 0; i < points.length; i += 2) {
    const [x, y] = [points[i]!, points[i + 1]!];
    const n = kept.length;
    if (n > 0 && Math.hypot(x - kept[n - 2]!, y - kept[n - 1]!) < SAME_POINT_M) continue;
    kept.push(x, y);
  }
  return kept;
}

/** `points` berisi x dan y berselang-seling. */
export function createAxis(points: ArrayLike<number>): Axis {
  const flat = distinct(points);
  const count = flat.length / 2;
  const make = () => new Float32Array(count);
  const axis: Axis = { x: make(), y: make(), leftX: make(), leftY: make(), at: make(), length: 0 };
  let [before, length] = [null as Spot | null, 0];
  for (let i = 0; i < count; i++) {
    const [x, y] = [flat[i * 2]!, flat[i * 2 + 1]!];
    axis.x[i] = x;
    axis.y[i] = y;
    axis.at[i] = length;
    const isLast = i === count - 1;
    const [dx, dy] = isLast ? [0, 0] : [flat[i * 2 + 2]! - x, flat[i * 2 + 3]! - y];
    const step = Math.hypot(dx, dy);
    const after = isLast ? null : { x: -dy / step, y: dx / step };
    const [a, b] = [before ?? after, after ?? before];
    if (a && b) {
      const share = 1 + a.x * b.x + a.y * b.y;
      const scale = Math.min(1 / Math.max(share, 0.01), LONGEST_MITER / 2);
      axis.leftX[i] = (a.x + b.x) * scale;
      axis.leftY[i] = (a.y + b.y) * scale;
    }
    before = after;
    length += step;
  }
  axis.length = length;
  return axis;
}

/** Titik pada jarak `along` dari awal, digeser `left` meter ke kiri. */
export function spotOn({ x, y, leftX, leftY, at }: Axis, along: number, left: number, out: Spot): Spot {
  let [low, high] = [0, at.length - 1];
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (at[middle]! <= along) low = middle;
    else high = middle;
  }
  const span = at[high]! - at[low]!;
  const t = span > 0 ? Math.min(1, Math.max(0, (along - at[low]!) / span)) : 0;
  const [a, b] = [(1 - t) * left, t * left];
  out.x = x[low]! * (1 - t) + x[high]! * t + leftX[low]! * a + leftX[high]! * b;
  out.y = y[low]! * (1 - t) + y[high]! * t + leftY[low]! * a + leftY[high]! * b;
  return out;
}

const behind: Spot = { x: 0, y: 0 };
const ahead: Spot = { x: 0, y: 0 };

/** Arah laju di sekitar satu titik, diratakan supaya tidak patah di tiap titik peta. */
export function headingOn(axis: Axis, along: number): number {
  spotOn(axis, Math.max(0, along - HEADING_SPAN_M), 0, behind);
  spotOn(axis, Math.min(axis.length, along + HEADING_SPAN_M), 0, ahead);
  return Math.atan2(ahead.y - behind.y, ahead.x - behind.x);
}

/** Titik-titik garis dari jarak `from` sampai `to`, termasuk kedua ujungnya. */
export function cutAxis(axis: Axis, from: number, to: number): number[] {
  const points = [spotOn(axis, from, 0, ahead).x, ahead.y];
  axis.at.forEach((at, i) => {
    if (at > from && at < to) points.push(axis.x[i]!, axis.y[i]!);
  });
  points.push(spotOn(axis, to, 0, ahead).x, ahead.y);
  return points;
}

/** Jumlah semua tikungan di sepanjang garis, dalam radian. */
export function bendOf({ x, y }: Axis): number {
  let [bend, before] = [0, Number.NaN];
  for (let i = 1; i < x.length; i++) {
    const heading = Math.atan2(y[i]! - y[i - 1]!, x[i]! - x[i - 1]!);
    if (i > 1) bend += Math.abs(Math.atan2(Math.sin(heading - before), Math.cos(heading - before)));
    before = heading;
  }
  return bend;
}

/** Jarak satu titik ke garisnya. */
export function gapTo({ x, y }: Axis, spot: Spot): number {
  let gap = Number.POSITIVE_INFINITY;
  for (let i = 1; i < x.length; i++) {
    const [dx, dy] = [x[i]! - x[i - 1]!, y[i]! - y[i - 1]!];
    const along = ((spot.x - x[i - 1]!) * dx + (spot.y - y[i - 1]!) * dy) / (dx * dx + dy * dy || 1);
    const t = Math.min(1, Math.max(0, along));
    gap = Math.min(gap, Math.hypot(spot.x - x[i - 1]! - dx * t, spot.y - y[i - 1]! - dy * t));
  }
  return gap;
}

export function reversed(points: ArrayLike<number>): number[] {
  const flipped: number[] = [];
  for (let i = points.length - 2; i >= 0; i -= 2) flipped.push(points[i]!, points[i + 1]!);
  return flipped;
}
