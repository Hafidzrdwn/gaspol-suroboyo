import { type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { clamp, lag } from '../../sim/math';
import type { VehicleClass } from '../../sim/types';
import { toScene } from '../coords';
import type { VehicleMotion } from '../motion';
import type { Vec3 } from '../vehicles/shapes';
import type { LookOffset } from './cameraModes';

const UP = new Vector3(0, 1, 0);
const FORWARD = new Vector3(1, 0, 0);
const RIGHT = new Vector3(0, 0, 1);
/** Kamera Three memandang ke -Z, kendaraan menghadap ke +X. */
const FACE_FORWARD_RAD = -Math.PI / 2;
const HEAD = {
  restPitchRad: -0.05,
  turnRad: (8 * Math.PI) / 180,
  fullTurnAccel: 4,
  turnResponseS: 0.25,
  nodPerAccel: 0.006,
  maxNodRad: 0.05,
  nodResponseS: 0.12,
  slidePerAccel: 0.0022,
  maxSlideM: 0.018,
} as const;
const LOOK_LIMIT_RAD = { yaw: 1.9, pitch: 0.5 } as const;
const WHEEL_VIEW: Record<VehicleClass, { at: Vec3; inwardRad: number; pitchRad: number }> = {
  bike: { at: [-0.05, 0.42, 0.55], inwardRad: 0.1, pitchRad: 0.02 },
  car: { at: [2.05, 0.55, 0], inwardRad: 0, pitchRad: 0.02 },
};
const WHEEL_TILT = 0.4;
/** Kamera roda menjauh saat motor rebah ke arahnya, supaya bodi tidak menembus kamera. */
const DODGE_PER_LEAN = 0.75;

const step = new Quaternion();

/** Kepala pengendara. `inCockpit` dan `slide` dipakai kamera kokpit. */
export class RiderHead {
  readonly inCockpit = new Quaternion();
  /** Kepala terdorong ke depan saat mengerem. */
  slide = 0;
  private turn = 0;
  private nod = 0;

  place(
    camera: PerspectiveCamera,
    motion: VehicleMotion,
    eye: Vec3,
    view: { look: LookOffset; horizonTilt: number },
    dt: number,
  ): void {
    const { look, horizonTilt } = view;
    const towardTurn = clamp(motion.lateralAccel / HEAD.fullTurnAccel, -1, 1) * HEAD.turnRad;
    this.turn = lag(this.turn, towardTurn, dt, HEAD.turnResponseS);
    const nod = clamp(motion.forwardAccel * HEAD.nodPerAccel, -HEAD.maxNodRad, HEAD.maxNodRad / 2);
    this.nod = lag(this.nod, nod, dt, HEAD.nodResponseS);
    const slide = clamp(-motion.forwardAccel * HEAD.slidePerAccel, -HEAD.maxSlideM, HEAD.maxSlideM);
    this.slide = lag(this.slide, slide, dt, HEAD.nodResponseS);
    const yaw = clamp(look.yaw, -LOOK_LIMIT_RAD.yaw, LOOK_LIMIT_RAD.yaw) + (look.behind ? Math.PI : 0);
    const pitch = clamp(look.pitch, -LOOK_LIMIT_RAD.pitch, LOOK_LIMIT_RAD.pitch);
    this.inCockpit
      .setFromAxisAngle(FORWARD, motion.lean * (1 - horizonTilt))
      .multiply(step.setFromAxisAngle(UP, yaw + this.turn))
      .multiply(step.setFromAxisAngle(RIGHT, HEAD.restPitchRad + this.nod + pitch))
      .multiply(step.setFromAxisAngle(UP, FACE_FORWARD_RAD));
    toScene(camera.position, motion.x, motion.y, motion.drop);
    bodyTurn(camera.quaternion, motion);
    camera.position.add(offset.set(...eye).applyQuaternion(camera.quaternion));
    camera.quaternion.multiply(this.inCockpit);
  }
}

const offset = new Vector3();

/** Arah badan kendaraan termasuk kemiringannya. Di jalan, anggukannya tidak ikut supaya cakrawala tenang. */
export const bodyTurn = (out: Quaternion, { yaw, lean, nose, drop }: VehicleMotion): Quaternion =>
  out
    .setFromAxisAngle(UP, yaw)
    .multiply(step.setFromAxisAngle(FORWARD, -lean))
    .multiply(step.setFromAxisAngle(RIGHT, drop === 0 ? 0 : nose));

/** Kamera rendah di samping roda depan motor atau di hidung mobil. */
export function placeWheelCamera(
  camera: PerspectiveCamera,
  motion: VehicleMotion,
  look: LookOffset,
  cls: VehicleClass,
): void {
  const { at, inwardRad, pitchRad } = WHEEL_VIEW[cls];
  const [forward, height, side] = at;
  const dodge = Math.max(0, -motion.lean) * DODGE_PER_LEAN;
  const turn = look.yaw + inwardRad + (look.behind ? Math.PI : 0);
  camera.quaternion.setFromAxisAngle(UP, motion.yaw);
  if (motion.drop !== 0) camera.quaternion.multiply(step.setFromAxisAngle(RIGHT, motion.nose));
  offset.set(forward, height, side + dodge).applyQuaternion(camera.quaternion);
  toScene(camera.position, motion.x, motion.y, motion.drop).add(offset);
  camera.quaternion
    .multiply(step.setFromAxisAngle(FORWARD, -motion.lean * WHEEL_TILT))
    .multiply(step.setFromAxisAngle(UP, turn))
    .multiply(step.setFromAxisAngle(RIGHT, pitchRad + clamp(look.pitch, -0.3, LOOK_LIMIT_RAD.pitch)))
    .multiply(step.setFromAxisAngle(UP, FACE_FORWARD_RAD));
}
