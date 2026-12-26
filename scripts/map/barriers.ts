import { addBlock } from './blocks';
import type { ChunkMeshes } from './chunkMeshes';
import type { Wall } from './colliders';
import { distance, lerpPoint } from './geometry';
import { LEVEL_M, TINT } from './palette';
import type { Frame } from './roadLine';

const BARRIER = { height: 1, thickM: 0.24 } as const;

const frameOf = ([a, b]: Wall, share: number): Frame => ({
  at: lerpPoint(a, b, share),
  heading: Math.atan2(b[1] - a[1], b[0] - a[0]),
});

/** Pagar rendah yang terlihat, supaya dinding batas tidak terasa seperti dinding gaib. */
export function addBarrier(
  out: ChunkMeshes,
  wall: Wall,
  high: number = BARRIER.height,
  tint: number = TINT.concrete,
): void {
  const ahead = distance(...wall);
  if (ahead < 0.05) return;
  const size = { ahead, aside: BARRIER.thickM, low: LEVEL_M.ground, high };
  addBlock(out, frameOf(wall, 0.5), { ...size, tint });
}
