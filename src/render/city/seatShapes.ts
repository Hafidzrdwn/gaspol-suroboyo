import type { BufferGeometry } from 'three';
import { block, CONCRETE, IRON, lowered, PALE, post, WHITE, WOOD } from './furnitureShapes';

/** Meja bundar dan dua kursi besi tempa putih, seperti di depan kafe Tunjungan. */
const ironSet = () => [
  post([0, 0, 0], [0, 0.7, 0], 0.04, 0.04, WHITE),
  post([0, 0.7, 0], [0, 0.74, 0], 0.34, 0.34, WHITE, 10),
  post([0, 0, 0], [0, 0.04, 0], 0.22, 0.2, WHITE, 8),
  ...[-1, 1].flatMap((side) => [
    post([0, 0.42, side * 0.68], [0, 0.46, side * 0.68], 0.21, 0.21, WHITE, 8),
    ...[-0.14, 0.14].flatMap((x) =>
      [0.55, 0.81].map((z) => post([x, 0, side * z], [x, 0.43, side * z], 0.018, 0.018, WHITE, 4)),
    ),
    ...[-0.17, -0.06, 0.06, 0.17].map((x) =>
      post([x, 0.45, side * 0.88], [x * 1.25, 0.94, side * 0.95], 0.016, 0.016, WHITE, 4),
    ),
    block([0.46, 0.05, 0.03], [0, 0.95, side * 0.95], WHITE),
  ]),
];

/** 0 bilah kayu di kaki besi, 1 bangku beton untuk taman, 2 meja kursi besi putih. Menghadap +X. */
export function bench(form: number): BufferGeometry[] {
  if (form === 2) return ironSet();
  if (form === 1)
    return lowered([
      block([0.46, 0.1, 1.7], [0, 0.44, 0], PALE),
      block([0.34, 0.42, 0.24], [0, 0.2, 0.55], CONCRETE),
      block([0.34, 0.42, 0.24], [0, 0.2, -0.55], CONCRETE),
    ]);
  const slats = [-0.16, 0, 0.16].map((x) => block([0.12, 0.04, 1.55], [x, 0.45, 0], WOOD));
  const back = [0.66, 0.82].map((y) => block([0.04, 0.11, 1.55], [-0.27, y, 0], WOOD));
  const legs = [-0.6, 0.6].flatMap((z) => [
    block([0.46, 0.05, 0.05], [0, 0.4, z], IRON),
    block([0.05, 0.42, 0.05], [0.2, 0.2, z], IRON),
    block([0.05, 0.92, 0.05], [-0.24, 0.45, z], IRON),
  ]);
  return [...slats, ...back, ...legs];
}
