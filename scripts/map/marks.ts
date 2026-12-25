import type { ChunkMeshes } from './chunkMeshes';
import { signedArea } from './geometry';
import { LEVEL_M, TINT } from './palette';
import type { Point } from './project';
import { beside, type Frame, offsetLine, sliceLine } from './roadLine';

const MAX_PIECE_M = 60;

export type Interval = readonly [from: number, to: number];

/** Bidang cembung datar dari titik setempat: `ahead` ke depan, `left` ke kiri. */
export function paintShape(
  out: ChunkMeshes,
  frame: Frame,
  shape: ReadonlyArray<readonly [ahead: number, left: number]>,
): void {
  const points = shape.map(([ahead, left]) => beside(frame, ahead, left));
  const ring = signedArea(points) > 0 ? points : points.reverse();
  const index = ring.slice(2).flatMap((_, i) => [0, i + 1, i + 2]);
  out.addFlat(frame.at, 'marking', ring, index, LEVEL_M.marking, TINT.marking);
}

export const paintBox = (out: ChunkMeshes, frame: Frame, [back, front]: Interval, [right, left]: Interval) =>
  paintShape(out, frame, [
    [back, right],
    [front, right],
    [front, left],
    [back, left],
  ]);

/** Garis sejajar sumbu jalan, `offset` meter ke kiri, dari jarak `from` sampai `to`. */
export function paintLine(
  out: ChunkMeshes,
  road: readonly Point[],
  offset: number,
  [from, to]: Interval,
  width: number,
): void {
  for (let at = from; at < to - 0.05; at += MAX_PIECE_M) {
    const piece = sliceLine(road, at, Math.min(to, at + MAX_PIECE_M));
    if (piece.length < 2) continue;
    const left = offsetLine(piece, offset + width / 2);
    const right = offsetLine(piece, offset - width / 2);
    for (let i = 1; i < piece.length; i++) {
      const corners = [right[i - 1]!, right[i]!, left[i]!, left[i - 1]!];
      out.addFlatQuad('marking', corners, LEVEL_M.marking, TINT.marking);
    }
  }
}
