import { type ChunkMeshes, QUAD_INDEX, type Vec3 } from './chunkMeshes';
import { distance } from './geometry';
import { beside, type Frame } from './roadLine';

/** Dari `low` ke `high`, ukuran `ahead` searah hadap dan `aside` ke samping. */
export interface Block {
  ahead: number;
  aside: number;
  low: number;
  high: number;
  tint: number;
}

/** Balok tanpa alas. Lapisan `gable` berupa plester polos, jadi tidak ada jendela yang menyala. */
export function addBlock(out: ChunkMeshes, frame: Frame, { ahead, aside, low, high, tint }: Block): void {
  const [f, l] = [ahead / 2, aside / 2];
  const corners = [beside(frame, -f, -l), beside(frame, f, -l), beside(frame, f, l), beside(frame, -f, l)];
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % 4]!;
    const length = distance(p, q);
    const vertices: Vec3[] = [
      [...p, low],
      [...q, low],
      [...q, high],
      [...p, high],
    ];
    const normal: Vec3 = [(q[1] - p[1]) / length, (p[0] - q[0]) / length, 0];
    out.addFace(frame.at, { layer: 'gable', vertices, index: QUAD_INDEX, normal, tint });
  });
  const top = corners.map((p): Vec3 => [...p, high]);
  out.addFace(frame.at, { layer: 'gable', vertices: top, index: QUAD_INDEX, normal: [0, 0, 1], tint });
}
