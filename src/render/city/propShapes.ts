import { type BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SolidKind } from '../../sim/solidRules';
import { box, rod } from '../vehicles/shapes';
import {
  barrier,
  bin,
  bollard,
  gardenLamp,
  planter,
  stickCone,
  utilityPole,
  waterBarrier,
} from './furnitureShapes';
import { flag, roadSign } from './postShapes';
import { KINK_M } from './propMaterial';
import { bench } from './seatShapes';
import { becak, cart, parkedBike, tent } from './stallShapes';

const POLE = '#5d666d';
const BURIED_M = 0.1;
const LAMP = '#fff1cf';

/** Warna rata, atau menanjak dari `low` ke `high` menurut tinggi. `glow` menyala di malam hari. */
export function painted(source: BufferGeometry, low: string, high = low, glow = 0): BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source;
  geometry.deleteAttribute('uv');
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const position = geometry.getAttribute('position');
  const [from, to, mixed] = [new Color(low), new Color(high), new Color()];
  const colors: number[] = [];
  for (let i = 0; i < position.count; i++) {
    mixed.lerpColors(from, to, (position.getY(i) - min.y) / (max.y - min.y || 1));
    colors.push(mixed.r, mixed.g, mixed.b);
  }
  const traits = Array.from({ length: position.count }, () => [0, glow]).flat();
  geometry.setAttribute('traits', new Float32BufferAttribute(traits, 2));
  return geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
}

/** Tiang dengan ruas di titik tekuknya, supaya bisa bengkok. */
export function bendyPost(top: number, foot: number, tip: number, sides: number, color: string) {
  const middle = foot + ((tip - foot) * KINK_M) / top;
  return [
    painted(rod([0, -BURIED_M, 0], [0, KINK_M, 0], foot, middle, sides), color),
    painted(rod([0, KINK_M, 0], [0, top, 0], middle, tip, sides), color),
  ];
}

/** Lengan lampu mengarah ke +X. */
const streetLamp = () => [
  ...bendyPost(6.6, 0.075, 0.05, 5, POLE),
  painted(rod([0, 6.5, 0], [1.5, 6.95, 0], 0.045, 0.035, 4), POLE),
  painted(box([0.6, 0.09, 0.2], [1.65, 6.95, 0]), POLE),
  painted(box([0.5, 0.08, 0.17], [1.66, 6.88, 0]), LAMP, LAMP, 3),
];

const cone = (form: number) => (form === 1 ? stickCone() : pointedCone());

const pointedCone = () => [
  painted(box([0.38, 0.04, 0.38], [0, 0.02, 0]), '#2b2f33'),
  painted(rod([0, 0.04, 0], [0, 0.34, 0], 0.15, 0.092, 8), '#e8662a'),
  painted(rod([0, 0.34, 0], [0, 0.48, 0], 0.092, 0.066, 8), '#f4efe6'),
  painted(rod([0, 0.48, 0], [0, 0.72, 0], 0.066, 0.022, 8), '#e8662a'),
];

const SHAPES: Partial<Record<SolidKind, (form: number) => BufferGeometry[]>> = {
  streetLamp,
  cone,
  roadSign,
  flag,
  bench,
  gardenLamp,
  bin,
  planter,
  bollard,
  barrier,
  waterBarrier,
  utilityPole,
  cart,
  tent,
  becak,
  parkedBike,
};

/** `null` untuk jenis yang digambar di tempat lain. */
export function buildPropShape(kind: SolidKind, form: number): BufferGeometry | null {
  const parts = SHAPES[kind]?.(form);
  return parts ? mergeGeometries(parts) : null;
}
