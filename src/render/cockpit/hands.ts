import { type Bone, type BufferGeometry, Matrix4, Vector3 } from 'three';
import { type Finish, matte } from '../vehicles/finish';
import type { RigBuilder } from '../vehicles/rig';
import { loft, rod, type Vec3 } from '../vehicles/shapes';

/**
 * Tangan kanan menggenggam batang di sumbu Z: depan +X, buku jari di atas, kelingking ke +Z.
 * Tangan kiri dicerminkan lewat `side`.
 */
export interface HandOptions {
  side: 1 | -1;
  /** Memindahkan genggaman ke tempatnya di kokpit. */
  place: Matrix4;
  /** Telunjuk dan jari tengah lurus ke tuas rem. */
  onLever: boolean;
}

export interface Hand {
  /** Berputar di sumbu genggaman. */
  wrist: Bone;
  /** Jari yang menarik tuas, berputar di buku jari. */
  leverFingers: Bone;
  wristAt: Vec3;
}

const GLOVE = matte('#24272c', 0.8);
const PALM = matte('#191b1f');
const KNUCKLE: Finish = { paint: 0.62, rough: 0.85 };
const FINGER_SPACING_M = 0.0215;
const FINGER_RADIUS_M = 0.0112;
const WRIST: Vec3 = [-0.088, 0.006, -0.004];
const KNUCKLE_PIVOT: Vec3 = [0.012, 0.034, 0];
const CURLED: readonly Vec3[] = [
  [0.012, 0.034, 0],
  [0.043, 0.018, 0],
  [0.041, -0.016, 0],
  [0.012, -0.032, 0],
];
const REACHING: readonly Vec3[] = [
  [0.012, 0.034, 0],
  [0.05, 0.029, 0],
  [0.071, 0.01, 0],
  [0.07, -0.014, 0],
];

function backOfHand(): BufferGeometry {
  const ring = (x: number, low: number, high: number, from: number, to: number): Vec3[] => [
    [x, low, from],
    [x, low, to],
    [x + 0.002, high - 0.007, to + 0.003],
    [x, high, to - 0.012],
    [x, high, from + 0.012],
    [x + 0.002, high - 0.007, from - 0.003],
  ];
  return loft([
    ring(-0.096, -0.02, 0.028, -0.03, 0.025),
    ring(-0.06, -0.014, 0.038, -0.04, 0.037),
    ring(-0.015, 0.012, 0.047, -0.045, 0.045),
    ring(0.018, 0.018, 0.043, -0.044, 0.044),
  ]);
}

export function addHand(rig: RigBuilder, parent: Bone, { side, place, onLever }: HandOptions): Hand {
  const mirror = new Matrix4().makeScale(1, 1, side);
  const toCockpit = new Matrix4().multiplyMatrices(place, mirror);
  const at = (p: Vec3): Vec3 => new Vector3(...p).applyMatrix4(toCockpit).toArray();
  const wrist = rig.addBone(at([0, 0, 0]), parent);
  const leverFingers = rig.addBone(at(KNUCKLE_PIVOT), wrist);
  // `loft` membalik sisi yang terbalik karena cermin, jadi titiknya yang dipindah, bukan geometrinya.
  const tube = (bone: Bone, finish: Finish, a: Vec3, b: Vec3, ra: number, rb: number) =>
    rig.add(bone, finish, rod(at(a), at(b), ra, rb, 7));
  const moved = backOfHand().applyMatrix4(toCockpit);
  rig.add(wrist, GLOVE, side === 1 ? moved : flipFaces(moved));
  for (let i = 0; i < 4; i++) {
    const reaching = onLever && i < 2;
    const bone = reaching ? leverFingers : wrist;
    const z = (i - 1.5) * FINGER_SPACING_M;
    const joints = (reaching ? REACHING : CURLED).map(([x, y]): Vec3 => [x, y, z]);
    for (let j = 1; j < joints.length; j++) {
      const taper = FINGER_RADIUS_M * (1 - 0.08 * j);
      tube(bone, j === 1 ? GLOVE : PALM, joints[j - 1]!, joints[j]!, taper * 1.06, taper);
    }
    tube(wrist, KNUCKLE, [-0.006, 0.042, z], [0.02, 0.036, z], 0.0105, 0.0095);
  }
  tube(wrist, GLOVE, [-0.05, 0.004, -0.036], [-0.018, -0.022, -0.052], 0.016, 0.013);
  tube(wrist, PALM, [-0.018, -0.022, -0.052], [0.018, -0.026, -0.05], 0.013, 0.011);
  tube(wrist, KNUCKLE, [-0.082, 0.006, -0.003], [-0.118, 0.004, -0.004], 0.034, 0.041);
  return { wrist, leverFingers, wristAt: at(WRIST) };
}

function flipFaces(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute('position');
  const [a, b] = [new Vector3(), new Vector3()];
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i + 1);
    b.fromBufferAttribute(position, i + 2);
    position.setXYZ(i + 1, b.x, b.y, b.z);
    position.setXYZ(i + 2, a.x, a.y, a.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Lengan jaket dari luar layar ke pergelangan. Pangkalnya diam, ujungnya ikut tangan. */
export function addSleeve(rig: RigBuilder, body: Bone, hand: Hand, elbow: Vec3, cloth: Finish): void {
  const [end, start] = [new Vector3(...hand.wristAt), new Vector3(...elbow)];
  const axis = end.clone().sub(start);
  const share = (p: Vector3) => p.sub(start).dot(axis) / axis.lengthSq();
  const blend = { bone: hand.wrist, weight: (p: Vector3) => Math.min(1, Math.max(0, share(p))) };
  const middle = start.clone().lerp(end, 0.55).toArray();
  rig.add(body, cloth, rod(elbow, middle, 0.075, 0.058, 9), blend);
  rig.add(body, cloth, rod(middle, start.clone().lerp(end, 0.9).toArray(), 0.058, 0.045, 9), blend);
}
