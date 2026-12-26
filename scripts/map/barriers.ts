import { addBlock } from './blocks';
import type { ChunkMeshes } from './chunkMeshes';
import type { Rail, Wall } from './colliders';
import { distance, lerpPoint } from './geometry';
import { LEVEL_M, TINT } from './palette';
import type { Frame } from './roadLine';

const BARRIER = { height: 1, thickM: 0.24 } as const;
/** Jembatan Kalimas di Jalan Pemuda: dinding abu bergerigi bata, disela pilar krem bermahkota oranye. */
const KALIMAS = {
  street: 'Jalan Pemuda',
  wallM: 0.86,
  toothM: 0.72,
  toothEveryM: 1.2,
  toothHighM: 0.2,
  pillarEveryM: 7.2,
  pillarM: 0.46,
  pillarHighM: 1.75,
} as const;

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

export function addParapet(out: ChunkMeshes, { wall, street }: Rail): void {
  if (street !== KALIMAS.street) {
    addBarrier(out, wall);
    return;
  }
  const { wallM, toothM, toothEveryM, toothHighM, pillarEveryM, pillarM, pillarHighM } = KALIMAS;
  const length = distance(...wall);
  addBarrier(out, wall, wallM, TINT.paleStone);
  for (let at = toothEveryM / 2; at < length; at += toothEveryM) {
    const tooth = { ahead: toothM, aside: 0.3, low: wallM - 0.12, high: wallM + toothHighM };
    addBlock(out, frameOf(wall, at / length), { ...tooth, tint: TINT.brick });
  }
  const pillars = Math.max(1, Math.round(length / pillarEveryM));
  for (let n = 0; n <= pillars; n++) {
    const frame = frameOf(wall, n / pillars);
    const [body, crown] = [pillarM, pillarM + 0.16];
    addBlock(out, frame, { ahead: body, aside: body, low: -0.1, high: pillarHighM, tint: TINT.cream });
    const cap = { ahead: crown, aside: crown, low: pillarHighM, high: pillarHighM + 0.16 };
    addBlock(out, frame, { ...cap, tint: TINT.brick });
  }
}
