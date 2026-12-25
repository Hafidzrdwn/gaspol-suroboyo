import { type Bone, type BufferGeometry, Shape } from 'three';
import { CrackedGlass, type Pane } from './crackedGlass';
import { DENT, splitPanels } from './dents';
import { attach, disposeTree, lampMaterial, RigBuilder } from './rig';
import { addCabin, cabinGlass, PANES } from './sedulurCabin';
import { box, slab, type Vec3, warp } from './shapes';
import type { Blow, VehicleModel } from './vehicleModel';
import { addWheel, type WheelSize } from './wheel';

const AXLE_X = 1.25;
const TRACK_Z = 0.74;
const BODY_AT: Vec3 = [0, 0.4, 0];
const WHEEL: WheelSize = { radius: 0.3, width: 0.2, rimRadius: 0.2, spokes: 5 };
const ARCH_RADIUS = 0.36;
const WIDTH = 1.7;
/** Pintu lebih dangkal daripada moncong, supaya kacanya tidak tertinggal di luar. */
const FLANK_SHARE = 0.6;
const DARK = '#1f2226';
const TRIM = '#3a3f45';
const PLATE = '#f4f7f6';

const UPPER_OUTLINE = [
  [2.02, 0.66],
  [1.96, 0.78],
  [1.4, 0.92],
  [0.92, 0.97],
  [-1.72, 1.0],
  [-1.86, 0.92],
  [-1.9, 0.66],
] as const;
const GRILLE_OUTLINE = [
  [1.9, 0.32],
  [2.062, 0.32],
  [2.056, 0.47],
  [1.9, 0.47],
] as const;
const REAR_BUMPER_OUTLINE = [
  [-1.7, 0.25],
  [-1.84, 0.23],
  [-1.895, 0.31],
  [-1.9, 0.42],
  [-1.7, 0.42],
] as const;
const FRONT_LIP_OUTLINE = [
  [1.82, 0.19],
  [2.0, 0.19],
  [2.085, 0.3],
  [2.07, 0.33],
  [1.86, 0.3],
] as const;
const MIRROR_OUTLINE = [
  [0.66, 0.98],
  [0.82, 0.98],
  [0.8, 1.09],
  [0.68, 1.1],
] as const;
const HEADLIGHT_OUTLINE = [
  [2.026, 0.665],
  [1.972, 0.775],
  [1.72, 0.832],
  [1.76, 0.7],
] as const;

/** Hidung dan buntut menyempit dilihat dari atas. */
const taper = (geometry: BufferGeometry) =>
  warp(geometry, (p) => {
    const beyond = Math.max(0, Math.abs(p.x) - 1.25) / 0.8;
    p.z *= 1 - 0.14 * beyond * beyond;
  });

function lowerOutline(): Shape {
  const shape = new Shape();
  shape.moveTo(-1.86, 0.3);
  shape.lineTo(-1.8, 0.22);
  shape.lineTo(-AXLE_X - ARCH_RADIUS, 0.2);
  shape.absarc(-AXLE_X, 0.27, ARCH_RADIUS, Math.PI, 0, true);
  shape.lineTo(AXLE_X - ARCH_RADIUS, 0.2);
  shape.absarc(AXLE_X, 0.27, ARCH_RADIUS, Math.PI, 0, true);
  shape.lineTo(1.95, 0.21);
  shape.lineTo(2.05, 0.32);
  shape.lineTo(2.03, 0.7);
  shape.lineTo(-1.9, 0.72);
  shape.closePath();
  return shape;
}

function addBody(rig: RigBuilder, body: Bone): void {
  const upper = slab(UPPER_OUTLINE, WIDTH - 0.1, 0.06);
  rig.add(body, { paint: 1 }, taper(splitPanels(slab(lowerOutline(), WIDTH, 0.05))));
  rig.add(body, { paint: 1.06 }, taper(splitPanels(upper)));
  rig.add(body, DARK, box([3, 0.42, 1], [0, 0.45, 0]));
  rig.add(body, DARK, taper(slab(GRILLE_OUTLINE, 1.16, 0.02)));
  rig.add(body, DARK, box([0.03, 0.04, 0.66], [2.022, 0.69, 0]));
  const bumper = rig.addLoose([-1.8, 0.42, 0.7], body, {
    sag: [-0.05, -0.12, 0],
    sagsBelow: 0.6,
    fallsBelow: 0.25,
    piece: { size: [0.18, 0.16, 1.4], color: TRIM },
  });
  rig.add(bumper, TRIM, taper(slab(REAR_BUMPER_OUTLINE, 1.5, 0.02)));
  const lip = rig.addLoose([1.98, 0.29, -0.7], body, {
    sag: [0.05, -0.12, 0],
    sagsBelow: 0.65,
    fallsBelow: 0.3,
    piece: { size: [0.16, 0.12, 1.4], color: TRIM },
  });
  rig.add(lip, TRIM, taper(splitPanels(slab(FRONT_LIP_OUTLINE, 1.56, 0.02))));
  const plate = rig.addLoose([2.068, 0.45, 0.18], body, {
    sag: [0.45, 0, 0],
    sagsBelow: 0.75,
    fallsBelow: 0.4,
    piece: { size: [0.02, 0.12, 0.4], color: PLATE },
  });
  rig.add(plate, PLATE, box([0.02, 0.12, 0.4], [2.068, 0.4, 0]));
  rig.add(body, PLATE, box([0.02, 0.12, 0.4], [-1.9, 0.62, 0]));
}

function addSideDetails(rig: RigBuilder, body: Bone, side: number): void {
  const seam = (x: number) => box([0.012, 0.62, 0.012], [x, 0.62, 0.846 * side]);
  const handle = (x: number, y: number) => box([0.16, 0.025, 0.03], [x, y, 0.81 * side]);
  rig.add(body, TRIM, box([1.72, 0.09, 0.05], [0, 0.24, 0.835 * side]));
  rig.add(body, DARK, seam(0.78)).add(body, DARK, seam(-0.22));
  rig.add(body, TRIM, handle(0, 0.84)).add(body, TRIM, handle(-0.92, 0.85));
  const mirror = rig.addLoose([0.74, 1.02, 0.78 * side], body, {
    sag: [0.8 * side, 0, 0],
    sagsBelow: side > 0 ? 0.7 : 0.45,
    fallsBelow: side > 0 ? 0.35 : 0.1,
    piece: { size: [0.14, 0.12, 0.16] },
  });
  rig.add(mirror, { paint: 0.95 }, slab(MIRROR_OUTLINE, 0.16, 0.02).translate(0, 0, 0.86 * side));
}

function lamps(): { front: BufferGeometry[]; rear: BufferGeometry[] } {
  const front = [1, -1].map((s) => taper(slab(HEADLIGHT_OUTLINE, 0.34, 0.012).translate(0, 0, 0.642 * s)));
  const rearOutline = [
    [-1.76, 0.68],
    [-1.915, 0.68],
    [-1.88, 0.99],
    [-1.76, 1.012],
  ] as const;
  const rear = [1, -1].map((s) => slab(rearOutline, 0.13, 0.015).translate(0, 0, 0.655 * s));
  return { front, rear };
}

/** Bagian depan retak saat menabrak lurus, sampingnya saat diserempet. */
const paneOf = ({ side, leftM }: Blow): Pane => (side === 'flank' ? (leftM > 0 ? 'left' : 'right') : side);

export function buildSedulur15(paint: string): VehicleModel {
  const rig = new RigBuilder();
  const body = rig.addBone(BODY_AT);
  rig.soften(body);
  const steering = rig.addBone([0.45, 0.95, 0.36], body);
  const wheels = [AXLE_X, -AXLE_X].flatMap((x) =>
    [TRACK_Z, -TRACK_Z].map((z) => {
      const at: Vec3 = [x, WHEEL.radius, z];
      const node = rig.addBone(at);
      addWheel(rig, node, at, WHEEL);
      return { node, steers: x > 0 };
    }),
  );
  addBody(rig, body);
  for (const side of [1, -1]) addSideDetails(rig, body, side);
  addCabin(rig, body);
  const { setPaint, setCondition, dents, loose } = rig.build();
  setPaint(paint);
  const glass = new CrackedGlass(cabinGlass(), PANES, BODY_AT);
  body.add(glass.mesh);
  const { front, rear } = lamps();
  return {
    root: rig.root,
    wheels,
    body,
    steering,
    fork: null,
    rider: null,
    headlights: attach(body, front, lampMaterial('#fff4d6', 0.5), dents),
    brakeLights: attach(body, rear, lampMaterial('#c8372d', 0.25), dents),
    setPaint,
    setCondition(condition) {
      setCondition(condition);
      if (condition === 1) glass.mend();
    },
    strike(blow) {
      const { aheadM, leftM, isSevere } = blow;
      const { depthM, reachM } = isSevere ? DENT.car.severe : DENT.car.hard;
      dents.hit(aheadM, leftM, blow.side === 'flank' ? depthM * FLANK_SHARE : depthM, reachM);
      loose.strike(aheadM, leftM, isSevere);
      glass.crack(paneOf(blow));
    },
    takeFallen: () => loose.takeFallen(),
    dispose: () => disposeTree(rig.root),
  };
}
