import { type Bone, type Object3D, SphereGeometry, Vector3 } from 'three';
import { glossy, matte } from './finish';
import type { RigBuilder } from './rig';
import { box, loft, mirrored, rod, type Vec3 } from './shapes';

const JACKET = matte('#2b4a5e');
const JACKET_TRIM = matte('#e9e4d6');
const TROUSERS = matte('#2a2d33');
const SHOES = matte('#d9dbdc', 0.75);
const GLOVES = matte('#191b1e');
const HELMET = glossy('#ffc233');
const VISOR = glossy('#14181d');

export interface RiderPose {
  hip: Vec3;
  shoulder: Vec3;
  head: Vec3;
  /** Titik sisi kanan. Sisi kiri dicerminkan. */
  knee: Vec3;
  foot: Vec3;
  elbow: Vec3;
  grip: Vec3;
}

export interface Rider {
  /** Seluruh badan, berputar di pinggul. */
  node: Object3D;
  /** Tangan menempel di setang, atau ikut badan saat jatuh. */
  hold(on: boolean): void;
}

const flip = ([x, y, z]: Vec3, side: number): Vec3 => [x, y, z * side];

function addTorso(rig: RigBuilder, body: Bone, { hip, shoulder }: RiderPose): void {
  const at = (t: number, back: number, front: number, half: number) => {
    const x = hip[0] + (shoulder[0] - hip[0]) * t;
    const y = hip[1] + (shoulder[1] - hip[1]) * t;
    const ring: Vec3[] = [
      [x - back, y, half * 0.7],
      [x, y, half],
      [x + front, y, half * 0.65],
    ];
    return [...ring, ...[...ring].reverse().map((p) => flip(p, -1))];
  };
  rig.add(body, TROUSERS, loft([at(-0.14, 0.13, 0.12, 0.15), at(0.12, 0.13, 0.13, 0.17)]));
  rig.add(
    body,
    JACKET,
    loft([
      at(0.08, 0.14, 0.14, 0.175),
      at(0.55, 0.14, 0.13, 0.185),
      at(0.92, 0.12, 0.1, 0.21),
      at(1.1, 0.06, 0.05, 0.1),
    ]),
  );
  rig.add(body, JACKET_TRIM, loft([at(0.66, 0.145, 0.13, 0.196), at(0.74, 0.14, 0.125, 0.2)]));
}

function addHead(rig: RigBuilder, body: Bone, [x, y, z]: Vec3): void {
  rig.add(body, JACKET, rod([x - 0.03, y - 0.2, z], [x, y - 0.08, z], 0.06));
  rig.add(body, HELMET, new SphereGeometry(0.15, 12, 9).scale(1.08, 1, 0.9).translate(x, y, z));
  rig.add(body, HELMET, box([0.12, 0.07, 0.2], [x + 0.09, y - 0.1, z]));
  const visor = mirrored(x + 0.115, [
    [0.075, y - 0.055],
    [0.1, y],
    [0.075, y + 0.055],
  ]);
  const front = mirrored(x + 0.172, [
    [0.045, y - 0.045],
    [0.062, y],
    [0.045, y + 0.045],
  ]);
  rig.add(body, VISOR, loft([visor, front]));
}

/** Bahu ikut badan, tangan ikut setang, sehingga lengan menyesuaikan sendiri saat setang diputar. */
function addArm(rig: RigBuilder, body: Bone, hands: Bone, pose: RiderPose, side: number): void {
  const shoulder = flip([pose.shoulder[0], pose.shoulder[1] - 0.03, 0.19], side);
  const elbow = flip(pose.elbow, side);
  const grip = flip(pose.grip, side);
  const share = (p: Vector3) => (p.x - elbow[0]) / (grip[0] - elbow[0]);
  const blend = { bone: hands, weight: (p: Vector3) => Math.min(1, Math.max(0, share(p))) };
  rig.add(body, JACKET, rod(shoulder, elbow, 0.068, 0.052));
  rig.add(body, JACKET, rod(elbow, grip, 0.052, 0.04), blend);
  rig.add(hands, GLOVES, box([0.09, 0.07, 0.1], [grip[0] + 0.02, grip[1], grip[2]]));
}

function addLeg(rig: RigBuilder, body: Bone, pose: RiderPose, side: number): void {
  const hip = flip([pose.hip[0] + 0.02, pose.hip[1], 0.1], side);
  const knee = flip(pose.knee, side);
  const foot = flip(pose.foot, side);
  rig.add(body, TROUSERS, rod(hip, knee, 0.088, 0.064));
  rig.add(body, TROUSERS, rod([knee[0], knee[1] + 0.02, knee[2]], foot, 0.064, 0.046));
  rig.add(body, SHOES, box([0.25, 0.08, 0.095], [foot[0] + 0.06, foot[1] - 0.03, foot[2]]));
}

export function addRider(rig: RigBuilder, body: Bone, steering: Bone, pose: RiderPose): Rider {
  const node = rig.addBone(pose.hip, body);
  const bar = steering.getWorldPosition(new Vector3());
  const hands = rig.addBone([bar.x, bar.y, bar.z], steering);
  addTorso(rig, node, pose);
  addHead(rig, node, pose.head);
  for (const side of [1, -1]) {
    addArm(rig, node, hands, pose, side);
    addLeg(rig, node, pose, side);
  }
  return {
    node,
    hold(on) {
      (on ? steering : node).add(hands);
      if (on) hands.position.set(0, 0, 0);
      else hands.position.copy(bar).sub(new Vector3(...pose.hip));
    },
  };
}
