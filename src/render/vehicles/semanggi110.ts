import type { Bone } from 'three';
import { DENT, splitPanels } from './dents';
import { matte, metal } from './finish';
import { addRider, type RiderPose } from './rider';
import { attach, disposeTree, lampMaterial, RigBuilder } from './rig';
import { addFork, addHandlebar } from './semanggiSteering';
import { box, loft, mirrored, rod, slab, type Vec3 } from './shapes';
import type { VehicleModel } from './vehicleModel';
import { addWheel, type WheelSize } from './wheel';

const AXLE_X = 0.63;
const WHEEL: WheelSize = { radius: 0.27, width: 0.1, rimRadius: 0.17, spokes: 5 };
const DARK = '#23262b';
const SEAT = matte('#17191c', 0.7);
const METAL = metal('#8d949b');
const PLATE = '#f4f7f6';
const NOSE_VENT_OUTLINE = [
  [0.44, 0.44],
  [0.525, 0.46],
  [0.555, 0.56],
  [0.44, 0.58],
] as const;
const DECK_OUTLINE = [
  [-0.2, 0.26],
  [0.36, 0.26],
  [0.38, 0.32],
  [-0.2, 0.32],
] as const;
const BELLY_OUTLINE = [
  [-0.2, 0.2],
  [0.32, 0.22],
  [0.34, 0.27],
  [-0.2, 0.27],
] as const;
const CVT_OUTLINE = [
  [-0.3, 0.2],
  [-0.66, 0.2],
  [-0.72, 0.3],
  [-0.62, 0.36],
  [-0.28, 0.4],
] as const;
const MUDGUARD_OUTLINE = [
  [-0.8, 0.68],
  [-0.88, 0.7],
  [-0.94, 0.44],
  [-0.9, 0.42],
] as const;
const RIDER: RiderPose = {
  hip: [-0.28, 0.86, 0],
  shoulder: [-0.17, 1.33, 0],
  head: [-0.1, 1.58, 0],
  knee: [0.14, 0.8, 0.15],
  foot: [0.12, 0.4, 0.13],
  elbow: [0.05, 1.09, 0.3],
  grip: [0.31, 0.985, 0.28],
};

/** Penampang tameng: melengkung ke depan, tipis ke belakang. */
const shieldRing = (x: number, y: number, half: number): Vec3[] => [
  ...[1, 0.55, 0, -0.55, -1].map((s): Vec3 => [x + 0.13 * (1 - s * s), y, half * s]),
  ...[-1, 0, 1].map((s): Vec3 => [x - 0.045 + 0.05 * (1 - s * s), y, half * 0.94 * s]),
];

function addFront(rig: RigBuilder, body: Bone): void {
  const shield = loft([
    shieldRing(0.33, 0.3, 0.15),
    shieldRing(0.37, 0.42, 0.21),
    shieldRing(0.41, 0.56, 0.225),
    shieldRing(0.4, 0.7, 0.21),
    shieldRing(0.35, 0.84, 0.13),
  ]);
  rig.add(body, { paint: 1 }, splitPanels(shield));
  rig.add(body, DARK, box([0.02, 0.4, 0.24], [0.33, 0.56, 0]));
  rig.add(body, DARK, slab(NOSE_VENT_OUTLINE, 0.14, 0.015));
  rig.add(body, DARK, slab(DECK_OUTLINE, 0.32, 0.02));
  const belly = rig.addLoose([0.33, 0.25, 0], body, {
    sag: [0.05, 0, 0.16],
    sagsBelow: 0.6,
    fallsBelow: 0.3,
    piece: { size: [0.5, 0.05, 0.24] },
  });
  rig.add(belly, { paint: 0.9 }, slab(BELLY_OUTLINE, 0.25, 0.02));
}

function addTail(rig: RigBuilder, body: Bone): void {
  const side = (x: number, low: number, high: number, half: number) =>
    mirrored(x, [
      [half * 0.6, low],
      [half, low + (high - low) * 0.4],
      [half * 0.86, high],
    ]);
  const panels = loft([
    side(-0.06, 0.3, 0.66, 0.13),
    side(-0.22, 0.32, 0.72, 0.165),
    side(-0.5, 0.45, 0.76, 0.17),
    side(-0.78, 0.6, 0.8, 0.13),
    side(-0.95, 0.72, 0.81, 0.06),
  ]);
  rig.add(body, { paint: 1 }, splitPanels(panels));
  for (const z of [0.13, -0.13]) rig.add(body, DARK, rod([-0.62, 0.84, z], [-0.91, 0.87, z / 2], 0.014));
  rig.add(body, DARK, rod([-0.91, 0.87, 0.07], [-0.91, 0.87, -0.07], 0.014));
}

/** Jok bertingkat: pengendara di depan, pembonceng lebih tinggi di belakang. */
function addSeat(rig: RigBuilder, body: Bone): void {
  const cushion = (x: number, y: number, half: number, thick: number) =>
    mirrored(x, [
      [half, y],
      [half * 0.92, y + thick * 0.7],
      [half * 0.5, y + thick],
    ]);
  const seat = loft([
    cushion(0, 0.655, 0.09, 0.05),
    cushion(-0.14, 0.69, 0.15, 0.075),
    cushion(-0.36, 0.725, 0.155, 0.06),
    cushion(-0.44, 0.74, 0.15, 0.095),
    cushion(-0.76, 0.785, 0.11, 0.075),
  ]);
  rig.add(body, SEAT, seat);
}

function addMachinery(rig: RigBuilder, body: Bone): void {
  rig.add(body, DARK, slab(CVT_OUTLINE, 0.1, 0.02).translate(0, 0, -0.1));
  rig.add(body, METAL, box([0.2, 0.16, 0.16], [-0.27, 0.3, 0]));
  rig.add(body, METAL, rod([-0.42, 0.28, 0.13], [-0.88, 0.4, 0.15], 0.042, 0.055, 8));
  rig.add(body, DARK, rod([-0.66, 0.3, -0.12], [-0.6, 0.58, -0.12], 0.028));
  const guard = rig.addLoose([-0.84, 0.69, 0], body, {
    sag: [0.4, 0, 0.35],
    sagsBelow: 0.7,
    fallsBelow: 0.2,
    piece: { size: [0.25, 0.03, 0.15], color: DARK },
  });
  rig.add(guard, DARK, slab(MUDGUARD_OUTLINE, 0.15, 0.01));
  rig.add(guard, PLATE, rod([-0.9, 0.62, 0], [-0.925, 0.52, 0], 0.09, 0.09, 4));
}

/** Satu lampu lebar yang mengikuti lengkung tameng. */
function headlightLens() {
  const row = (x: number, y: number, half: number): Vec3[] => [
    ...[1, 0.5, 0, -0.5, -1].map((s): Vec3 => [x + 0.13 * (1 - (s * half * 4.6) ** 2), y, half * s]),
    ...[-1, 1].map((s): Vec3 => [x + 0.02, y, half * s]),
  ];
  return loft([row(0.417, 0.655, 0.12), row(0.42, 0.7, 0.155), row(0.405, 0.755, 0.13)]);
}

export function buildSemanggi110(paint: string): VehicleModel {
  const rig = new RigBuilder();
  const body = rig.addBone([0, 0.35, 0]);
  rig.soften(body);
  const steering = rig.addBone([0.44, 0.9, 0], body);
  const fork = rig.addBone([AXLE_X, WHEEL.radius, 0]);
  const wheels = [AXLE_X, -AXLE_X].map((x) => {
    const node = rig.addBone([x, WHEEL.radius, 0]);
    addWheel(rig, node, [x, WHEEL.radius, 0], WHEEL);
    return { node, steers: x > 0 };
  });
  addFront(rig, body);
  addTail(rig, body);
  addSeat(rig, body);
  addMachinery(rig, body);
  addHandlebar(rig, steering);
  addFork(rig, fork, AXLE_X);
  const rider = addRider(rig, body, steering, RIDER);
  const { setPaint, setCondition, dents, loose } = rig.build();
  setPaint(paint);
  const tailLamp = box([0.04, 0.05, 0.15], [-0.945, 0.77, 0]);
  return {
    root: rig.root,
    wheels,
    body,
    steering,
    fork,
    rider,
    headlights: attach(body, [headlightLens()], lampMaterial('#fff4d6', 0.5), dents),
    brakeLights: attach(body, [tailLamp], lampMaterial('#c8372d', 0.25), dents),
    setPaint,
    setCondition,
    strike({ aheadM, leftM, isSevere }) {
      const { depthM, reachM } = isSevere ? DENT.bike.severe : DENT.bike.hard;
      dents.hit(aheadM, leftM, depthM, reachM);
      loose.strike(aheadM, leftM, isSevere);
    },
    takeFallen: () => loose.takeFallen(),
    dispose: () => disposeTree(rig.root),
  };
}
