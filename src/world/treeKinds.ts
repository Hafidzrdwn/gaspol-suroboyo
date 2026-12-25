/** Jenis pohon dan jumlah bentuknya. Urutannya menentukan nomor gambar datar. */
export const TREE_FORMS = {
  rainTree: 3,
  shadeTree: 3,
  /** Bentuk terakhir sedang mekar. */
  tabebuya: 4,
  columnTree: 3,
  palm: 3,
  fanPalm: 3,
  shrub: 3,
} as const;
export type TreeKind = keyof typeof TREE_FORMS;

export const TREE_KINDS = Object.keys(TREE_FORMS) as TreeKind[];
export const BLOOM_FORM = TREE_FORMS.tabebuya - 1;
export const isTreeKind = (kind: string): kind is TreeKind => kind in TREE_FORMS;

/** Jarak tajuk dari batang (m) untuk pohon berskala 1. */
export const CROWN_M: Record<TreeKind, number> = {
  rainTree: 5,
  shadeTree: 3.1,
  tabebuya: 2.6,
  columnTree: 1.2,
  palm: 2.8,
  fanPalm: 1.5,
  shrub: 0.9,
};

/** Nomor urut satu bentuk di antara semua jenis. */
export function formIndex(kind: TreeKind, form: number): number {
  let first = 0;
  for (const other of TREE_KINDS) {
    if (other === kind) break;
    first += TREE_FORMS[other];
  }
  return first + form;
}
