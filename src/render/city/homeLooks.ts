import type { FacadeKind } from '../../world/facades';
import type { WallLook } from './wallLooks';

/** Jendela dan pintu rumah kampung, rumah lama, dan masjid. */
export const HOME_LOOKS: Record<
  Extract<FacadeKind, 'house' | 'veranda' | 'oldHouse' | 'mosque'>,
  WallLook
> = {
  house: {
    window: [0.3, 0.32, 0.7, 0.72],
    ground: [0.24, 0.29, 0.76, 0.72],
    groundIs: 'home',
    panes: [2, 3],
    recessM: 0.12,
    glass: [0.045, 0.05, 0.05],
    filled: 0.6,
    grime: 0.5,
    aged: 1,
    shutters: 0.3,
  },
  veranda: {
    window: [0.28, 0.3, 0.72, 0.74],
    ground: [0.06, 0.2, 0.94, 0.76],
    groundIs: 'home',
    panes: [2, 3],
    recessM: 0.14,
    glass: [0.04, 0.045, 0.045],
    filled: 0.5,
    grime: 0.5,
    aged: 1,
    shutters: 1,
  },
  oldHouse: {
    window: [0.32, 0.32, 0.68, 0.8],
    ground: [0.3, 0.16, 0.7, 0.86],
    groundIs: 'home',
    panes: [2, 3],
    recessM: 0.2,
    glass: [0.035, 0.035, 0.03],
    filled: 0,
    grime: 1,
    aged: 1,
    shutters: 1,
  },
  mosque: {
    window: [0.2, 0.3, 0.8, 0.9],
    ground: [0.16, 0.3, 0.84, 1],
    groundIs: 'home',
    panes: [2, 3],
    recessM: 0.2,
    glass: [0.04, 0.045, 0.045],
    filled: 0,
    grime: 0.15,
    aged: 2,
    shutters: 1,
  },
};
