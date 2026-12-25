import { BUMP_KINDS, type Bump } from '../sim/roughRoad';
import { BUMP_FIELDS, chunkCenter } from './mapFormat';

/** Rintangan di satu chunk, dengan letak menurut sumbu sim. */
export function readBumps(bumps: Int16Array, cx: number, cy: number): Bump[] {
  return Array.from({ length: bumps.length / BUMP_FIELDS }, (_, i) => {
    const at = (field: number) => bumps[i * BUMP_FIELDS + field]!;
    return {
      x: chunkCenter(cx) + at(0) / 100,
      y: chunkCenter(cy) + at(1) / 100,
      yaw: at(2) / 100,
      halfLengthM: at(3) / 100,
      halfWidthM: at(4) / 100,
      kind: BUMP_KINDS[at(5)]!,
    };
  });
}
