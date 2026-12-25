import { randomFrom } from '../textures/noise';
import type { CellName } from './leafSheet';
import { gray, TreeBuilder, type TreeMesh } from './treeMesh';
import { add, cross, mix, sidesOf, unit, type Vec } from './vec';

/** Pohon bertajuk gumpalan. Semua ukuran dalam meter. */
export interface Broadleaf {
  seed: number;
  /** Tinggi percabangan dan jari-jari pangkal batang. */
  forkM: number;
  trunkM: number;
  /** Gumpalan daun di sekeliling, jaraknya dari batang, dan tingginya. */
  lobes: number;
  spreadM: number;
  crownM: number;
  /** Gumpalan tengah di atas gumpalan sekeliling. */
  topM: number;
  lobeM: number;
  cards: number;
  cardM: number;
  cell: CellName;
  swayM: number;
}

export type Detail = 'full' | 'simple';

interface Lobe {
  center: Vec;
  radius: number;
}

const SQUASH = 0.84;
/** Versi sederhana memakai sebagian lembar yang diperbesar. */
const SIMPLE = { keepEvery: 4, grow: 1.75 } as const;

function lobesOf({ lobes, spreadM, crownM, topM, lobeM }: Broadleaf, random: () => number): Lobe[] {
  const turn = random() * 6.3;
  const ring = Array.from({ length: lobes }, (_, i): Lobe => {
    const angle = turn + ((i + 0.5 * (random() - 0.5)) / lobes) * 2 * Math.PI;
    const out = spreadM * (0.78 + 0.44 * random());
    // Berselang-seling tinggi rendah, supaya tajuknya membulat dan tidak bertingkat.
    const y = crownM + lobeM * ((i % 2 === 0 ? 0.42 : -0.2) + 0.4 * (random() - 0.5));
    return {
      center: [Math.cos(angle) * out, y, Math.sin(angle) * out],
      radius: lobeM * (0.82 + 0.36 * random()),
    };
  });
  const top: Vec = [0.5 * spreadM * (random() - 0.5), topM, 0.5 * spreadM * (random() - 0.5)];
  return [...ring, { center: top, radius: lobeM * 1.08 }];
}

function addWood(tree: TreeBuilder, shape: Broadleaf, lobes: readonly Lobe[], detail: Detail): void {
  const { forkM, trunkM, seed } = shape;
  const random = randomFrom(seed + 500);
  const fork: Vec = [0.24 * (random() - 0.5) * forkM, forkM, 0.24 * (random() - 0.5) * forkM];
  const waist = mix([0, 0, 0], fork, 0.4);
  const isFull = detail === 'full';
  tree.tube(
    [
      [[0, -0.15, 0], trunkM * 1.45],
      [waist, trunkM],
      [fork, trunkM * 0.82],
    ],
    isFull ? 6 : 4,
    0.8,
  );
  for (const { center, radius } of lobes) {
    const end = add(center, [0, radius * 0.2, 0]);
    const bend = add(mix(fork, end, 0.5), [center[0] * 0.12, -0.12 * radius, center[2] * 0.12]);
    const path = [
      [fork, trunkM * 0.56],
      [bend, trunkM * 0.34],
      [end, trunkM * 0.1],
    ] as const;
    tree.tube(isFull ? path : [path[0], path[2]], 3, 0.68);
  }
}

/** Pohon peneduh dan tabebuya: batang bercabang ke gumpalan daun. */
export function growBroadleaf(shape: Broadleaf, detail: Detail): TreeMesh {
  const random = randomFrom(shape.seed);
  const tree = new TreeBuilder();
  const lobes = lobesOf(shape, random);
  addWood(tree, shape, lobes, detail);
  const low = shape.crownM - shape.lobeM * SQUASH;
  const high = shape.topM + shape.lobeM * SQUASH;
  const middle: Vec = [0, (low + high) / 2 - 0.2 * (high - low), 0];
  let n = 0;
  for (const { center, radius } of lobes) {
    for (let k = 0; k < shape.cards; k++) {
      const y = -0.5 + 1.5 * ((k + random()) / shape.cards);
      const turn = k * 2.39996 + random();
      const flat = Math.sqrt(Math.max(0, 1 - y * y));
      const out: Vec = [Math.cos(turn) * flat, y, Math.sin(turn) * flat];
      const reach = radius * (0.68 + 0.34 * random());
      const at = add(center, [out[0] * reach, out[1] * reach * SQUASH, out[2] * reach]);
      const facing = unit(add(out, [random() - 0.5, random() - 0.3, random() - 0.5], 1.3));
      const [u, v] = sidesOf(facing);
      const roll = random() * 6.3;
      const size = shape.cardM * (0.8 + 0.45 * random()) * 0.5 * (detail === 'full' ? 1 : SIMPLE.grow);
      const spark = 0.88 + 0.24 * random();
      if (detail === 'simple' && n++ % SIMPLE.keepEvery !== 0) continue;
      const right = add(add([0, 0, 0], u, Math.cos(roll) * size), v, Math.sin(roll) * size);
      const height = Math.min(1, Math.max(0, (at[1] - low) / (high - low)));
      tree.card({
        center: at,
        right,
        up: cross(facing, right),
        normal: add(add(unit(add(at, middle, -1)), out, 0.8), facing, 0.25),
        cell: shape.cell,
        tone: gray((0.44 + 0.62 * height ** 0.75) * spark),
      });
    }
  }
  return tree.finish(shape.swayM);
}
