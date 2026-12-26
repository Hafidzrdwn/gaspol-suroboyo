import { type BufferGeometry, PlaneGeometry, SphereGeometry } from 'three';
import { block, IRON, post, WHITE } from './furnitureShapes';
import { painted } from './propShapes';

const PIECE_M = 1.6;
const DARK_STONE = '#3d3f42';
const GREY_WALL = '#a9a79f';
const TEAL = '#2b9d9a';
const HEDGE = { low: '#2f5a2a', high: '#6f9a3f' } as const;

/** Bilah tipis tanpa sisi samping, terlihat dari dua arah. */
export const slat = (width: number, height: number, x: number, y: number, color: string) =>
  [0, Math.PI].map((turn) =>
    painted(new PlaneGeometry(width, height).rotateY(turn).translate(x, y, 0), color),
  );

export const pickets = (count: number, width: number, height: number, y: number, color: string) =>
  Array.from({ length: count }, (_, i) =>
    slat(width, height, ((i + 0.5) / count - 0.5) * PIECE_M, y, color),
  ).flat();

const pillar = (height: number, color: string) => [
  block([0.3, height, 0.3], [-PIECE_M / 2, height / 2 - 0.1, 0], color),
  block([0.36, 0.07, 0.36], [-PIECE_M / 2, height - 0.08, 0], color),
];

/** Pagar Kantor Gubernur berpilar pot, dan tembok batu yang mengelilingi Tugu Pahlawan. */
function memorialWall(form: number): BufferGeometry[] {
  if (form === 4)
    return [
      block([PIECE_M, 1.05, 0.3], [0, 0.42, 0], DARK_STONE),
      block([PIECE_M, 0.08, 0.4], [0, 0.98, 0], GREY_WALL),
      painted(block([PIECE_M, 0.66, 0.6], [0, 1.3, -0.5], '#fff'), HEDGE.low, HEDGE.high),
    ];
  const urn = -PIECE_M / 2;
  const bush = new SphereGeometry(0.21, 7, 4).translate(urn, 1.88, 0);
  return [
    block([PIECE_M, 0.4, 0.2], [0, 0.1, 0], WHITE),
    ...pickets(10, 0.03, 1.05, 0.82, IRON),
    ...[0.42, 1.28].map((y) => block([PIECE_M, 0.04, 0.04], [0, y, 0], IRON)),
    ...pillar(1.55, WHITE),
    post([urn, 1.55, 0], [urn, 1.78, 0], 0.1, 0.19, WHITE, 8),
    painted(bush, HEDGE.low, HEDGE.high),
  ];
}

/** Satu ruas pagar halaman sejajar X: 0 jeruji putih berpilar gelap, 1 tembok abu berjeruji besi, 2 tembok putih dan pagar tanaman, 3 jeruji hitam berpilar putih, 4 tembok batu gelap kompleks Tugu Pahlawan. */
export function yardWall(form: number): BufferGeometry[] {
  if (form === 0)
    return [
      block([PIECE_M, 0.42, 0.16], [0, 0.11, 0], WHITE),
      ...pickets(9, 0.085, 0.82, 0.74, WHITE),
      block([PIECE_M, 0.05, 0.05], [0, 0.98, 0], WHITE),
      ...pillar(1.36, DARK_STONE),
    ];
  if (form === 1)
    return [
      block([PIECE_M, 0.8, 0.18], [0, 0.3, 0], GREY_WALL),
      ...pickets(10, 0.03, 0.8, 1.1, IRON),
      block([PIECE_M, 0.04, 0.04], [0, 1.42, 0], IRON),
      ...pillar(1.66, GREY_WALL),
    ];
  if (form >= 3) return memorialWall(form);
  return [
    block([PIECE_M, 0.72, 0.16], [0, 0.26, 0], WHITE),
    block([PIECE_M, 0.06, 0.24], [0, 0.65, 0], GREY_WALL),
    painted(block([PIECE_M, 0.62, 0.42], [0, 0.92, -0.26], '#fff'), HEDGE.low, HEDGE.high),
  ];
}

/** Pagar tepi Kalimas: tiang beton hijau toska dengan tiga pipa putih. */
export const riverRail = () => [
  block([0.13, 1.25, 0.13], [-PIECE_M / 2, 0.42, 0], TEAL),
  ...[0.32, 0.62, 0.92].map((y) => post([-PIECE_M / 2, y, 0], [PIECE_M / 2, y, 0], 0.03, 0.03, WHITE, 5)),
];
