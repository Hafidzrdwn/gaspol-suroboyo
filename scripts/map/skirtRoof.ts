import type { ChunkMeshes, Vec3 } from './chunkMeshes';
import { distance, triangulate } from './geometry';
import type { Point } from './project';

const EAVE_M = 0.45;
const MAX_INSET_M = 4.2;
const MIN_INSET_M = 0.9;
const SHRINK = 0.75;
/** Sudut yang sangat lancip tidak ikut menjauh tanpa batas. */
const MITER_LIMIT = 2.5;

/** Cincin digeser ke dalam sejauh `by` meter, atau ke luar kalau negatif. */
function insetRing(ring: readonly Point[], by: number): Point[] {
  const sides = ring.map((a, i): Point => {
    const b = ring[(i + 1) % ring.length]!;
    const length = distance(a, b) || 1;
    return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
  });
  return ring.map(([x, y], i) => {
    const [m, n] = [sides.at(i - 1)!, sides[i]!];
    const reach = Math.min(MITER_LIMIT, 1 / Math.max(0.01, (1 + m[0] * n[0] + m[1] * n[1]) / 2)) / 2;
    return [x + (m[0] + n[0]) * reach * by, y + (m[1] + n[1]) * reach * by];
  });
}

/** Benar selama tidak ada sisi yang habis lalu berbalik arah. */
const keepsShape = (outer: readonly Point[], inner: readonly Point[]) =>
  outer.every((a, i) => {
    const next = (i + 1) % outer.length;
    const [b, c, d] = [outer[next]!, inner[i]!, inner[next]!];
    return (b[0] - a[0]) * (d[0] - c[0]) + (b[1] - a[1]) * (d[1] - c[1]) > 0;
  });

/**
 * Atap limasan untuk tapak yang bukan segi empat: genteng miring di sekeliling tepinya dan bagian datar di
 * tengah yang tidak terlihat dari jalan. `room` jarak terjauh dari tepi. Salah kalau tapaknya terlalu rumit.
 */
export function addSkirtRoof(
  out: ChunkMeshes,
  anchor: Point,
  ring: readonly Point[],
  { height, slope, room, tint }: { height: number; slope: number; room: number; tint: number },
): boolean {
  let inset = Math.min(MAX_INSET_M, room * 0.92);
  let inner = insetRing(ring, inset);
  while (!keepsShape(ring, inner)) {
    inset *= SHRINK;
    if (inset < MIN_INSET_M) return false;
    inner = insetRing(ring, inset);
  }
  const outer = insetRing(ring, -EAVE_M);
  const [low, top] = [height - EAVE_M * slope, height + inset * slope];
  const flat = Math.hypot(1, slope);
  ring.forEach((a, i) => {
    const next = (i + 1) % ring.length;
    const b = ring[next]!;
    const length = distance(a, b) || 1;
    const normal: Vec3 = [
      (((b[1] - a[1]) / length) * slope) / flat,
      ((-(b[0] - a[0]) / length) * slope) / flat,
      1 / flat,
    ];
    const vertices: Vec3[] = [
      [...outer[i]!, low],
      [...outer[next]!, low],
      [...inner[next]!, top],
      [...inner[i]!, top],
    ];
    out.addFace(anchor, { layer: 'roof', vertices, index: [0, 1, 2, 0, 2, 3], normal, tint });
  });
  out.addFlat(anchor, 'roof', inner, triangulate([inner]), top, tint);
  return true;
}
