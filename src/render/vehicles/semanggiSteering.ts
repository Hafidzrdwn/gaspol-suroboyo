import type { Bone } from 'three';
import { metal } from './finish';
import type { RigBuilder } from './rig';
import { box, loft, mirrored, rod, slab } from './shapes';

const DARK = '#23262b';
const METAL = metal('#8d949b');
const FENDER_POINTS = 8;

/** Batok, gagang, tuas rem, dan spion. */
export function addHandlebar(rig: RigBuilder, steering: Bone): void {
  for (const side of [1, -1]) {
    rig.add(steering, DARK, rod([0.34, 0.965, 0.2 * side], [0.31, 0.975, 0.335 * side], 0.02));
    rig.add(steering, METAL, rod([0.38, 0.965, 0.18 * side], [0.375, 0.955, 0.32 * side], 0.008));
    const mirror = rig.addLoose([0.36, 0.98, 0.17 * side], steering, {
      sag: [0.7 * side, 0, -0.4],
      sagsBelow: side > 0 ? 0.75 : 0.5,
      fallsBelow: side > 0 ? 0.4 : 0.1,
      piece: { size: [0.03, 0.09, 0.13], color: DARK },
    });
    rig.add(mirror, DARK, rod([0.36, 0.98, 0.17 * side], [0.34, 1.13, 0.25 * side], 0.008));
    rig.add(mirror, DARK, box([0.02, 0.08, 0.12], [0.34, 1.14, 0.29 * side]));
  }
  const cowl = (x: number, low: number, high: number, half: number) =>
    mirrored(x, [
      [half, low],
      [half * 1.05, (low + high) / 2],
      [half * 0.7, high],
    ]);
  const rings = [cowl(0.28, 0.93, 1.0, 0.13), cowl(0.38, 0.88, 1.03, 0.17), cowl(0.47, 0.86, 0.95, 0.11)];
  rig.add(steering, { paint: 1 }, loft(rings));
}

/** Garpu dan spatbor depan. */
export function addFork(rig: RigBuilder, fork: Bone, axleX: number): void {
  for (const z of [0.075, -0.075]) {
    rig.add(fork, METAL, rod([axleX, 0.27, z], [0.5, 0.62, z], 0.022, 0.026));
  }
  const arc = (radius: number, from: number, to: number) =>
    Array.from({ length: FENDER_POINTS }, (_, i): readonly [number, number] => {
      const angle = from + ((to - from) * i) / (FENDER_POINTS - 1);
      return [axleX + Math.cos(angle) * radius, 0.27 + Math.sin(angle) * radius];
    });
  const fender = [...arc(0.325, 0.35, 2.75), ...arc(0.295, 2.75, 0.35)];
  rig.add(fork, { paint: 1 }, slab(fender, 0.14, 0.012));
}
