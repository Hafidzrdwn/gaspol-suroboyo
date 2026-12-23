import type { BufferGeometry } from 'three';
import { box, rod, slab } from '../vehicles/shapes';
import { painted } from './propShapes';
import { apron, roadsideSign } from './siteParts';

const WHITE = '#f3efe4';
const TEAL = '#2f8f83';
const LAMP = '#fff1cf';
const DARK = '#23282d';
const DROP_OUTLINE = [
  [0, 0.62],
  [-0.3, 0.05],
  [-0.34, -0.2],
  [-0.2, -0.42],
  [0, -0.5],
  [0.2, -0.42],
  [0.34, -0.2],
  [0.3, 0.05],
] as const;

const pump = (z: number) => [
  painted(box([0.55, 1.5, 0.95], [0, 0.93, z]), WHITE),
  painted(box([0.57, 0.28, 0.97], [0, 1.56, z]), TEAL),
  painted(box([0.6, 0.3, 0.6], [0, 1.2, z]), DARK),
  painted(rod([0.3, 1.25, z + 0.42], [0.36, 0.55, z + 0.5], 0.03, 0.03, 5), DARK),
  painted(rod([-0.3, 1.25, z - 0.42], [-0.36, 0.55, z - 0.5], 0.03, 0.03, 5), DARK),
];

/** Titik nol di tengah petak, depan (+X) menghadap jalan. */
export const fuelStation = (): BufferGeometry[] => [
  ...apron('fuel'),
  painted(box([0.9, 0.18, 5], [0, 0.09, 0]), '#d9e0dc'),
  ...pump(1.35),
  ...pump(-1.35),
  ...[2.2, -2.2].map((z) => painted(rod([0, 0.1, z], [0, 4.4, z], 0.13, 0.13, 8), WHITE)),
  painted(box([7.6, 0.3, 11], [0.2, 4.72, 0]), WHITE),
  painted(box([7.7, 0.26, 11.1], [0.2, 4.44, 0]), TEAL),
  ...[2.4, -2].flatMap((x) =>
    [3.4, 0, -3.4].map((z) => painted(box([0.35, 0.05, 1.3], [x, 4.29, z]), LAMP, LAMP, 2.5)),
  ),
  ...roadsideSign('fuel', TEAL, slab(DROP_OUTLINE, 0.34, 0)),
];
