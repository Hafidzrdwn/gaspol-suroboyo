import { type BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SolidKind } from '../../sim/solidRules';
import { box, rod } from '../vehicles/shapes';
import { boulevardPlanter, fence, paintedBall } from './boulevardShapes';
import { parapet, railing } from './bridgeShapes';
import { yardWall } from './civicShapes';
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
import { bambooBench, gangBins, gangFence, gooseneck, tomb } from './gangShapes';
import { longFlag } from './longFlag';
import { flag, roadSign } from './postShapes';
import { isPotForm, potPlant } from './potPlants';
import { KINK_M } from './propMaterial';
import { scrollLamp } from './scrollLamp';
import { bench } from './seatShapes';
import { becak, cart, parkedBike, tent } from './stallShapes';

const POLE = '#5d666d';
const SILVER = '#a9b1b5';
const ORANGE_POLE = '#d2502a';
const BURIED_M = 0.1;
const LAMP = '#fff1cf';
const GANG_LAMP = 4;

/**
 * Warna rata, atau menanjak dari `low` ke `high` menurut tinggi. `glow` menyala di malam hari, dan `thin`
 * 0 sampai 1 meneruskan cahaya matahari dari belakang.
 */
export function painted(source: BufferGeometry, low: string, high = low, glow = 0, thin = 0): BufferGeometry {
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
  const traits = Array.from({ length: position.count }, () => [0, glow, thin]).flat();
  geometry.setAttribute('traits', new Float32BufferAttribute(traits, 3));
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

/** Tiang oranye yang melengkung ke atas jalan, seperti di Basuki Rahmat. */
const curvedLamp = () => {
  const bow = [
    [0.05, 5],
    [0.3, 5.95],
    [0.85, 6.65],
    [1.5, 6.95],
  ] as const;
  return [
    ...bendyPost(5, 0.09, 0.06, 6, ORANGE_POLE),
    ...bow
      .slice(1)
      .map(([x, y], i) => painted(rod([bow[i]![0], bow[i]![1], 0], [x, y, 0], 0.055, 0.045, 5), ORANGE_POLE)),
  ];
};
/** Tiang perak dengan lengan panjang ke jalan dan lengan pendek ke trotoar. */
const twinArmLamp = () => {
  const arms = [
    [
      [0, 6.3],
      [0.55, 7.05],
      [1.5, 6.98],
    ],
    [
      [0, 6.3],
      [-0.4, 6.75],
      [-0.95, 6.7],
    ],
  ] as const;
  return [
    ...bendyPost(6.4, 0.095, 0.06, 6, SILVER),
    ...arms.flatMap((points) =>
      points.slice(1).map(([x, y], i) => {
        const [from, up] = points[i]!;
        return painted(rod([from, up, 0], [x, y, 0], 0.045, 0.038, 5), SILVER);
      }),
    ),
    painted(box([0.45, 0.08, 0.18], [-1.1, 6.7, 0]), SILVER),
  ];
};
const LAMP_POSTS = [() => straightLamp(), () => curvedLamp(), twinArmLamp, scrollLamp] as const;
const straightLamp = () => [
  ...bendyPost(6.6, 0.075, 0.05, 5, POLE),
  painted(rod([0, 6.5, 0], [1.5, 6.95, 0], 0.045, 0.035, 4), POLE),
];

/** Lengan lampu mengarah ke +X. */
const streetLamp = (form: number) =>
  form === GANG_LAMP
    ? gooseneck()
    : [
        ...LAMP_POSTS[form]!(),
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
  flag: (form) => (form === 2 ? longFlag() : flag(form)),
  bench: (form) => (form === 3 ? bambooBench() : bench(form)),
  gardenLamp,
  bin: (form) => (form === 2 ? gangBins() : bin(form)),
  planter: (form) => (isPotForm(form) ? potPlant(form) : form === 4 ? boulevardPlanter() : planter(form)),
  bollard: (form) => (form > 1 ? paintedBall(form) : bollard(form)),
  barrier,
  waterBarrier,
  fence: (form) => (form > 2 ? gangFence(form) : fence(form)),
  railing,
  parapet,
  yardWall,
  utilityPole,
  cart,
  tent,
  becak,
  parkedBike,
  tomb,
};

/** `null` untuk jenis yang digambar di tempat lain. */
export function buildPropShape(kind: SolidKind, form: number): BufferGeometry | null {
  const parts = SHAPES[kind]?.(form);
  return parts ? mergeGeometries(parts) : null;
}
