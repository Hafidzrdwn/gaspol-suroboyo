import type { FacadeKind } from '../../world/facades';
import type { WallLook } from './wallLooks';

export type TowerKind = Extract<
  FacadeKind,
  'office' | 'glassTower' | 'hotel' | 'banded' | 'mall' | 'terrace' | 'finned' | 'slabHotel'
>;

/** Jendela gedung bertingkat: kantor, hotel, menara kaca, dan mal. */
export const TOWER_LOOKS: Record<TowerKind, WallLook> = {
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
  /** Kamar hotel berjendela kotak di dinding rata, tanpa balkon. */
  slabHotel: {
    window: [0.2, 0.22, 0.8, 0.74],
    ground: [0.04, 0, 0.96, 0.86],
    groundIs: 'lobby',
    panes: [2, 1],
    recessM: 0.18,
    glass: [0.05, 0.075, 0.095],
    filled: 1,
    grime: 0.4,
  },
  finned: {
    window: [0.1, 0.24, 0.9, 0.88],
    ground: [0.04, 0, 0.96, 0.86],
    groundIs: 'lobby',
    panes: [1, 2],
    recessM: 0.45,
    glass: [0.045, 0.036, 0.03],
    filled: 1,
    grime: 0.75,
  },
};
