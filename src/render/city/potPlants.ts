import { BufferGeometry, Float32BufferAttribute } from 'three';
import { hash } from '../textures/noise';
import { block, lowered, post } from './furnitureShapes';
import { bush } from './plantShapes';
import { painted } from './propShapes';

type Vec = readonly [x: number, y: number, z: number];

const LEAF = '#3f7a34';
const FRESH = '#86ad48';
const PALM = '#2f5f2a';
const PALM_TIP = '#5d8a3a';
const SOIL = '#3a2d22';

/** Pot bundar bertanah. */
const pot = ([x, y, z]: Vec, height: number, foot: number, rim: number, color: string) => [
  post([x, y, z], [x, y + height, z], foot, rim, color, 7),
  post([x, y + height - 0.03, z], [x, y + height + 0.005, z], rim * 0.86, rim * 0.86, SOIL, 7),
];

/** Daun panjang yang melengkung turun, terlihat dari dua sisi. */
function frond([x, y, z]: Vec, turn: number, reach: number, rise: number, width: number) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const along = (share: number, up: number, half: number) =>
    [-half, half].map((w) => [x + c * reach * share - s * w, y + up, z + s * reach * share + c * w]);
  const [root, middle, tip] = [
    along(0, 0, width * 0.16),
    along(0.45, rise, width / 2),
    along(1, rise * 0.55, width * 0.06),
  ] as const;
  const points = [
    [root, middle],
    [middle, tip],
  ].flatMap(([from, to]) => {
    const [a, b, c, d] = [...from!, ...to!];
    return [a, b, d, a, d, c, a, d, b, a, c, d].flatMap((corner) => corner!);
  });
  const leaf = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3));
  const up = Array.from({ length: points.length / 3 }, () => [c * 0.3, 0.92, s * 0.3]).flat();
  return painted(leaf.setAttribute('normal', new Float32BufferAttribute(up, 3)), PALM, PALM_TIP, 0, 0.9);
}

const crown = (at: Vec, count: number, reach: number, rise: number, width: number, salt: number) =>
  Array.from({ length: count }, (_, i) =>
    frond(
      at,
      (i / count) * 2 * Math.PI + hash(i, salt, 3),
      reach * (0.75 + 0.35 * hash(i, salt, 4)),
      rise * (0.6 + 0.6 * hash(i, salt, 5)),
      width,
    ),
  );

/** Lidah mertua atau lidah buaya: bilah tegak di pot kecil. */
const blades = ([x, y, z]: Vec, count: number, height: number) =>
  Array.from({ length: count }, (_, i) => {
    const turn = i * 2.4;
    const [dx, dz] = [Math.cos(turn) * 0.1, Math.sin(turn) * 0.1];
    const tip = y + height * (0.75 + 0.25 * (i % 3));
    return painted(post([x, y, z], [x + dx, tip, z + dz], 0.035, 0.005, '#fff', 3), '#33602f', '#a9b95a');
  });

const banana = () => [
  ...pot([0, 0, 0], 0.46, 0.22, 0.32, '#dcdccb'),
  post([0, 0.42, 0], [0.03, 1.15, 0], 0.07, 0.045, '#8f9a52', 5),
  ...crown([0.03, 1.12, 0], 8, 0.72, 0.6, 0.24, 1),
  ...pot([-0.02, 0, 0.44], 0.24, 0.1, 0.14, '#2a2c2d'),
  ...blades([-0.02, 0.24, 0.44], 5, 0.42),
];

const palms = () => [
  ...pot([0, 0, -0.18], 0.4, 0.2, 0.25, '#2d66a8'),
  ...crown([0, 0.42, -0.18], 13, 0.62, 0.8, 0.07, 2),
  ...pot([0.03, 0, 0.36], 0.28, 0.12, 0.17, '#a4543a'),
  ...bush(0.42, 0.2, LEAF, FRESH, 16).map((part) => part.translate(0.03, 0, 0.36)),
];

const shrubs = () => [
  ...pot([0, 0, 0.16], 0.4, 0.2, 0.27, '#3c8a5c'),
  post([0, 0.38, 0.16], [0, 1, 0.16], 0.022, 0.018, '#5f4a34', 4),
  ...bush(1.15, 0.4, LEAF, '#6f9a3f', 38).map((part) => part.scale(1, 1.05, 1).translate(0, 0, 0.12)),
  ...pot([0, 0, -0.38], 0.26, 0.13, 0.15, '#d9b52c'),
  ...blades([0, 0.26, -0.38], 6, 0.36),
];

const bed = () => [
  block([0.4, 0.5, 1.25], [0, 0.2, 0], '#dbd7cb'),
  block([0.46, 0.06, 1.31], [0, 0.46, 0], '#8c8a84'),
  ...[-0.34, 0.3].flatMap((z, i) =>
    bush(0.72, 0.36, i ? '#5d8f35' : LEAF, i ? '#b9c24a' : FRESH, 26).map((part) => part.translate(0, 0, z)),
  ),
];

const POTS = { 5: banana, 6: palms, 7: shrubs, 8: bed } as const;
export type PotForm = keyof typeof POTS;
export const isPotForm = (form: number): form is PotForm => form in POTS;

/** Pot kampung: 5 pisang di pot putih, 6 palem di pot biru, 7 perdu tinggi, 8 bak tanam semen. */
export const potPlant = (form: PotForm) => lowered(POTS[form]());
