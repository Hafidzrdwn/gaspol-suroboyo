import { distance, distanceToSegment, insideRings, rectOf } from './geometry';
import type { Point } from './project';
import { beside } from './roadLine';

/** Arah dinding terpanjang, supaya benda di atap sejajar gedungnya. */
export function yawOf(ring: readonly Point[]): number {
  let [yaw, longest] = [0, 0];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    if (distance(a, b) > longest) [yaw, longest] = [Math.atan2(b[1] - a[1], b[0] - a[0]), distance(a, b)];
  });
  return yaw;
}

/** Segi empat sejajar dinding terpanjang yang memuat seluruh tapak. */
export function boxAround(ring: readonly Point[]): Point[] {
  const heading = yawOf(ring);
  const flat = rectOf(ring.map((p) => beside({ at: [0, 0], heading: -heading }, p[0], p[1])));
  const { minX, minY, maxX, maxY } = flat;
  const corners: Point[] = [
    [minX, minY],
    [maxX, minY],
    [maxX, maxY],
    [minX, maxY],
  ];
  return corners.map(([x, y]) => beside({ at: [0, 0], heading }, x, y));
}

const SEARCH_STEPS = 9;

/** Titik di atap yang paling jauh dari tepi, tempat tandon dan AC. */
export function widestSpot(rings: ReadonlyArray<readonly Point[]>): { at: Point; radius: number } {
  const { minX, minY, maxX, maxY } = rectOf(rings[0]!);
  let best: { at: Point; radius: number } = { at: [minX, minY], radius: 0 };
  for (let i = 1; i < SEARCH_STEPS; i++) {
    for (let j = 1; j < SEARCH_STEPS; j++) {
      const at: Point = [
        minX + ((maxX - minX) * i) / SEARCH_STEPS,
        minY + ((maxY - minY) * j) / SEARCH_STEPS,
      ];
      if (!insideRings(at, rings)) continue;
      const edges = rings.flatMap((ring) =>
        ring.map((p, k) => distanceToSegment(at, p, ring[(k + 1) % ring.length]!)),
      );
      const radius = Math.min(...edges);
      if (radius > best.radius) best = { at, radius };
    }
  }
  return best;
}
