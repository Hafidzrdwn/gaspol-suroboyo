import { Vector4 } from 'three';
import { BAY_M, FACADE_KINDS, type FacadeKind } from '../../world/facades';

/** Isi lantai dasar yang menghadap jalan. */
const GROUND = { windows: 0, shops: 1, gates: 2, lobby: 3, home: 4, store: 5 } as const;

/** Kotak bukaan di dalam satu kolom dan satu lantai, 0 sampai 1. */
type Box = readonly [left: number, bottom: number, right: number, top: number];

interface WallLook {
  window: Box;
  ground: Box;
  groundIs: keyof typeof GROUND;
  /** Kotak kaca ke samping dan ke atas. */
  panes: readonly [across: number, up: number];
  /** Kaca masuk ke dalam dinding sejauh ini. */
  recessM: number;
  glass: readonly [r: number, g: number, b: number];
  /** Bagian kolom yang berjendela, sisanya dinding polos. */
  filled: number;
  /** Noda hujan dan kusam. */
  grime: number;
  /** 1 kalau di balik kaca `store` ada rak barang, bukan meja makan. */
  shelves?: number;
}

const LOOKS: Record<FacadeKind, WallLook> = {
  house: {
    window: [0.24, 0.3, 0.76, 0.76],
    ground: [0.22, 0.28, 0.78, 0.74],
    groundIs: 'home',
    panes: [3, 1],
    recessM: 0.12,
    glass: [0.05, 0.06, 0.06],
    filled: 0.7,
    grime: 0.7,
  },
  oldShop: {
    window: [0.17, 0.28, 0.83, 0.78],
    ground: [0.05, 0, 0.95, 0.8],
    groundIs: 'shops',
    panes: [4, 2],
    recessM: 0.18,
    glass: [0.045, 0.055, 0.06],
    filled: 0.88,
    grime: 1,
  },
  newShop: {
    window: [0.07, 0.2, 0.93, 0.86],
    ground: [0.04, 0, 0.96, 0.84],
    groundIs: 'shops',
    panes: [2, 1],
    recessM: 0.12,
    glass: [0.05, 0.09, 0.11],
    filled: 0.95,
    grime: 0.4,
  },
  colonial: {
    window: [0.13, 0.17, 0.87, 0.86],
    ground: [0.07, 0, 0.93, 0.9],
    groundIs: 'shops',
    panes: [4, 3],
    recessM: 0.28,
    glass: [0.04, 0.05, 0.055],
    filled: 1,
    grime: 0.4,
  },
  artDeco: {
    window: [0.04, 0.17, 0.96, 0.86],
    ground: [0.05, 0, 0.95, 0.9],
    groundIs: 'shops',
    panes: [3, 3],
    recessM: 0.2,
    glass: [0.05, 0.065, 0.07],
    filled: 1,
    grime: 0.42,
  },
  office: {
    window: [0, 0.3, 1, 0.84],
    ground: [0.02, 0, 0.98, 0.88],
    groundIs: 'lobby',
    panes: [2, 1],
    recessM: 0.22,
    glass: [0.035, 0.09, 0.15],
    filled: 1,
    grime: 0.6,
  },
  glassTower: {
    window: [0, 0.14, 1, 1],
    ground: [0.02, 0, 0.98, 0.94],
    groundIs: 'lobby',
    panes: [2, 1],
    recessM: 0.05,
    glass: [0.05, 0.12, 0.17],
    filled: 1,
    grime: 0.1,
  },
  hotel: {
    window: [0.14, 0.04, 0.86, 0.8],
    ground: [0.04, 0, 0.96, 0.86],
    groundIs: 'lobby',
    panes: [3, 1],
    recessM: 0.35,
    glass: [0.05, 0.07, 0.085],
    filled: 1,
    grime: 0.35,
  },
  warehouse: {
    window: [0.2, 0.55, 0.8, 0.76],
    ground: [0.16, 0, 0.84, 0.94],
    groundIs: 'gates',
    panes: [5, 1],
    recessM: 0.15,
    glass: [0.05, 0.06, 0.06],
    filled: 0.6,
    grime: 1,
  },
  minimart: {
    window: [0.07, 0.24, 0.93, 0.8],
    ground: [0.02, 0.03, 0.98, 0.9],
    groundIs: 'store',
    panes: [2, 1],
    recessM: 0.5,
    glass: [0.56, 0.6, 0.6],
    filled: 0.8,
    grime: 0.35,
    shelves: 1,
  },
  fastfood: {
    window: [0.02, 0.2, 0.98, 0.86],
    ground: [0.02, 0.05, 0.98, 0.92],
    groundIs: 'store',
    panes: [2, 1],
    recessM: 0.7,
    glass: [0.46, 0.34, 0.2],
    filled: 1,
    grime: 0.2,
  },
  cafe: {
    window: [0.12, 0.16, 0.88, 0.84],
    ground: [0.04, 0.03, 0.96, 0.9],
    groundIs: 'store',
    panes: [2, 2],
    recessM: 0.6,
    glass: [0.36, 0.2, 0.085],
    filled: 0.9,
    grime: 0.5,
  },
  banded: {
    window: [0, 0.17, 1, 1],
    ground: [0.02, 0, 0.98, 0.94],
    groundIs: 'lobby',
    panes: [2, 2],
    recessM: 0.05,
    glass: [0.09, 0.23, 0.33],
    filled: 1,
    grime: 0.15,
  },
  mall: {
    window: [0.1, 0.3, 0.9, 0.7],
    ground: [0.03, 0.02, 0.97, 0.92],
    groundIs: 'store',
    panes: [3, 1],
    recessM: 0.6,
    glass: [0.42, 0.36, 0.26],
    filled: 0,
    grime: 0.35,
    shelves: 1,
  },
  terrace: {
    window: [0, 0.3, 1, 0.92],
    ground: [0.02, 0, 0.98, 0.9],
    groundIs: 'lobby',
    panes: [3, 1],
    recessM: 0.4,
    glass: [0.03, 0.045, 0.05],
    filled: 1,
    grime: 0.7,
  },
};

export const LOOK_VECTORS = 5;

/** Lima `vec4` per tipe, urutannya dibaca `paintWall`. */
export const wallLookUniform = (): Vector4[] =>
  FACADE_KINDS.flatMap((kind) => {
    const { window, ground, groundIs, panes, recessM, glass, filled, grime, shelves = 0 } = LOOKS[kind];
    return [
      new Vector4(...window),
      new Vector4(...ground),
      new Vector4(...panes, recessM, GROUND[groundIs]),
      new Vector4(...glass, filled),
      new Vector4(grime, BAY_M[kind], shelves, 0),
    ];
  });
