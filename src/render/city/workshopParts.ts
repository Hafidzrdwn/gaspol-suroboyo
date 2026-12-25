import { chipCell, logoCell } from '../../world/signArt';
import { WORKSHOP } from '../../world/siteLayout';
import { moved } from './frames';
import type { Frame, PartSheet } from './partSheet';
import type { Kit } from './siteParts';

const WHITE = 29;
const GREEN = 18;
const TYRE = 0;
const RED = 17;
const STEEL = 31;
const SHEET = 10;
const GROUND_M = -0.08;

/** Bengkel terbuka ke jalan, cukup dalam untuk dimasuki mobil. */
export function addWorkshop({ frame, near, far }: Kit): void {
  far.trim.block(frame, { ...WORKSHOP.back, z: [GROUND_M, 4] }, WHITE, true);
  for (const wall of [WORKSHOP.left, WORKSHOP.right])
    far.trim.block(frame, { ...wall, z: [GROUND_M, 3.35] }, WHITE, true);
  paintBands(far.trim, frame);
  far.metal.awning(moved(frame, 0, -4), [-4.6, 4.6], 5.4, 3.3, 4.2, SHEET);
  const board = { u: [-3, 3], v: [1.38, 1.5], z: [3.25, 4.75] } as const;
  far.metal.block(frame, board, STEEL, true);
  far.sign.picture(frame, { ...board, v: 1.52 }, logoCell('bengkel'), { glow: 35 });
  const wall = moved(frame, 0, -3.8);
  for (const at of [-2.6, -1.2])
    near.sign.picture(wall, { u: [at - 0.7, at + 0.7], v: 0.3, z: [0.9, 2.3] }, chipCell('shelf'));
  near.trim.block(wall, { u: [-3.3, -0.5], v: [0, 0.29], z: [0, 2.35] }, STEEL);
  near.metal.block(wall, { u: [0.4, 2.4], v: [0.05, 0.6], z: [0, 0.85] }, STEEL);
  const lift = moved(frame, 0, -2.3);
  near.trim.block(lift, { u: [2.35, 3.1], v: [-0.9, 0], z: [0, 0.22] }, RED, true);
  near.trim.awning(lift, [2.35, 3.1], 0.9, 0, 0.22, RED);
  near.metal.drum(moved(frame, 3.5, -3.1), 0.32, [0.1, 1.2], RED, 8);
  for (const [u, v, count] of [
    [-3.6, -1.5, 5],
    [-3.6, -0.8, 3],
    [3.6, -1.6, 4],
  ] as const)
    for (let n = 0; n < count; n++)
      near.trim.drum(moved(frame, u, v), 0.33, [n * 0.23, n * 0.23 + 0.2], TYRE, 10);
  near.sign.ceiling(frame, { u: [-1.6, 1.6], v: [-2, -1.8], z: 3.2 }, chipCell('lamp'), 100);
}

/** Cat khas bengkel kampung: hijau setinggi pinggang, garis merah, lalu putih. */
function paintBands(sheet: PartSheet, frame: Frame): void {
  for (const { u, v } of [WORKSHOP.back, WORKSHOP.left, WORKSHOP.right]) {
    const coat = { u: [u[0] - 0.015, u[1] + 0.015], v: [v[0] - 0.015, v[1] + 0.015] } as const;
    sheet.block(frame, { ...coat, z: [GROUND_M, 1.2] }, GREEN, true);
    sheet.block(frame, { ...coat, z: [1.3, 1.42] }, RED, true);
  }
}
