import type { BufferGeometry } from 'three';
import { box, rod, slab } from '../vehicles/shapes';
import { painted } from './propShapes';
import { apron, roadsideSign } from './siteParts';

const WALL = '#e9d2b0';
const ROOF = '#9c4a38';
const OCHRE = '#d9a441';
const LAMP = '#fff1cf';
const TYRE = '#23282d';
const STEEL = '#5d666d';
const ROOF_OUTLINE = [
  [-4.3, 3.25],
  [0.3, 3.75],
  [0.3, 3.9],
  [-4.3, 3.4],
] as const;
const WRENCH_OUTLINE = [
  [-0.55, -0.1],
  [0.12, -0.1],
  [0.24, -0.27],
  [0.58, -0.27],
  [0.4, -0.09],
  [0.4, 0.09],
  [0.58, 0.27],
  [0.24, 0.27],
  [0.12, 0.1],
  [-0.55, 0.1],
] as const;

const tyres = (x: number, z: number, count: number) =>
  Array.from({ length: count }, (_, i) =>
    painted(rod([x, i * 0.23, z], [x, i * 0.23 + 0.2, z], 0.33, 0.33, 9), TYRE),
  );

/** Bengkel terbuka ke jalan (+X), cukup dalam untuk dimasuki mobil. */
export const workshop = (): BufferGeometry[] => [
  ...apron('repair'),
  painted(box([0.2, 3.4, 8.6], [-3.95, 1.7, 0]), WALL),
  ...[4.2, -4.2].map((z) => painted(box([3.6, 3.4, 0.2], [-2.15, 1.7, z]), WALL)),
  painted(slab(ROOF_OUTLINE, 9.1, 0), ROOF),
  painted(box([0.14, 0.7, 8.6], [-0.3, 3.35, 0]), OCHRE),
  painted(box([0.1, 0.06, 5], [-1.8, 3.2, 0]), LAMP, LAMP, 3),
  painted(box([0.6, 0.9, 2.6], [-3.5, 0.45, -2.4]), STEEL),
  painted(box([0.08, 1, 2.4], [-3.8, 1.8, -2.4]), '#7c6a5e'),
  ...tyres(-3.3, 3.5, 5),
  ...tyres(-2.55, 3.6, 3),
  ...roadsideSign('repair', OCHRE, slab(WRENCH_OUTLINE, 0.34, 0).rotateZ(Math.PI / 4)),
];
