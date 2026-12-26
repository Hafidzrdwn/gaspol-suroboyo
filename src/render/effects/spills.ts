import { Color } from 'three';
import type { SolidKind } from '../../sim/solidRules';
import type { Vec3 } from '../vehicles/shapes';

/** Kepingan sejenis yang berhamburan saat bendanya ditabrak. */
interface Spill {
  color: Color;
  size: Vec3;
  count: number;
}

const spill = (color: string, count: number, size: Vec3): Spill => ({ color: new Color(color), size, count });

/** Isi benda jalan: tanah dan daun dari pot, sampah dari tong, dagangan dari gerobak. */
export const SPILLS: Partial<Record<SolidKind, readonly Spill[]>> = {
  planter: [
    spill('#c9c2b3', 6, [0.24, 0.05, 0.19]),
    spill('#5a3d28', 4, [0.15, 0.09, 0.13]),
    spill('#4d8a38', 4, [0.2, 0.03, 0.12]),
    spill('#c9307c', 2, [0.07, 0.02, 0.07]),
  ],
  flowerStall: [
    spill('#e79aa8', 6, [0.09, 0.03, 0.09]),
    spill('#f4f1e6', 6, [0.09, 0.03, 0.09]),
    spill('#8a3f9a', 5, [0.09, 0.03, 0.09]),
    spill('#4c7a34', 5, [0.24, 0.02, 0.05]),
    spill('#e6e6e0', 4, [0.24, 0.2, 0.24]),
  ],
  flowerBoard: [spill('#f4f1e6', 5, [0.09, 0.03, 0.09]), spill('#b98a4e', 2, [0.5, 0.03, 0.03])],
  bin: [
    spill('#ece8dd', 3, [0.16, 0.02, 0.12]),
    spill('#8a6a45', 2, [0.14, 0.1, 0.12]),
    spill('#2f6fb0', 1, [0.07, 0.07, 0.18]),
    spill('#c8372d', 2, [0.1, 0.03, 0.08]),
  ],
  cart: [
    spill('#8f633a', 4, [0.5, 0.03, 0.12]),
    spill('#f3efe2', 4, [0.16, 0.03, 0.16]),
    spill('#e0862a', 4, [0.09, 0.09, 0.09]),
    spill('#5f9a3c', 3, [0.12, 0.05, 0.08]),
    spill('#cfe0e2', 3, [0.12, 0.01, 0.1]),
  ],
  tent: [spill('#c9a878', 4, [0.45, 0.04, 0.12]), spill('#f3efe2', 5, [0.17, 0.03, 0.17])],
  becak: [spill('#8d959a', 3, [0.35, 0.03, 0.03]), spill('#2a2523', 1, [0.4, 0.09, 0.4])],
  parkedBike: [spill('#1d1f21', 3, [0.14, 0.03, 0.1]), spill('#c42026', 2, [0.07, 0.03, 0.05])],
  bench: [spill('#8a5a34', 3, [0.7, 0.03, 0.1])],
  barrier: [spill('#b5afa3', 5, [0.16, 0.12, 0.14])],
  parapet: [spill('#a7a3ab', 6, [0.24, 0.16, 0.18]), spill('#9d4d3c', 4, [0.2, 0.07, 0.1])],
  railing: [spill('#a93a2b', 3, [0.6, 0.03, 0.03])],
  waterBarrier: [spill('#e8591f', 3, [0.2, 0.03, 0.15])],
  gardenLamp: [spill('#fff3d6', 4, [0.1, 0.02, 0.08])],
  streetLamp: [spill('#fff1cf', 3, [0.14, 0.02, 0.1])],
  trafficLight: [spill('#1c1d1f', 3, [0.16, 0.04, 0.12]), spill('#c8372d', 1, [0.1, 0.02, 0.1])],
};
