import {
  type BufferGeometry,
  CircleGeometry,
  PlaneGeometry,
  RingGeometry,
  Shape,
  ShapeGeometry,
} from 'three';
import { POST_SIGNS, type PostSign } from '../../world/mapFormat';
import { rod } from '../vehicles/shapes';
import { painted } from './propShapes';

const POLE = '#8b949a';
const BACK = '#9aa2a6';
const WHITE = '#f6f5f0';
const RED = '#c8202b';
const BLUE = '#1b56a8';
const BLACK = '#16181a';
const FACE_Y_M = 2.3;
const DISC_M = 0.31;
/** Rambu terpasang ratusan, jadi lingkarannya bersegi secukupnya. */
const DISC_SIDES = 14;
/** Lapisan gambar rambu, cukup renggang supaya tidak berkedip dari jauh. */
const LAYER_M = 0.012;

/** Digambar menghadap +Z, lalu diputar supaya mukanya ke +X. `layer` 1 paling belakang. */
const facing = (flat: BufferGeometry, layer: number, color: string) =>
  painted(flat.rotateY(Math.PI / 2).translate(0.045 + layer * LAYER_M, FACE_Y_M, 0), color);
const disc = (radius: number, layer: number, color: string) =>
  facing(new CircleGeometry(radius, DISC_SIDES), layer, color);
const ring = (color: string) => facing(new RingGeometry(DISC_M * 0.82, DISC_M, DISC_SIDES), 2, color);
const bar = (w: number, h: number, x: number, y: number, layer: number, color: string, turn = 0) =>
  facing(new PlaneGeometry(w, h).rotateZ(turn).translate(x, y, 0), layer, color);
const slash = () => bar(DISC_M * 1.75, 0.055, 0, 0, 4, RED, -Math.PI / 4);

const outline = (points: ReadonlyArray<readonly [number, number]>) => {
  const shape = new Shape();
  for (const [i, [x, y]] of points.entries()) i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y);
  return new ShapeGeometry(shape);
};
const arrowUp = (layer: number) => [
  bar(0.09, 0.32, 0, -0.06, layer, WHITE),
  facing(
    outline([
      [-0.14, 0.06],
      [0.14, 0.06],
      [0, 0.24],
    ]),
    layer,
    WHITE,
  ),
];

/** Huruf P dan S dari batang lurus, seperti cat semprot cetakan. */
const letterP = () => [
  bar(0.06, 0.34, -0.07, 0, 3, BLACK),
  bar(0.16, 0.05, 0.01, 0.145, 3, BLACK),
  bar(0.16, 0.05, 0.01, 0, 3, BLACK),
  bar(0.055, 0.17, 0.085, 0.072, 3, BLACK),
];
const letterS = () => [
  ...[0.145, 0, -0.145].map((y) => bar(0.2, 0.05, 0, y, 3, BLACK)),
  bar(0.055, 0.17, -0.075, 0.072, 3, BLACK),
  bar(0.055, 0.17, 0.075, -0.072, 3, BLACK),
];
const digits40 = () => [
  bar(0.045, 0.15, -0.15, 0.06, 3, BLACK),
  bar(0.045, 0.26, -0.045, 0, 3, BLACK),
  bar(0.15, 0.04, -0.09, -0.02, 3, BLACK),
  ...[0.045, 0.15].map((x) => bar(0.04, 0.26, x, 0, 3, BLACK)),
  ...[-0.11, 0.11].map((y) => bar(0.14, 0.04, 0.098, y, 3, BLACK)),
];
const walker = () => [
  facing(new CircleGeometry(0.035, 8).translate(0, 0.07, 0), 4, BLACK),
  bar(0.05, 0.12, 0, -0.03, 4, BLACK, 0.15),
  bar(0.03, 0.14, -0.045, -0.13, 4, BLACK, -0.4),
  bar(0.03, 0.14, 0.045, -0.13, 4, BLACK, 0.4),
];

const FACES: Record<PostSign, () => BufferGeometry[]> = {
  noParking: () => [disc(DISC_M, 1, WHITE), ring(RED), ...letterP(), slash()],
  noStopping: () => [disc(DISC_M, 1, WHITE), ring(RED), ...letterS(), slash()],
  limit40: () => [disc(DISC_M, 1, WHITE), ring(RED), ...digits40()],
  noEntry: () => [disc(DISC_M, 1, RED), bar(0.42, 0.11, 0, 0, 2, WHITE)],
  oneWay: () => [disc(DISC_M, 1, BLUE), ...arrowUp(2)],
  crossing: () => [
    bar(0.6, 0.6, 0, 0, 1, BLUE),
    facing(
      outline([
        [-0.25, -0.22],
        [0.25, -0.22],
        [0, 0.22],
      ]),
      2,
      WHITE,
    ),
    ...walker(),
  ],
};

export function roadSign(form: number): BufferGeometry[] {
  const sign = POST_SIGNS[form]!;
  const back = sign === 'crossing' ? new PlaneGeometry(0.6, 0.6) : new CircleGeometry(DISC_M, DISC_SIDES);
  return [
    painted(rod([0, -0.1, 0], [0, FACE_Y_M + 0.32, 0], 0.035, 0.035, 4), POLE),
    painted(back.rotateY(-Math.PI / 2).translate(0.045, FACE_Y_M, 0), BACK),
    ...FACES[sign](),
  ];
}

const FLAG_COLORS = [
  { cloth: '#cf1f2a', edge: '#f7f5ef' },
  { cloth: '#1d5fb4', edge: '#f4c81f' },
] as const;
const FLAG_SWAY_M = 0.09;

/** Kain melengkung dari tiang, makin ke ujung makin bergoyang. */
function cloth(inset: number, thick: number, color: string): BufferGeometry[] {
  const edge = [
    [0, 0.9],
    [0.62, 1.05],
    [0.66, 2.4],
    [0.6, 3.6],
    [0.42, 4.3],
    [0, 4.75],
  ] as const;
  const outlineOf = edge.map(([x, y]) => [Math.max(0.03, x - inset), y + (y < 2 ? inset : -inset)] as const);
  // Dua muka tanpa sisi samping. Dari belakang bentuknya dicerminkan lalu diputar kembali.
  const front = outline(outlineOf).translate(0, 0, thick);
  const back = outline(outlineOf.map(([x, y]) => [-x, y] as const));
  const faces = [front, back.rotateY(Math.PI).translate(0, 0, -thick)];
  return faces.map((face) => {
    const geometry = painted(face, color);
    const [position, traits] = [geometry.getAttribute('position'), geometry.getAttribute('traits')];
    for (let i = 0; i < position.count; i++) traits.setX(i, (position.getX(i) / 0.66) * FLAG_SWAY_M);
    return geometry;
  });
}

/** Umbul-umbul, sejajar jalan. */
export function flag(form: number): BufferGeometry[] {
  const { cloth: color, edge } = FLAG_COLORS[form]!;
  return [
    painted(rod([0, -0.1, 0], [0, 4.85, 0], 0.03, 0.018, 3), '#d8cfae'),
    ...cloth(0, 0.006, edge),
    ...cloth(0.09, 0.018, color),
  ];
}
