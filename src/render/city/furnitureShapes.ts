import { type BufferGeometry, SphereGeometry } from 'three';
import { box, rod, type Vec3 } from '../vehicles/shapes';
import { bush } from './plantShapes';
import { painted } from './propShapes';

const CONCRETE = '#b5afa3';
const PALE = '#d8d2c4';
const WOOD = '#8a5a34';
const IRON = '#23282b';
const GREEN = '#1f6b45';
const GOLD = '#c79a3b';
const YELLOW = '#e9b71f';
const BLACK = '#1c1d1f';
const ORANGE = '#e8591f';
const WHITE = '#f1eee6';
const GLOBE = '#fff3d6';
const LEAF = '#4d8a38';
const BLOOM = '#c9307c';
/** Tanah kampung dan taman lebih rendah daripada trotoar yang ditinggikan. */
const LOW_GROUND_M = -0.2;

const block = (size: Vec3, center: Vec3, color: string) => painted(box(size, center), color);
const post = (from: Vec3, to: Vec3, a: number, b: number, color: string, sides = 6) =>
  painted(rod(from, to, a, b, sides), color);
const ball = (radius: number, center: Vec3, color: string, glow = 0) =>
  painted(new SphereGeometry(radius, 8, 5).translate(...center), color, color, glow);
const lowered = (parts: BufferGeometry[]) => parts.map((part) => part.translate(0, LOW_GROUND_M, 0));

/** Bilah kayu di kaki besi untuk trotoar, dan bangku beton untuk taman. Menghadap +X. */
export function bench(form: number): BufferGeometry[] {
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

/** Lentera kaca bersisi enam di atas tiang besi, seperti di Kampung Peneleh. */
const lantern = (x: number, y: number) => [
  painted(rod([x, y, 0], [x, y + 0.34, 0], 0.09, 0.16), GLOBE, GLOBE, 2.6),
  post([x, y + 0.34, 0], [x, y + 0.5, 0], 0.2, 0.03, IRON),
  post([x, y - 0.06, 0], [x, y, 0], 0.05, 0.1, IRON),
];

/** 0 tiang hijau berbola dua, 1 lentera kampung, 2 lentera ganda Tunjungan. */
export function gardenLamp(form: number): BufferGeometry[] {
  if (form === 0)
    return [
      post([0, -0.2, 0], [0, 0.5, 0], 0.12, 0.08, GREEN),
      post([0, 0.5, 0], [0, 3.1, 0], 0.05, 0.04, GREEN),
      block([0.05, 0.05, 1], [0, 2.95, 0], GREEN),
      ...[-0.5, 0.5].map((z) => ball(0.17, [0, 3.14, z], GLOBE, 2.6)),
      ball(0.19, [0, 3.3, 0], GLOBE, 2.6),
    ];
  const foot = [
    post([0, -0.2, 0], [0, 0.35, 0], 0.17, 0.1, IRON),
    post([0, 0.35, 0], [0, 0.95, 0], 0.08, 0.06, IRON),
  ];
  if (form === 1) return [...foot, post([0, 0.95, 0], [0, 2.7, 0], 0.045, 0.04, IRON), ...lantern(0, 2.76)];
  return [
    ...foot,
    post([0, 0.95, 0], [0, 4, 0], 0.055, 0.045, IRON),
    post([0, 1.02, 0], [0, 1.1, 0], 0.09, 0.09, GOLD),
    post([0, 3.3, 0], [0, 3.38, 0], 0.08, 0.08, GOLD),
    block([1.3, 0.06, 0.05], [0, 3.62, 0], IRON),
    ball(0.08, [0, 4.05, 0], GOLD),
    ...lantern(-0.6, 3.72),
    ...lantern(0.6, 3.72),
  ];
}

/** Dua bak hijau dan kuning di satu rangka, untuk sampah organik dan anorganik. */
export const bin = () => [
  ...[
    { z: -0.27, color: '#2a8a4a' },
    { z: 0.27, color: YELLOW },
  ].flatMap(({ z, color }) => [
    painted(rod([0, 0.2, z], [0, 0.78, z], 0.17, 0.21, 8), color),
    painted(rod([0, 0.78, z], [0, 0.9, z], 0.22, 0.1, 8), color, WHITE),
  ]),
  ...[-0.55, 0, 0.55].map((z) => block([0.04, 0.8, 0.04], [-0.05, 0.4, z], IRON)),
  block([0.04, 0.04, 1.12], [-0.05, 0.62, 0], IRON),
];

const drumPot = () => [
  ...[0, 1, 2, 3].map((n) =>
    post([0, n * 0.13, 0], [0, (n + 1) * 0.13, 0], 0.24, 0.24, n % 2 ? BLACK : YELLOW, 8),
  ),
  ...bush(0.74, 0.36, LEAF, '#7fae45'),
];

/** 0 pot beton bugenvil, 1 dan 3 pot drum belang di tanah kampung dan di trotoar, 2 bak persegi. */
export function planter(form: number): BufferGeometry[] {
  if (form === 0)
    return [
      painted(rod([0, 0, 0], [0, 0.5, 0], 0.28, 0.42, 8), CONCRETE, PALE),
      painted(rod([0, 0.5, 0], [0, 0.58, 0], 0.45, 0.45, 8), PALE),
      ...bush(0.86, 0.46, LEAF, BLOOM),
    ];
  if (form === 1) return lowered(drumPot());
  if (form === 3) return drumPot();
  return [
    block([0.6, 0.5, 1.1], [0, 0.25, 0], PALE),
    block([0.66, 0.07, 1.16], [0, 0.5, 0], CONCRETE),
    ...bush(0.72, 0.4, LEAF, '#93b04a').map((part) => part.scale(1, 1, 1.35)),
  ];
}

/** 0 bola batu, 1 patok besi bergelang emas. */
export const bollard = (form: number) =>
  form === 0
    ? [post([0, -0.05, 0], [0, 0.12, 0], 0.2, 0.17, CONCRETE, 8), ball(0.24, [0, 0.33, 0], PALE)]
    : [
        post([0, -0.05, 0], [0, 0.78, 0], 0.07, 0.055, IRON),
        post([0, 0.6, 0], [0, 0.67, 0], 0.075, 0.075, GOLD),
        ball(0.075, [0, 0.82, 0], IRON),
      ];

const bands = (y: number, height: number, depth: number) =>
  Array.from({ length: 6 }, (_, i) =>
    block([depth, height, 0.24], [0, y, -0.6 + i * 0.24], i % 2 ? BLACK : YELLOW),
  );

/** Pembatas beton cor, kakinya lebar dan bagian atasnya dicat belang. */
export const barrier = () => [
  block([0.56, 0.16, 1.44], [0, 0.08, 0], CONCRETE),
  painted(box([0.34, 0.3, 1.44], [0, 0.31, 0]), CONCRETE, PALE),
  ...bands(0.6, 0.28, 0.22),
];

/** Pembatas plastik oranye berisi air, dengan lis belang di puncaknya. */
export const waterBarrier = () => [
  painted(box([0.44, 0.3, 1.3], [0, 0.15, 0]), ORANGE),
  painted(box([0.3, 0.42, 1.3], [0, 0.5, 0]), ORANGE, '#f0702e'),
  block([0.31, 0.1, 0.34], [0, 0.36, 0], '#b8420f'),
  ...bands(0.78, 0.13, 0.24).map((part) => part.scale(1, 1, 0.9)),
];

/** Tiang listrik beton dengan palang dan isolator. 1 memakai gardu trafo. */
export function utilityPole(form: number): BufferGeometry[] {
  const arm = (y: number) => [
    block([0.09, 0.09, 1.7], [0, y, 0], '#5a5248'),
    ...[-0.75, -0.3, 0.3, 0.75].map((z) => block([0.07, 0.14, 0.07], [0, y + 0.11, z], '#6b3a24')),
  ];
  const trafo = [
    block([0.85, 0.08, 1.9], [0, 4.1, 0], '#4d5357'),
    block([0.6, 0.95, 0.75], [0, 4.62, 0.4], '#8b9498'),
    block([0.1, 0.8, 0.1], [0.3, 4.6, -0.5], '#4d5357'),
    block([0.35, 0.8, 0.5], [0.25, 1.5, 0], '#9aa2a4'),
  ];
  return [
    post([0, -0.2, 0], [0, 8.6, 0], 0.17, 0.1, '#a39c90', 7),
    ...arm(7.9),
    ...arm(7.2),
    ...(form === 1 ? trafo : []),
  ];
}

/** Kerucut tongkat setinggi pinggang, di tepi galian dan jalur bus. */
export const stickCone = () => [
  post([0, 0, 0], [0, 0.07, 0], 0.22, 0.2, BLACK, 8),
  post([0, 0.07, 0], [0, 1.12, 0], 0.055, 0.05, ORANGE),
  ...[0.55, 0.8].map((y) => post([0, y, 0], [0, y + 0.13, 0], 0.062, 0.062, WHITE)),
  ball(0.055, [0, 1.12, 0], ORANGE),
];
