import { type BufferGeometry, TorusGeometry } from 'three';
import { box, rod, slab, type Vec3 } from '../vehicles/shapes';
import { painted } from './propShapes';

const STEEL = '#8d959a';
const RUBBER = '#1d1f21';
const GLASS = '#bcd3d6';
const WARM = '#ffe2a6';
const TABLE = '#c9a878';

const block = (size: Vec3, center: Vec3, color: string, top = color) =>
  painted(box(size, center), color, top);
const post = (from: Vec3, to: Vec3, radius: number, color: string) =>
  painted(rod(from, to, radius, radius, 5), color);
/** Bentuk samping dari titik `x,y`, ditebalkan ke kiri dan kanan. */
const plate = (outline: string, width: number, color: string, bevel = 0) => {
  const points = outline.split(' ').map((point) => point.split(',').map(Number) as [number, number]);
  return painted(slab(points, width, bevel), color);
};
/** Roda sepeda di bidang samping benda, porosnya sepanjang X. */
const wheel = (radius: number, [x, y, z]: Vec3, thick = 0.03) => [
  painted(new TorusGeometry(radius - thick, thick, 3, 12).rotateY(Math.PI / 2).translate(x, y, z), RUBBER),
  painted(box([0.015, 2 * radius - 0.06, 0.03], [x, y, z]), STEEL),
  painted(box([0.015, 0.03, 2 * radius - 0.06], [x, y, z]), STEEL),
];

const CARTS = [
  { body: '#2563a8', trim: '#f3efe2', roof: '#2f73c4' },
  { body: '#e2b322', trim: '#2f7d43', roof: '#3b8f4d' },
  { body: '#b9232b', trim: '#f6e7b5', roof: '#c9c4b8' },
] as const;

/** Gerobak kaki lima: laci kayu, etalase kaca, atap, dan dua roda sepeda. Muka jualnya ke +X. */
export function cart(form: number): BufferGeometry[] {
  const { body, trim, roof } = CARTS[form]!;
  const corners = [-0.36, 0.36].flatMap((x) => [-0.78, 0.78].map((z) => [x, z] as const));
  return [
    block([0.78, 0.5, 1.6], [0, 0.72, 0], body),
    block([0.8, 0.07, 1.64], [0, 1, 0], trim),
    block([0.8, 0.06, 1.62], [0, 0.5, 0], trim),
    block([0.6, 0.55, 0.95], [0, 1.31, -0.3], GLASS),
    painted(box([0.5, 0.06, 0.85], [0, 1.1, -0.3]), '#a8652c'),
    painted(box([0.46, 0.05, 0.8], [0, 1.32, -0.3]), '#d8a23c'),
    painted(rod([0, 1.03, 0.5], [0, 1.22, 0.5], 0.2, 0.22, 8), STEEL),
    painted(box([0.05, 0.05, 0.9], [0, 2.02, 0]), WARM, WARM, 3),
    ...corners.map(([x, z]) => post([x, 1, z], [x, 2.1, z], 0.022, trim)),
    plate('-0.62,2.08 0.72,2.2 0.72,2.24 -0.62,2.12', 1.95, roof),
    block([0.03, 0.22, 1.9], [0.7, 2.1, 0], trim),
    ...wheel(0.32, [-0.43, 0.32, 0.2]),
    ...wheel(0.32, [0.43, 0.32, 0.2]),
    post([-0.3, 0, -0.7], [-0.3, 0.5, -0.7], 0.025, trim),
    post([0.3, 0, -0.7], [0.3, 0.5, -0.7], 0.025, trim),
    post([0, 0.85, 0.8], [0, 0.95, 1.15], 0.025, STEEL),
  ];
}

const TARPS = ['#2a6fb8', '#d9622a', '#3d7f4f'] as const;
const SACHETS = ['#c2333a', '#e3b63a', '#3f7fb5', '#e7e4dc'] as const;
const JARS = ['#c2333a', '#e3b63a', '#7d5a38'] as const;

/** Tenda warung: terpal kendur sampai ke samping, meja dan bangku panjang, toples, teko, dan jajan gantung. */
export function tent(form: number): BufferGeometry[] {
  const tarp = TARPS[form]!;
  const posts = [
    [-0.95, 2.15],
    [0.95, 2.45],
  ].flatMap(([x, y]) => [-1.5, 1.5].map((z) => post([x!, 0, z], [x!, y!, z], 0.03, STEEL)));
  const roof =
    '-1.35,1.82 -0.95,2.17 0,2.24 0.95,2.47 1.4,2.36 1.4,2.39 0.95,2.51 0,2.28 -0.95,2.21 -1.35,1.86';
  return [
    ...posts,
    plate(roof, 3.35, tarp),
    block([0.02, 1.25, 3.1], [-1, 1.5, 0], tarp),
    ...[-1.6, 1.6].map((z) => block([1.7, 0.55, 0.02], [-0.1, 1.98, z], tarp)),
    block([0.6, 0.05, 2.5], [0.15, 0.78, 0], TABLE),
    ...[-1.1, 1.1].map((z) => block([0.5, 0.76, 0.05], [0.15, 0.38, z], '#7d5a38')),
    block([0.26, 0.04, 2.3], [-0.45, 0.46, 0], TABLE),
    ...[-0.9, 0.9].map((z) => block([0.22, 0.44, 0.05], [-0.45, 0.22, z], '#7d5a38')),
    painted(rod([0.15, 0.8, -0.9], [0.15, 1.05, -0.9], 0.17, 0.12, 8), STEEL),
    ...[-0.5, -0.25, 0].map((z, n) =>
      painted(rod([0.2, 0.8, z], [0.2, 1.03, z], 0.09, 0.09, 6), GLASS, JARS[n]),
    ),
    painted(box([0.3, 0.32, 0.5], [0.15, 0.97, 0.65]), GLASS, '#d8a23c'),
    ...[-1.1, -0.8, -0.35, 0, 0.45, 0.8, 1.15].map((z, n) =>
      block([0.03, 0.34 + 0.08 * (n % 3), 0.13], [0.6, 1.98 - 0.04 * (n % 3), z], SACHETS[n % 4]!),
    ),
    ...[-0.6, 0.65].map((z) => painted(box([0.1, 0.13, 0.1], [0.85, 2.02, z]), WARM, WARM, 3)),
  ];
}

const BECAKS = [
  { body: '#c22a2f', hood: '#1f4fa3', trim: '#f0c531' },
  { body: '#1d7a56', hood: '#d8a01f', trim: '#e8e2d0' },
] as const;

/** Becak Surabaya: penumpang di depan di antara dua roda, pengayuh di belakang. Hadap +X. */
export function becak(form: number): BufferGeometry[] {
  const { body, hood, trim } = BECAKS[form]!;
  const side = (z: number) =>
    wheel(0.33, [0, 0.33, 0]).map((part) => part.rotateY(Math.PI / 2).translate(0.55, 0, z));
  const ribs = [-0.5, 0.5].map((z) => post([0.1, 0.8, z], [0.25, 1.75, z], 0.02, STEEL));
  return [
    ...side(0.56),
    ...side(-0.56),
    ...wheel(0.33, [0, 0.33, 0]).map((part) => part.rotateY(Math.PI / 2).translate(-1.05, 0, 0)),
    plate('0.1,0.42 1,0.42 1.1,0.62 0.85,0.66 0.8,0.52 0.3,0.56 0.12,1.1 0,1.1', 0.95, body),
    block([0.5, 0.1, 0.9], [0.45, 0.64, 0], '#2a2523'),
    block([0.62, 0.05, 1], [0.5, 0.42, 0], trim),
    ...ribs,
    plate('0,1.62 0.15,1.82 0.6,1.9 1,1.78 1,1.74 0.6,1.85 0.18,1.77 0.04,1.6', 1.05, hood),
    plate('0,1.1 0.04,1.62 0.02,1.62 -0.02,1.1', 1, hood),
    post([0.1, 0.5, 0], [-1.05, 0.4, 0], 0.03, trim),
    post([-0.62, 0.35, 0], [-0.7, 1, 0], 0.025, trim),
    block([0.26, 0.07, 0.17], [-0.7, 1.03, 0], RUBBER),
    post([-0.12, 1.12, -0.42], [-0.12, 1.12, 0.42], 0.018, STEEL),
  ];
}

const BIKES = ['#1c1e22', '#b3202a', '#e7e4dc', '#1f4f9c'] as const;

/** Motor parkir yang disederhanakan, berdiri dengan standar samping. Hadap +X. */
export function parkedBike(form: number): BufferGeometry[] {
  const paint = BIKES[form]!;
  const rim = (x: number) => [
    painted(rod([x, 0.27, -0.032], [x, 0.27, 0.032], 0.27, 0.27, 9), RUBBER),
    painted(rod([x, 0.27, -0.036], [x, 0.27, 0.036], 0.17, 0.17, 6), STEEL),
  ];
  const parts = [
    ...rim(0.62),
    ...rim(-0.62),
    plate('-0.85,0.62 -0.3,0.42 0.1,0.28 0.36,0.3 0.3,0.42 0,0.44 -0.18,0.72 -0.9,0.76', 0.26, paint, 0.02),
    plate('-0.84,0.74 -0.14,0.7 -0.1,0.78 -0.45,0.82 -0.84,0.86', 0.25, '#17181a', 0.02),
    plate('0.34,0.3 0.46,0.36 0.44,0.92 0.36,1.02 0.28,0.9', 0.3, paint, 0.02),
    post([0.62, 0.27, 0.06], [0.4, 0.9, 0.04], 0.025, STEEL),
    plate('0.42,0.52 0.8,0.5 0.86,0.54 0.44,0.6', 0.11, paint),
    post([0.34, 1.02, -0.32], [0.34, 1.02, 0.32], 0.018, RUBBER),
    ...[-0.24, 0.24].map((z) => block([0.02, 0.09, 0.12], [0.34, 1.16, z], RUBBER)),
    block([0.05, 0.1, 0.14], [0.45, 0.84, 0], '#f2ead2'),
    block([0.05, 0.07, 0.15], [-0.9, 0.72, 0], '#c42026'),
    post([-0.7, 0.4, -0.14], [-0.2, 0.3, -0.14], 0.045, STEEL),
  ];
  return parts.map((part) => part.rotateX(0.12));
}
