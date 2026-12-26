import { type Bone, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, TorusGeometry, Vector3 } from 'three';
import { crackShape } from '../vehicles/crackedGlass';
import { glossy, matte, metal } from '../vehicles/finish';
import { disposeTree, RigBuilder } from '../vehicles/rig';
import { box, loft, rod, type Vec3 } from '../vehicles/shapes';
import type { Cockpit } from './cockpit';
import { addHand, addSleeve } from './hands';
import { addInstrumentPanel } from './instrumentPanel';
import { attachMirrors, mirrorGlass, type RearView } from './mirrorGlass';

/** Letak mata di badan kendaraan, kursi kanan. */
export const SEDULUR_EYE: Vec3 = [-0.15, 1.2, 0.36];
const DASH = matte('#2a2e33', 0.7);
const DASH_TOP = matte('#1d2024');
const RUBBER = matte('#141619', 0.75);
const METAL = metal('#8d949b');
const JACKET = matte('#2b4a5e');
const WHEEL_AT: Vec3 = [0.5, -0.315, 0];
const WHEEL_RADIUS_M = 0.178;
/** Setir rebah ke arah pengemudi. */
const WHEEL_TILT_RAD = 0.42;
const WHEEL_RATIO = 5;
const WHEEL_MAX_RAD = 1.75;
/** Retak di bidang kaca depan, agak ke kiri supaya jalan di depan mata tetap terbaca. */
const CRACK_AT = {
  center: [0.64, 0.12, -0.42],
  across: [0, 0, 1],
  up: [-0.55, 0.835, 0],
  radiusM: 0.27,
  lineM: 0.0032,
} as const;
const LEFT_EDGE_Z = -1.12;
const RIGHT_EDGE_Z = 0.62;

/** Dari bidang setir tegak menghadap mata ke posisi rebahnya. */
const wheelPlace = new Matrix4()
  .makeTranslation(...WHEEL_AT)
  .multiply(new Matrix4().makeRotationZ(-WHEEL_TILT_RAD));
const wheelAxis = new Vector3(1, 0, 0).transformDirection(wheelPlace);
const onWheel = (forward: number, up: number, right: number): Vec3 =>
  new Vector3(forward, up, right).applyMatrix4(wheelPlace).toArray();

function addSteeringWheel(rig: RigBuilder, steering: Bone): void {
  const rim = new TorusGeometry(WHEEL_RADIUS_M, 0.0155, 8, 36).rotateY(Math.PI / 2);
  rig.add(steering, RUBBER, rim.applyMatrix4(wheelPlace));
  const ends: ReadonlyArray<readonly [up: number, right: number]> = [
    [0.01, WHEEL_RADIUS_M - 0.01],
    [0.01, -WHEEL_RADIUS_M + 0.01],
    [-WHEEL_RADIUS_M + 0.01, 0],
  ];
  for (const [up, right] of ends) {
    rig.add(
      steering,
      METAL,
      rod(onWheel(0.02, up * 0.3, right * 0.3), onWheel(0.002, up, right), 0.015, 0.01, 6),
    );
  }
  const hub = (forward: number, half: number) =>
    [
      [-0.8, -1],
      [0.8, -1],
      [1.1, 0.1],
      [0.8, 0.8],
      [-0.8, 0.8],
      [-1.1, 0.1],
    ].map(([right, up]) => onWheel(forward, up! * half, right! * half));
  rig.add(steering, DASH, loft([hub(-0.012, 0.045), hub(0, 0.056), hub(0.05, 0.05)]));
}

/** Satu penampang dasbor di `z`: bibir dekat, puncak, lalu turun ke kaca depan. */
const dashRing = (z: number, lift: number): Vec3[] => [
  [0.62, -0.62, z],
  [0.6, -0.36, z],
  [0.66, -0.245 + lift, z],
  [0.76, -0.225 + lift, z],
  [1.0, -0.265, z],
  [1.0, -0.62, z],
];

function addDashboard(rig: RigBuilder, body: Bone): void {
  const hood = [LEFT_EDGE_Z, -0.3, -0.19, -0.13, 0.13, 0.19, RIGHT_EDGE_Z];
  const lifts = [0, 0, 0.005, 0.03, 0.03, 0.005, 0];
  rig.add(body, DASH, loft(hood.map((z, i) => dashRing(z, lifts[i]!))));
  rig.add(body, DASH_TOP, box([0.02, 0.085, 0.2], [0.622, -0.35, -0.48]));
  rig.add(body, glossy('#3c6e8c'), box([0.004, 0.068, 0.17], [0.611, -0.35, -0.48]));
  for (const z of [-0.95, -0.72, -0.27, 0.36]) {
    rig.add(body, RUBBER, box([0.02, 0.05, 0.11], [0.613, -0.33, z]));
    rig.add(body, METAL, box([0.006, 0.005, 0.1], [0.602, -0.33, z]));
  }
  // Tuas lampu sein dan wiper di balik setir.
  rig.add(body, RUBBER, rod([0.56, -0.3, 0.04], [0.54, -0.265, 0.2], 0.008, 0.011));
  rig.add(body, RUBBER, rod([0.56, -0.3, -0.04], [0.54, -0.265, -0.2], 0.008, 0.011));
  rig.add(body, DASH, rod([0.52, -0.325, 0], [0.7, -0.4, 0], 0.045, 0.06, 8));
}

/** Pilar tipis, spion tengah, dan tepi kap mesin bercat. */
function addFrame(rig: RigBuilder, body: Bone): void {
  rig.add(body, DASH_TOP, rod([0.76, -0.27, 0.6], [0.34, 0.46, 0.46], 0.026, 0.024));
  rig.add(body, DASH_TOP, rod([0.95, -0.27, -1.08], [0.45, 0.46, -0.95], 0.026, 0.024));
  rig.add(body, DASH, box([1.1, 0.4, 0.08], [0.2, -0.47, 0.62]));
  rig.add(body, RUBBER, rod([0.5, 0.3, -0.36], [0.5, 0.4, -0.36], 0.008));
  rig.add(body, RUBBER, box([0.022, 0.066, 0.226], [0.512, 0.27, -0.36]));
  const hoodRing = (x: number, y: number, half: number): Vec3[] => [
    [x, y - 0.1, -0.36 - half],
    [x, y - 0.02, -0.36 - half],
    [x, y, -0.36 - half * 0.7],
    [x, y + 0.004, -0.36],
    [x, y, -0.36 + half * 0.7],
    [x, y - 0.02, -0.36 + half],
    [x, y - 0.1, -0.36 + half],
  ];
  rig.add(
    body,
    { paint: 1 },
    loft([hoodRing(1.02, -0.262, 0.76), hoodRing(1.45, -0.32, 0.74), hoodRing(1.7, -0.38, 0.68)]),
  );
}

export function buildSedulurCockpit(paint: string, rear: RearView): Cockpit {
  const rig = new RigBuilder();
  const body = rig.addBone([0, 0, 0]);
  const steering = rig.addBone(WHEEL_AT, body);
  addDashboard(rig, body);
  addFrame(rig, body);
  addSteeringWheel(rig, steering);
  for (const side of [1, -1] as const) {
    // Jam 9 dan 3: buku jari menghadap keluar, kelingking ke bawah.
    const grip = new Matrix4().makeTranslation(0, 0.012, side * WHEEL_RADIUS_M);
    const place = wheelPlace
      .clone()
      .multiply(grip)
      .multiply(new Matrix4().makeRotationX((side * Math.PI) / 2));
    const hand = addHand(rig, steering, { side, place, onLever: false });
    addSleeve(rig, body, hand, [0.08, -0.5, 0.3 * side], JACKET);
  }
  rig.build().setPaint(paint);
  attachMirrors(body, [mirrorGlass(new PlaneGeometry(0.21, 0.052), [0.5, 0.27, -0.36])], rear);
  const crackLook = new MeshBasicMaterial({ color: '#dfe8ea', transparent: true, opacity: 0.6 });
  const cracks = new Mesh(crackShape(CRACK_AT), crackLook);
  body.add(cracks);
  const panel = addInstrumentPanel(body, [0.63, -0.262, 0], 0.17, 0.35);
  return {
    root: rig.root,
    panel,
    cracks,
    animate({ steerAngle }) {
      const turn = WHEEL_MAX_RAD * Math.tanh((steerAngle * WHEEL_RATIO) / WHEEL_MAX_RAD);
      // Dilihat dari pengemudi, belok kiri memutar setir berlawanan jarum jam.
      steering.quaternion.setFromAxisAngle(wheelAxis, -turn);
    },
    dispose() {
      panel.dispose();
      disposeTree(rig.root);
    },
  };
}
