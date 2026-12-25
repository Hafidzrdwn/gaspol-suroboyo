import type { TreeKind } from '../../world/treeKinds';
import { type Broadleaf, type Detail, growBroadleaf } from './broadleaf';
import { growShrub } from './shrub';
import { growColumn, growFanPalm, growPalm } from './slenderTrees';
import type { TreeMesh } from './treeMesh';

type Grow = (detail: Detail) => TreeMesh;

const RAIN_TREE = { lobeM: 2.05, cards: 23, cardM: 2.1, cell: 'fine', swayM: 0.12 } as const;
const SHADE_TREE = { lobeM: 1.3, cards: 27, cardM: 1.45, cell: 'broad', swayM: 0.1 } as const;
const TABEBUYA = { lobeM: 1.02, cards: 22, cardM: 1.25, cell: 'palmate', swayM: 0.14 } as const;

const broadleaf =
  (shape: Broadleaf): Grow =>
  (detail) =>
    growBroadleaf(shape, detail);

/** Semua bentuk per jenis. Jumlahnya harus sama dengan `TREE_FORMS`. */
export const GROWERS: Record<TreeKind, readonly Grow[]> = {
  rainTree: [
    { seed: 1, forkM: 3.1, trunkM: 0.34, lobes: 8, spreadM: 2.9, crownM: 6.7, topM: 8.2 },
    { seed: 2, forkM: 3.6, trunkM: 0.38, lobes: 7, spreadM: 2.5, crownM: 7.4, topM: 9.2 },
    { seed: 3, forkM: 2.7, trunkM: 0.31, lobes: 8, spreadM: 3.2, crownM: 6.3, topM: 7.4 },
  ].map((size) => broadleaf({ ...RAIN_TREE, ...size })),
  shadeTree: [
    { seed: 4, forkM: 2.3, trunkM: 0.18, lobes: 6, spreadM: 1.5, crownM: 4.5, topM: 5.6 },
    { seed: 5, forkM: 2.6, trunkM: 0.2, lobes: 7, spreadM: 1.7, crownM: 4.9, topM: 5.9 },
    { seed: 6, forkM: 2.2, trunkM: 0.17, lobes: 6, spreadM: 1.25, crownM: 4.9, topM: 6.2 },
  ].map((size) => broadleaf({ ...SHADE_TREE, ...size })),
  tabebuya: [
    { seed: 7, forkM: 2.4, trunkM: 0.12, lobes: 5, spreadM: 1.35, crownM: 4.6, topM: 5.5 },
    { seed: 8, forkM: 2.7, trunkM: 0.13, lobes: 6, spreadM: 1.55, crownM: 4.7, topM: 5.6 },
    { seed: 9, forkM: 2.2, trunkM: 0.11, lobes: 5, spreadM: 1.1, crownM: 4.8, topM: 6 },
    {
      seed: 10,
      forkM: 2.4,
      trunkM: 0.13,
      lobes: 6,
      spreadM: 1.45,
      crownM: 4.9,
      topM: 5.8,
      cell: 'blossom' as const,
    },
  ].map((size) => broadleaf({ ...TABEBUYA, ...size })),
  columnTree: [9, 10.5, 7.6].map((heightM, i) => (detail) => growColumn(11 + i, heightM, detail)),
  palm: [7.2, 8.6, 6.1].map((heightM, i) => (detail) => growPalm(14 + i, heightM, detail)),
  fanPalm: [0.7, 1.3, 1].map((stemM, i) => (detail) => growFanPalm(17 + i, stemM, detail)),
  shrub: [0, 0.05, 0.32].map((flowers, i) => (detail) => growShrub(20 + i, flowers, detail)),
};
