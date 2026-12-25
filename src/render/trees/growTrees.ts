import { TREE_KINDS, type TreeKind } from '../../world/treeKinds';
import {
  FLAT_CELL_PX,
  FLAT_COLUMNS,
  type FlatSheet,
  type Frame,
  flatten,
  frameOf,
  VIEWS,
} from './flattenTree';
import { paintSheet, SHEET } from './leafSheet';
import { type MipLevel, mipChain } from './mipChain';
import { GROWERS } from './treeForms';
import type { TreeMesh } from './treeMesh';

export const LEAF_CUTOFF = 0.42;
const LEAF_LEVELS = 6;
const FLAT_LEVELS = 5;
/** Tingkat tekstur daun yang ukuran pikselnya mirip dengan petak gambar datar. */
const FLAT_READS_LEVEL = 3;
/** Hijau tua di sela gambar, supaya tepi yang diperkecil tidak menghitam. */
const FLAT_BACK = [58, 78, 34, 0] as const;

export interface GrownForm {
  kind: TreeKind;
  full: TreeMesh;
  simple: TreeMesh;
  frame: Frame;
}

/** Semua yang dibutuhkan untuk menggambar pohon. Hasilnya selalu sama. */
export interface Nursery {
  /** Urutannya sama dengan `formIndex`. */
  forms: GrownForm[];
  leaves: MipLevel[];
  flat: MipLevel[];
  tookMs: number;
}

function flattenAll(forms: readonly GrownForm[], leaves: MipLevel): FlatSheet {
  const width = FLAT_COLUMNS * FLAT_CELL_PX;
  const height = Math.ceil((forms.length * VIEWS) / FLAT_COLUMNS) * FLAT_CELL_PX;
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set(FLAT_BACK, i);
  const sheet: FlatSheet = { data, width, height, cutoff: LEAF_CUTOFF };
  forms.forEach(({ full, frame }, n) => {
    for (let view = 0; view < VIEWS; view++) flatten(full, frame, view, leaves, sheet, n * VIEWS + view);
  });
  return sheet;
}

export function growTrees(): Nursery {
  const start = performance.now();
  const forms = TREE_KINDS.flatMap((kind) =>
    GROWERS[kind].map((grow): GrownForm => {
      const full = grow('full');
      return { kind, full, simple: grow('simple'), frame: frameOf(full) };
    }),
  );
  const leaves = mipChain({ data: paintSheet(), ...SHEET }, LEAF_LEVELS, LEAF_CUTOFF);
  const flat = mipChain(flattenAll(forms, leaves[FLAT_READS_LEVEL]!), FLAT_LEVELS, LEAF_CUTOFF);
  return { forms, leaves, flat, tookMs: performance.now() - start };
}
