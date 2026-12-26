import { SphereGeometry } from 'three';
import { block, CONCRETE, post, WHITE } from './furnitureShapes';
import { painted } from './propShapes';

const BALLS = [
  { low: '#c8481a', high: '#f08433', patch: '#f3c02f' },
  { low: '#c99a12', high: '#f6d23c', patch: '#3f9a5a' },
  { low: '#121315', high: '#2b2d30', patch: '#c99a35' },
] as const;
const FENCE_RED = '#c8402e';
const FENCE_M = 1.6;
const SPIKES = 9;

const capAt = (tilt: number, turn: number, color: string) =>
  painted(
    new SphereGeometry(0.268, 7, 2, 0, 2 * Math.PI, 0, 0.42)
      .rotateZ(tilt)
      .rotateY(turn)
      .translate(0, 0.33, 0),
    color,
  );

/** Bola beton bercat di tepi trotoar: 2 oranye dan 3 kuning di Basuki Rahmat, 4 hitam emas di Pemuda. */
export function paintedBall(form: number) {
  const { low, high, patch } = BALLS[form - 2]!;
  return [
    post([0, -0.05, 0], [0, 0.1, 0], 0.2, 0.18, CONCRETE, 8),
    painted(new SphereGeometry(0.26, 10, 7).translate(0, 0.33, 0), low, high),
    ...[0.4, 2.4, 4.5].map((turn, i) => capAt(0.7 + 0.35 * i, turn, patch)),
  ];
}

/** Pot putih bulat berisi lidah mertua. */
export const boulevardPlanter = () => [
  painted(post([0, 0, 0], [0, 0.42, 0], 0.17, 0.31, WHITE, 9), '#d5d0c4', WHITE),
  post([0, 0.42, 0], [0, 0.46, 0], 0.33, 0.33, WHITE, 9),
  ...Array.from({ length: SPIKES }, (_, i) => {
    const [turn, lean] = [i * 2.4, 0.1 + 0.05 * (i % 4)];
    const [x, z] = [Math.cos(turn), Math.sin(turn)];
    const tip = 0.95 + 0.12 * (i % 3);
    return painted(
      post([x * 0.08, 0.44, z * 0.08], [x * (0.12 + lean), tip, z * (0.12 + lean)], 0.045, 0.006, '#fff', 3),
      '#3d6b35',
      '#a9b95a',
    );
  }),
];

/** Satu ruas pagar besi merah pemisah jalan, sejajar X. 1 membawa pot gantung kecil. */
export const fence = (form: number) => [
  post([-FENCE_M / 2, -0.1, 0], [-FENCE_M / 2, 1.28, 0], 0.045, 0.045, FENCE_RED, 5),
  ...[0.2, 1.05].map((y) => block([FENCE_M, 0.045, 0.035], [0, y, 0], FENCE_RED)),
  ...[-0.52, -0.26, 0, 0.26, 0.52].map((x) => block([0.022, 0.86, 0.022], [x, 0.62, 0], FENCE_RED)),
  ...(form === 1
    ? [
        post([-0.62, 0.72, 0.09], [-0.62, 0.92, 0.09], 0.07, 0.1, '#e0b93a', 6),
        painted(post([-0.62, 0.9, 0.09], [-0.62, 1.2, 0.09], 0.09, 0.02, '#fff', 5), '#3d6b35', '#7fa648'),
      ]
    : []),
];
