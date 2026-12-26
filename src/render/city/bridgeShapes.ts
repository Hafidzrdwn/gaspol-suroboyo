import type { BufferGeometry } from 'three';
import { pickets } from './civicShapes';
import { block, CONCRETE, post, WHITE } from './furnitureShapes';
import { bush } from './plantShapes';

const PIECE_M = 1.6;
const END_M = PIECE_M / 2;
const RED = '#a93a2b';
const TURQUOISE = '#2b9d9a';
const BLUE = '#3f7fae';
const BROWN = '#5c4334';
const LILAC = '#a7a3ab';
const BRICK = '#9d4d3c';
const CREAM = '#e9cf8c';
const CROWN = '#c5673a';

/** Besi merah berjeruji, seperti di Jembatan Merah dan tepi Jalan Ambengan. */
const redIron = () => [
  block([0.09, 1.2, 0.09], [-END_M, 0.48, 0], RED),
  block([0.13, 0.05, 0.13], [-END_M, 1.1, 0], RED),
  block([PIECE_M, 0.06, 0.07], [0, 0.98, 0], RED),
  ...[0.14, 0.78].map((y) => block([PIECE_M, 0.035, 0.035], [0, y, 0], RED)),
  ...pickets(9, 0.024, 0.66, 0.46, RED),
];

/** Tiang beton hijau toska dengan tiga pipa putih, seperti di Jalan Plaza Boulevard. */
const pipes = () => [
  block([0.13, 1.25, 0.13], [-END_M, 0.42, 0], TURQUOISE),
  ...[0.32, 0.62, 0.92].map((y) => post([-END_M, y, 0], [END_M, y, 0], 0.03, 0.03, WHITE, 5)),
];

/** Papan biru mendatar di antara tiang cokelat, dengan tanaman di atasnya, seperti di Yos Sudarso. */
const plantedBoards = () => [
  block([0.16, 1.15, 0.16], [-END_M, 0.46, 0], BROWN),
  ...[0.28, 0.6].map((y) => block([PIECE_M - 0.16, 0.24, 0.05], [0.08, y, 0], BLUE)),
  block([PIECE_M, 0.16, 0.24], [0, 0.84, 0], BROWN),
  ...[-0.45, 0.35].flatMap((x) =>
    bush(1, 0.3, '#4d8a38', '#7fae45', 26).map((part) => part.translate(x, 0, 0)),
  ),
];

/** 0 besi merah, 1 pipa Plaza Boulevard, 2 papan berpot Yos Sudarso. Ruasnya sejajar X. */
export const railing = (form: number): BufferGeometry[] =>
  form === 0 ? redIron() : form === 1 ? pipes() : plantedBoards();

/** Tembok ungu pucat Jembatan Pemuda dengan bata yang menonjol di atasnya. */
const toothedWall = () => [
  block([PIECE_M, 0.96, 0.2], [0, 0.38, 0], LILAC),
  block([1, 0.32, 0.3], [0, 0.9, 0], BRICK),
  block([0.5, 0.14, 0.26], [0, 1.12, 0], BRICK),
];
const tallPillar = () => [
  block([0.46, 1.85, 0.46], [0, 0.82, 0], CREAM),
  block([0.62, 0.14, 0.62], [0, 1.81, 0], CROWN),
  block([0.42, 0.16, 0.42], [0, 1.95, 0], CROWN),
];
/** Bibir beton rendah di tepi yang jauh dari jalan. */
const lowCoping = () => [
  block([PIECE_M, 0.52, 0.26], [0, 0.16, 0], CONCRETE),
  block([PIECE_M, 0.07, 0.36], [0, 0.45, 0], CONCRETE),
];

/** 0 tembok Jembatan Pemuda, 1 tembok yang sama dengan pilar krem, 2 bibir beton rendah. */
export const parapet = (form: number): BufferGeometry[] =>
  form === 2 ? lowCoping() : form === 1 ? [...toothedWall(), ...tallPillar()] : toothedWall();
