import { type BufferGeometry, ConeGeometry } from 'three';
import { box, rod } from '../vehicles/shapes';
import { pickets, slat } from './civicShapes';
import { block, IRON, lowered, post, WHITE } from './furnitureShapes';
import { bush } from './plantShapes';
import { painted } from './propShapes';

const PIECE_M = 1.6;
const TEAL = '#1f7268';
const GREY = '#a9a498';
const STONE = '#9c9a90';
const DARK_STONE = '#55544e';
const BAMBOO = '#b08a4e';
const LAMP = '#f3f7ff';
const LAMP_GLOW = 3;

/** Pagar rumah kampung: 3 jeruji putih berujung tombak dengan perdu, 4 bilah kayu toska, 5 tembok pendek berjeruji. */
export function gangFence(form: number): BufferGeometry[] {
  const end = -PIECE_M / 2;
  if (form === 4)
    return [
      ...pickets(12, 0.075, 0.95, 0.45, TEAL),
      ...[0.2, 0.72].map((y) => block([PIECE_M, 0.05, 0.04], [0, y, 0], TEAL)),
      block([0.1, 1.15, 0.1], [end, 0.4, 0], TEAL),
    ];
  if (form === 5)
    return [
      block([PIECE_M, 0.72, 0.13], [0, 0.2, 0], GREY),
      block([PIECE_M, 0.05, 0.18], [0, 0.58, 0], WHITE),
      ...pickets(9, 0.022, 0.5, 0.85, IRON),
      block([PIECE_M, 0.03, 0.03], [0, 1.08, 0], IRON),
      block([0.24, 1.42, 0.24], [end, 0.5, 0], WHITE),
    ];
  return [
    block([PIECE_M, 0.3, 0.13], [0, 0, 0], GREY),
    ...pickets(11, 0.024, 0.95, 0.6, WHITE),
    ...pickets(11, 0.05, 0.09, 1.1, WHITE),
    ...[0.24, 0.98].map((y) => block([PIECE_M, 0.035, 0.035], [0, y, 0], WHITE)),
    ...bush(0.36, 0.42, '#4d8a38', '#9ab548', 26).map((part) =>
      part.scale(1.5, 1, 0.5).translate(0, 0, -0.3),
    ),
  ];
}

/** Tiang besi ramping berlengan lengkung di gang, lampunya LED bundar. */
export const gooseneck = () => {
  const bow = [
    [0, 4.1],
    [0.14, 4.55],
    [0.5, 4.78],
    [0.95, 4.74],
  ] as const;
  return [
    post([0, -0.2, 0], [0, 4.1, 0], 0.04, 0.03, '#c3c8ca', 5),
    ...bow
      .slice(1)
      .map(([x, y], i) => post([bow[i]![0], bow[i]![1], 0], [x, y, 0], 0.024, 0.022, '#c3c8ca', 4)),
    block([0.34, 0.05, 0.16], [1.08, 4.73, 0], '#4b5257'),
    painted(box([0.28, 0.03, 0.13], [1.08, 4.69, 0]), LAMP, LAMP, LAMP_GLOW),
  ];
};

/** Drum plastik biru dan ember cat kuning untuk sampah, di depan rumah. */
export const gangBins = () =>
  lowered([
    painted(rod([0, 0, -0.22], [0, 0.74, -0.22], 0.23, 0.23, 9), '#1f4f94', '#2d66b4'),
    ...[0.24, 0.5].map((y) => post([0, y, -0.22], [0, y + 0.03, -0.22], 0.24, 0.24, '#1f4f94', 9)),
    post([0, 0.74, -0.22], [0, 0.78, -0.22], 0.24, 0.1, '#17191b', 9),
    painted(rod([0.02, 0, 0.27], [0.02, 0.42, 0.27], 0.15, 0.18, 8), '#d8a51d', '#ecc33a'),
    post([0.02, 0.42, 0.27], [0.02, 0.46, 0.27], 0.19, 0.12, '#17191b', 8),
  ]);

/** Lincak bambu rendah tempat duduk-duduk di depan rumah. */
export const bambooBench = () =>
  lowered([
    ...[-0.16, -0.055, 0.05, 0.155].map((x) => block([0.085, 0.03, 1.5], [x, 0.44, 0], BAMBOO)),
    ...[-0.6, 0.6].flatMap((z) => [
      block([0.4, 0.045, 0.05], [0, 0.4, z], '#7d5f34'),
      ...[-0.16, 0.16].map((x) => post([x, 0, z], [x, 0.4, z], 0.025, 0.025, '#7d5f34', 4)),
    ]),
  ]);

const slab = () => [
  block([1.9, 0.34, 1], [0, 0.07, 0], STONE),
  block([1.5, 0.1, 0.75], [-0.05, 0.29, 0], '#c9c7bd').rotateZ(0.07),
];
const obelisk = () => [
  block([1.5, 0.5, 1.5], [0, 0.1, 0], DARK_STONE),
  block([1, 0.4, 1], [0, 0.55, 0], STONE),
  painted(rod([0, 0.75, 0], [0, 2.3, 0], 0.42, 0.26, 4), STONE, '#c4c1b5'),
  painted(new ConeGeometry(0.34, 0.35, 4).translate(0, 2.47, 0), STONE),
];
const shelter = () => [
  ...slab(),
  ...[-1, 1].flatMap((x) => [-0.75, 0.75].map((z) => post([x, -0.1, z], [x, 1.9, z], 0.05, 0.05, IRON, 4))),
  painted(
    new ConeGeometry(1.75, 0.75, 4, 1)
      .rotateY(Math.PI / 4)
      .scale(1.05, 1, 0.8)
      .translate(0, 2.25, 0),
    '#6d2f24',
    '#8e4a36',
  ),
];
const kerbed = () => [
  block([2, 0.22, 1.2], [0, 0.02, 0], DARK_STONE),
  block([1.7, 0.04, 0.9], [0, 0.14, 0], '#66733c'),
  block([0.14, 0.95, 0.72], [-0.85, 0.5, 0], '#bdbab0'),
  ...slat(0.4, 0.3, 0, 0.12, STONE).map((part) => part.rotateY(Math.PI / 2).translate(-0.76, 0.5, 0)),
];
const TOMBS = [slab, obelisk, shelter, kerbed] as const;

/** Nisan tua di Makam Peneleh: 0 rebah, 1 tugu, 2 bercungkup, 3 berkeliling batu. */
export const tomb = (form: number): BufferGeometry[] => TOMBS[form]!();
