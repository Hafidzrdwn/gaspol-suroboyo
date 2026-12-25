import type { Bone, BufferGeometry } from 'three';
import type { Pane, PanePlace } from './crackedGlass';
import type { RigBuilder } from './rig';
import { box, loft, mirrored, rod, slab, type Vec3 } from './shapes';

const DARK = '#1f2226';
const BELT_Y = 0.97;
const ROOF_Y = 1.47;
/** Titik sudut kabin sisi kanan. */
const COWL: Vec3 = [0.98, BELT_Y - 0.02, 0.7];
const ROOF_FRONT: Vec3 = [0.2, ROOF_Y - 0.04, 0.57];
const ROOF_REAR: Vec3 = [-1.28, ROOF_Y - 0.04, 0.55];
const HATCH: Vec3 = [-1.78, BELT_Y, 0.68];
const SPOILER_OUTLINE = [
  [-1.38, ROOF_Y - 0.05],
  [-1.58, ROOF_Y - 0.07],
  [-1.56, ROOF_Y - 0.03],
  [-1.36, ROOF_Y + 0.01],
] as const;

/** Sedikit di luar kaca. `across` dan `up` dipilih supaya hasil silangnya mengarah keluar. */
export const PANES: Record<Pane, PanePlace> = {
  front: { center: [0.6, 1.215, 0.2], across: [0, 0, -1], up: [-0.846, 0.533, 0], radiusM: 0.36 },
  rear: { center: [-1.545, 1.21, 0.1], across: [0, 0, 1], up: [0.736, 0.677, 0], radiusM: 0.26 },
  right: { center: [0.2, 1.17, 0.662], across: [1, 0, 0], up: [0, 0.956, -0.293], radiusM: 0.22 },
  left: { center: [0.2, 1.17, -0.662], across: [-1, 0, 0], up: [0, 0.956, 0.293], radiusM: 0.22 },
};

/** Seluruh kabin adalah kaca, lalu atap dan pilar bercat ditempel di luarnya. */
export function cabinGlass(): BufferGeometry {
  const ring = ([x, top, topHalf]: Vec3, half: number) =>
    mirrored(x, [
      [half, BELT_Y - 0.05],
      [topHalf, top],
    ]);
  return loft([ring(COWL, 0.71), ring(ROOF_FRONT, 0.73), ring(ROOF_REAR, 0.71), ring(HATCH, 0.69)]);
}

function roofPanel(): BufferGeometry {
  const ring = (x: number, y: number, half: number, thick: number) =>
    mirrored(x, [
      [half, y],
      [half * 0.97, y + thick * 0.6],
      [half * 0.75, y + thick],
    ]);
  return loft([
    ring(ROOF_FRONT[0] + 0.06, ROOF_Y - 0.07, 0.58, 0.035),
    ring(ROOF_FRONT[0] - 0.12, ROOF_Y - 0.05, 0.6, 0.065),
    ring(-0.6, ROOF_Y - 0.045, 0.61, 0.075),
    ring(ROOF_REAR[0] + 0.1, ROOF_Y - 0.05, 0.59, 0.06),
    ring(ROOF_REAR[0] - 0.16, ROOF_Y - 0.075, 0.55, 0.03),
  ]);
}

function addPillars(rig: RigBuilder, body: Bone, side: number): void {
  const at = (x: number, y: number, z: number): Vec3 => [x, y, z * side];
  const [cowlX, cowlY, cowlZ] = COWL;
  const [roofX, roofY, roofZ] = ROOF_FRONT;
  rig.add(body, { paint: 1 }, rod(at(cowlX, cowlY, cowlZ), at(roofX, roofY, roofZ), 0.04, 0.035, 4));
  rig.add(body, DARK, rod(at(-0.24, BELT_Y - 0.03, 0.735), at(-0.28, ROOF_Y - 0.04, 0.57), 0.035, 0.035, 4));
  const slice = (front: number, rear: number, y: number, z: number) => [
    at(front, y, z),
    at(rear, y, z - 0.02),
    at(rear, y, z - 0.07),
    at(front, y, z - 0.05),
  ];
  const rearPillar = loft([
    slice(-1.22, -1.82, BELT_Y - 0.04, 0.73),
    slice(-1.12, -1.33, ROOF_Y - 0.03, 0.575),
  ]);
  rig.add(body, { paint: 1 }, rearPillar);
}

export function addCabin(rig: RigBuilder, body: Bone): void {
  rig.add(body, { paint: 1 }, roofPanel());
  for (const side of [1, -1]) addPillars(rig, body, side);
  rig.add(body, { paint: 0.9 }, slab(SPOILER_OUTLINE, 1.02, 0.01));
  rig.add(body, { paint: 1.06 }, box([0.1, 0.05, 1.3], [HATCH[0] - 0.02, BELT_Y - 0.01, 0]));
}
