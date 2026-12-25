import { randomFrom } from '../textures/noise';
import type { Detail } from './broadleaf';
import { gray, TreeBuilder, type TreeMesh } from './treeMesh';
import { add, cross, unit, type Vec } from './vec';

const TAU = 2 * Math.PI;
/** Sudut emas, supaya daun berurutan tidak pernah searah. */
const GOLDEN = 2.39996;
const around = (angle: number, out: number, y: number): Vec => [
  Math.cos(angle) * out,
  y,
  Math.sin(angle) * out,
];

/** Glodokan tiang: daun panjang menggantung rapat di batang lurus. */
export function growColumn(seed: number, heightM: number, detail: Detail): TreeMesh {
  const random = randomFrom(seed);
  const tree = new TreeBuilder();
  const isFull = detail === 'full';
  const lean = around(random() * TAU, 0.25, heightM);
  tree.tube(
    [
      [[0, -0.15, 0], 0.17],
      [lean, 0.04],
    ],
    isFull ? 5 : 3,
    0.75,
  );
  const cards = isFull ? 130 : 40;
  const grow = isFull ? 1 : 1.5;
  const from = 1.7;
  for (let k = 0; k < cards; k++) {
    const share = (k + random()) / cards;
    const y = from + share * (heightM - from);
    const reach =
      (0.18 + 0.78 * (1 - share) ** 0.55) * Math.min(1, 0.5 + share * 6) * (0.75 + 0.4 * random());
    const angle = k * GOLDEN + random();
    const out = around(angle, 1, 0);
    const half = (0.42 + 0.26 * (1 - share)) * (0.85 + 0.3 * random()) * grow;
    const up = unit(add([0, 1, 0], out, -0.42));
    const side: Vec = [-out[2], 0, out[0]];
    tree.card({
      center: add(add([0, 0, 0], lean, y / heightM), out, reach * 0.72),
      right: add([0, 0, 0], unit(add(side, out, 0.8 * (random() - 0.5))), half),
      up: add([0, 0, 0], up, half * 1.25),
      normal: add(out, [0, 0.35, 0]),
      cell: 'droop',
      tone: gray((0.55 + 0.4 * share) * (0.82 + 0.36 * random())),
    });
  }
  return tree.finish(0.12);
}

interface Frond {
  top: Vec;
  angle: number;
  /** Sudut keluar dari mendatar, lalu seberapa jauh ia melengkung turun. */
  rise: number;
  droop: number;
  lengthM: number;
  shade: number;
}

const FROND_HALF_M = 0.46;
/** Anak daun terlipat ke bawah seperti huruf V terbalik. */
const FOLD = 0.62;

/** Pelepah melengkung dari dua belahan. */
function addFrond(
  tree: TreeBuilder,
  { top, angle, rise, droop, lengthM, shade }: Frond,
  pieces: number,
): void {
  const side: Vec = [-Math.sin(angle), 0, Math.cos(angle)];
  let at = top;
  let last: number[] = [];
  for (let n = 0; n <= pieces; n++) {
    const share = n / pieces;
    const lift = rise - droop * share;
    const ahead: Vec = [Math.cos(angle) * Math.cos(lift), Math.sin(lift), Math.sin(angle) * Math.cos(lift)];
    const up = cross(side, ahead);
    const normal: Vec = up[1] < 0 ? [-up[0], -up[1], -up[2]] : up;
    const edge = (sign: number) => add(add(at, side, sign * FROND_HALF_M), normal, -FOLD * FROND_HALF_M);
    const tone = gray(shade * (0.7 + 0.4 * share));
    const leaning = (sign: number) => add(normal, side, sign * 0.7);
    const row = [
      tree.vertex(edge(-1), leaning(-1), 'frond', share, 0, tone),
      tree.vertex(at, normal, 'frond', share, 0.5, tone),
      tree.vertex(edge(1), leaning(1), 'frond', share, 1, tone),
    ];
    if (n > 0) {
      tree.quad(last[0]!, row[0]!, row[1]!, last[1]!);
      tree.quad(last[1]!, row[1]!, row[2]!, last[2]!);
    }
    last = row;
    at = add(at, ahead, lengthM / pieces);
  }
}

/** Palem tinggi berpelepah melengkung. */
export function growPalm(seed: number, heightM: number, detail: Detail): TreeMesh {
  const random = randomFrom(seed);
  const tree = new TreeBuilder();
  const isFull = detail === 'full';
  const bend = random() * TAU;
  const spine = (share: number) => around(bend, 0.55 * share ** 2, share * heightM);
  const rings = isFull ? [0.08, 0.35, 0.65, 1] : [0.5, 1];
  tree.tube(
    [[[0, -0.15, 0], 0.27], ...rings.map((share): [Vec, number] => [spine(share), 0.19 - 0.07 * share])],
    isFull ? 6 : 4,
    0.95,
  );
  const fronds = isFull ? 17 : 10;
  for (let k = 0; k < fronds; k++) {
    const share = k / (fronds - 1);
    addFrond(
      tree,
      {
        top: spine(1),
        angle: k * GOLDEN + 0.3 * random(),
        rise: 1.25 - 1.5 * share + 0.2 * random(),
        droop: 1.1 + 0.7 * random(),
        lengthM: 2.7 + 0.6 * random(),
        shade: 1.02 - 0.32 * share,
      },
      isFull ? 5 : 3,
    );
  }
  return tree.finish(0.2);
}

/** Palem kipas pendek di trotoar Tunjungan. */
export function growFanPalm(seed: number, stemM: number, detail: Detail): TreeMesh {
  const random = randomFrom(seed);
  const tree = new TreeBuilder();
  tree.tube(
    [
      [[0, -0.15, 0], 0.17],
      [[0, stemM, 0], 0.12],
    ],
    detail === 'full' ? 6 : 4,
    0.8,
  );
  const leaves = detail === 'full' ? 20 : 11;
  for (let k = 0; k < leaves; k++) {
    const share = k / (leaves - 1);
    const lift = 1.45 - 1.75 * share + 0.15 * random();
    const angle = k * GOLDEN + 0.4 * random();
    const ahead: Vec = [Math.cos(angle) * Math.cos(lift), Math.sin(lift), Math.sin(angle) * Math.cos(lift)];
    const side: Vec = [-Math.sin(angle), 0, Math.cos(angle)];
    const half = 0.66 + 0.14 * random();
    tree.card({
      center: add([0, stemM, 0], ahead, half),
      right: add([0, 0, 0], side, half),
      up: add([0, 0, 0], ahead, half),
      normal: add(cross(ahead, side), [0, 1.2, 0]),
      cell: 'fan',
      tone: gray((1.05 - 0.42 * share) * (0.88 + 0.24 * random())),
    });
  }
  return tree.finish(0.05);
}
