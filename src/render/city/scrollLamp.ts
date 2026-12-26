import { rod } from '../vehicles/shapes';
import { bendyPost, painted } from './propShapes';

const BLACK = '#24282b';
type Arc = readonly (readonly [x: number, y: number])[];
/** Lengan panjang ke jalan, lengan pendek ke trotoar, dan ulir penyangga di bawahnya. */
const ARMS: readonly Arc[] = [
  [
    [0, 6.2],
    [0.28, 6.85],
    [0.85, 7.1],
    [1.5, 7],
  ],
  [
    [0, 5.6],
    [0.42, 5.95],
    [0.5, 6.45],
    [0.28, 6.85],
  ],
  [
    [0, 5.5],
    [-0.3, 6.1],
    [-0.85, 6.3],
  ],
];

/** Tiang hitam berulir di Jalan Pahlawan. */
export const scrollLamp = () => [
  ...bendyPost(6.9, 0.11, 0.055, 7, BLACK),
  painted(rod([0, -0.05, 0], [0, 0.6, 0], 0.17, 0.12, 8), BLACK),
  painted(rod([0, 6.9, 0], [0, 7.25, 0], 0.05, 0.01, 5), BLACK),
  ...ARMS.flatMap((arc) =>
    arc.slice(1).map(([x, y], i) => {
      const [from, up] = arc[i]!;
      return painted(rod([from, up, 0], [x, y, 0], 0.038, 0.032, 5), BLACK);
    }),
  ),
  painted(rod([-1.2, 6.24, 0], [-0.8, 6.32, 0], 0.09, 0.07, 6), BLACK),
];
