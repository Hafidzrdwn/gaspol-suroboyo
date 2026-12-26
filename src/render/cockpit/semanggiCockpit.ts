import { type Bone, CircleGeometry, Matrix4, Vector3 } from 'three';
import { type Finish, matte, metal } from '../vehicles/finish';
import { disposeTree, RigBuilder } from '../vehicles/rig';
import { box, loft, mirrored, rod, type Vec3 } from '../vehicles/shapes';
import type { Cockpit } from './cockpit';
import { addHand, addSleeve, type Hand } from './hands';
import { addInstrumentPanel } from './instrumentPanel';
import { attachMirrors, mirrorGlass, type RearView } from './mirrorGlass';

/** Letak mata di badan kendaraan. */
export const SEMANGGI_EYE: Vec3 = [0.02, 1.55, 0];
const DARK = '#1e2125';
const RUBBER = matte('#141619', 0.8);
const METAL = metal('#a3aab0');
const JACKET = matte('#2b4a5e');
const STEER_AXIS = new Vector3(-0.42, 0.91, 0).normalize();
const STEER_AT: Vec3 = [0.5, -0.27, 0];
const GRIP: Vec3 = [0.415, -0.225, 0.275];
const LEVER_PIVOT: Vec3 = [0.468, -0.215, 0.175];
const MIRROR: Vec3 = [0.5, -0.045, 0.325];
/** Tiap spion melihat sisinya sendiri dari pemandangan belakang. */
const MIRROR_SHARE = 0.45;
const THROTTLE_TWIST_RAD = 0.5;
const LEVER_PULL_RAD = 0.15;
const FINGER_PULL_RAD = 0.24;

const sided = ([x, y, z]: Vec3, side: number): Vec3 => [x, y, z * side];

function addBar(rig: RigBuilder, steering: Bone, side: 1 | -1): void {
  const [x, y] = GRIP;
  const tube = (finish: Finish, a: Vec3, b: Vec3, ra: number, rb = ra, sides = 8) =>
    rig.add(steering, finish, rod(sided(a, side), sided(b, side), ra, rb, sides));
  tube(DARK, [0.47, -0.235, 0.08], [x + 0.012, y, 0.2], 0.02);
  tube(RUBBER, [x + 0.01, y, 0.2], [x, y, 0.345], 0.0185, 0.0185, 10);
  tube(METAL, [x, y, 0.345], [x - 0.002, y, 0.366], 0.02, 0.016, 10);
  rig.add(steering, DARK, box([0.052, 0.05, 0.05], sided([x + 0.022, y + 0.004, 0.185], side)));
  rig.add(steering, '#c8372d', box([0.008, 0.012, 0.014], sided([x - 0.006, y + 0.014, 0.18], side)));
  rig.add(steering, METAL, box([0.008, 0.01, 0.016], sided([x - 0.006, y - 0.008, 0.188], side)));
  // Kabel melengkung dari pangkal tuas ke balik batok.
  tube(RUBBER, [0.475, -0.21, 0.165], [0.56, -0.19, 0.13], 0.0055, 0.0055, 5);
  tube(RUBBER, [0.56, -0.19, 0.13], [0.6, -0.24, 0.07], 0.0055, 0.0055, 5);
  tube(DARK, [0.47, -0.215, 0.165], [0.5, -0.12, 0.235], 0.0075, 0.0065, 6);
  tube(DARK, [0.5, -0.12, 0.235], sided(MIRROR, 1), 0.0065, 0.0065, 6);
}

function addLever(rig: RigBuilder, steering: Bone, side: 1 | -1): Bone {
  const lever = rig.addBone(sided(LEVER_PIVOT, side), steering);
  const joints: Vec3[] = [LEVER_PIVOT, [0.488, -0.222, 0.22], [0.482, -0.226, 0.3], [0.474, -0.224, 0.355]];
  for (let i = 1; i < joints.length; i++) {
    rig.add(lever, METAL, rod(sided(joints[i - 1]!, side), sided(joints[i]!, side), 0.0085, 0.0075, 6));
  }
  return lever;
}

function mirrorOn(rig: RigBuilder, steering: Bone, side: 1 | -1) {
  const [x, y, z] = MIRROR;
  const ring = (at: number, scale: number): Vec3[] =>
    Array.from({ length: 14 }, (_, i): Vec3 => {
      const angle = (i / 14) * 2 * Math.PI;
      return [at, y + Math.sin(angle) * 0.042 * scale, side * z + Math.cos(angle) * 0.07 * scale];
    });
  rig.add(steering, DARK, loft([ring(x, 1), ring(x + 0.014, 0.95), ring(x + 0.034, 0.55)]));
  const glass = new CircleGeometry(0.063, 20).scale(1, 0.56, 1);
  const [from, to] = side === 1 ? [1 - MIRROR_SHARE, 1] : [0, MIRROR_SHARE];
  return mirrorGlass(glass, [x - 0.0015, y, side * z], from, to);
}

/** Batok setang yang membingkai panel, dan tameng yang tetap diam di belakangnya. */
function addShells(rig: RigBuilder, body: Bone, steering: Bone): void {
  const shell = (x: number, low: number, high: number, half: number) =>
    mirrored(x, [
      [half * 0.8, low],
      [half, low + (high - low) * 0.45],
      [half * 0.82, high - 0.008],
      [half * 0.6, high],
    ]);
  const cowl = [
    shell(0.43, -0.262, -0.205, 0.115),
    shell(0.455, -0.275, -0.172, 0.135),
    shell(0.53, -0.28, -0.13, 0.142),
    shell(0.59, -0.28, -0.142, 0.115),
    shell(0.64, -0.26, -0.18, 0.06),
  ];
  rig.add(steering, { paint: 1 }, loft(cowl));
  const shield = [
    shell(0.44, -0.42, -0.335, 0.2),
    shell(0.52, -0.42, -0.3, 0.25),
    shell(0.64, -0.42, -0.31, 0.22),
    shell(0.74, -0.42, -0.35, 0.1),
  ];
  rig.add(body, { paint: 0.92 }, loft(shield));
}

export function buildSemanggiCockpit(paint: string, rear: RearView): Cockpit {
  const rig = new RigBuilder();
  const body = rig.addBone([0, 0, 0]);
  const steering = rig.addBone(STEER_AT, body);
  addShells(rig, body, steering);
  const parts = ([-1, 1] as const).map((side) => {
    addBar(rig, steering, side);
    const place = new Matrix4().makeTranslation(...sided(GRIP, side));
    const hand: Hand = addHand(rig, steering, { side, place, onLever: true });
    addSleeve(rig, body, hand, sided([0.06, -0.36, 0.4], side), JACKET);
    return { hand, lever: addLever(rig, steering, side), glass: mirrorOn(rig, steering, side) };
  });
  const [left, right] = parts as [(typeof parts)[number], (typeof parts)[number]];
  // Bingkai panel sedikit di atas lereng batok, condong ke mata.
  rig.add(
    steering,
    RUBBER,
    box([0.03, 0.092, 0.176], [0.01, 0, 0]).rotateZ(-0.72).translate(0.4735, -0.1545, 0),
  );
  rig.build().setPaint(paint);
  attachMirrors(steering, [left.glass, right.glass], rear);
  const panel = addInstrumentPanel(steering, [0.469, -0.1505, 0], 0.16, 0.72);
  return {
    root: rig.root,
    panel,
    cracks: null,
    animate({ steerAngle, throttle, leftLever, rightLever }) {
      steering.quaternion.setFromAxisAngle(STEER_AXIS, steerAngle);
      right.hand.wrist.rotation.z = throttle * THROTTLE_TWIST_RAD;
      left.lever.rotation.y = -leftLever * LEVER_PULL_RAD;
      right.lever.rotation.y = rightLever * LEVER_PULL_RAD;
      left.hand.leverFingers.rotation.z = -leftLever * FINGER_PULL_RAD;
      // Jari tetap di tuas walau pergelangan memutar gas.
      right.hand.leverFingers.rotation.z = -rightLever * FINGER_PULL_RAD - throttle * THROTTLE_TWIST_RAD;
    },
    dispose() {
      panel.dispose();
      disposeTree(rig.root);
    },
  };
}
