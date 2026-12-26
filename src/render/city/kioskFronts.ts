import { FLOOR_M } from '../../world/facades';
import type { Front } from './facadeParts';

const ZINC = [14, 13, 14, 31] as const;
/** Tiang pipa bercat merah muda, hijau, atau putih, seperti di lorong Pasar Bunga Kayoon. */
const PIPES = [40, 18, 29, 40] as const;
const WHITE = 29;
const WOOD = 36;
const AWNING = { deepM: 1.45, lowM: 2.3, highM: 2.86 } as const;
const COUNTER = { deepM: 0.42, topM: 0.72 } as const;
const POST_EVERY_M = 2.6;

/** Kios bunga: seng cokelat bertiang pipa, balok kayu di bawahnya, dan meja panjang di depan etalase. */
export function flowerKiosk(front: Front): void {
  const { frame, sheets, far, length, height, hasRoom, random } = front;
  const pipe = PIPES[Math.floor(random(1) * PIPES.length)]!;
  const u = [0.05, length - 0.05] as const;
  sheets.trim.block(frame, { u, v: [0, 0.14], z: [height - 0.16, height + 0.1] }, WHITE);
  for (const at of [0.12, length - 0.12])
    sheets.trim.block(frame, { u: [at - 0.12, at + 0.12], v: [0, 0.16], z: [-0.08, FLOOR_M] }, WHITE);
  if (!hasRoom) return;
  const { deepM, lowM, highM } = AWNING;
  far.metal.awning(frame, u, deepM, lowM, highM, ZINC[Math.floor(random(2) * ZINC.length)]!);
  sheets.trim.block(frame, { u, v: [deepM - 0.16, deepM - 0.08], z: [lowM - 0.1, lowM] }, WOOD, true);
  const spans = Math.max(1, Math.round(length / POST_EVERY_M));
  for (let n = 0; n <= spans; n++) {
    const at = 0.15 + ((length - 0.3) * n) / spans;
    const post = { u: [at - 0.035, at + 0.035], v: [deepM - 0.16, deepM - 0.09], z: [-0.08, lowM] } as const;
    sheets.metal.block(frame, post, pipe, true);
  }
  const isLeft = random(3) < 0.5;
  const table = isLeft ? ([0.3, length * 0.56] as const) : ([length * 0.44, length - 0.3] as const);
  const { topM } = COUNTER;
  sheets.trim.block(frame, { u: table, v: [0, COUNTER.deepM], z: [-0.08, topM] }, pipe);
  sheets.trim.block(frame, { u: table, v: [0, COUNTER.deepM + 0.05], z: [topM, topM + 0.05] }, WHITE);
}
