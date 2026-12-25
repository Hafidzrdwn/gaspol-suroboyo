import { randomFrom } from '../textures/noise';
import type { Detail } from './broadleaf';
import { gray, TreeBuilder, type TreeMesh } from './treeMesh';
import { add, cross, sidesOf, unit, type Vec } from './vec';

/** Separuh ukuran satu ruas pagar tanaman: memanjang, tinggi, dan tebal. */
const HALF_M: Vec = [0.92, 0.42, 0.34];
/** Rona bunga bugenvil di sela daun. */
const FLOWER = [0.86, 0.2, 0.46] as const;

/** Bagian dalam yang gelap, supaya pagar tidak tembus pandang. */
function addCore(tree: TreeBuilder): void {
  const [x, y, z] = [HALF_M[0] * 0.8, HALF_M[1] * 1.45, HALF_M[2] * 0.72];
  const corner = (sx: number, high: number, sz: number) =>
    tree.vertex([sx * x, high * y, sz * z], [sx, high, sz], 'bark', 0.5, 0.5, [0.13, 0.27, 0.07]);
  const [low, top] = [0, 1].map((high) => [
    corner(-1, high, -1),
    corner(1, high, -1),
    corner(1, high, 1),
    corner(-1, high, 1),
  ]) as [number[], number[]];
  for (let i = 0; i < 4; i++) tree.quad(low[i]!, low[(i + 1) % 4]!, top[(i + 1) % 4]!, top[i]!);
  tree.quad(top[0]!, top[1]!, top[2]!, top[3]!);
}

/** Satu ruas pagar tanaman, memanjang ke arah X. `flowers` bagian lembar yang berbunga. */
export function growShrub(seed: number, flowers: number, detail: Detail): TreeMesh {
  const random = randomFrom(seed);
  const tree = new TreeBuilder();
  addCore(tree);
  const cards = detail === 'full' ? 56 : 20;
  const size = detail === 'full' ? 0.3 : 0.46;
  for (let k = 0; k < cards; k++) {
    // Sepertiga di atas, sisanya di kedua sisi sampai ke tanah.
    const side = (k % 3) - 1;
    const out: Vec = [0.35 * (random() - 0.5), side === 0 ? 1 : 0.15, side];
    const at: Vec = [
      HALF_M[0] * (2 * ((k + random()) / cards) - 1),
      HALF_M[1] * (side === 0 ? 1.7 : 0.35 + 1.25 * random()),
      HALF_M[2] * (side === 0 ? random() - 0.5 : side * 0.9),
    ];
    const facing = unit(add(out, [random() - 0.5, random() - 0.5, random() - 0.5], 0.9));
    const [u, v] = sidesOf(facing);
    const roll = random() * 6.3;
    const half = size * (0.8 + 0.4 * random());
    const right = add(add([0, 0, 0], u, Math.cos(roll) * half), v, Math.sin(roll) * half);
    const isFlower = random() < flowers;
    const light = (0.5 + 0.42 * (at[1] / (2 * HALF_M[1]))) * (0.85 + 0.3 * random());
    tree.card({
      center: at,
      right,
      up: cross(facing, right),
      normal: add(out, [0, 0.4, 0]),
      cell: isFlower ? 'blossom' : 'broad',
      tone: isFlower ? [FLOWER[0], FLOWER[1], FLOWER[2]] : gray(light),
    });
  }
  return tree.finish(0.03);
}
