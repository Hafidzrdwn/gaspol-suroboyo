import { DirectionalLight, HemisphereLight, PerspectiveCamera, Quaternion, Scene } from 'three';
import { lag } from '../../sim/math';
import { bodyTurn, type RiderHead } from '../camera/mountedCamera';
import type { VehicleMotion } from '../motion';
import type { Daylight } from '../sky/daylight';
import type { Cockpit, CockpitMotion } from './cockpit';
import type { Reading } from './instrumentPanel';

/** FOV kokpit tetap, jadi setang tidak mengecil saat pandangan melebar di kecepatan tinggi. */
const COCKPIT_FOV_DEG = 70;
const NEAR_M = 0.03;
const FAR_M = 6;
const HAND_RESPONSE_S = 0.07;

export type Grip = Omit<CockpitMotion, 'steerAngle'>;

/** Kokpit di scene sendiri, digambar setelah dunia dengan kedalaman baru. */
export class CockpitStage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(COCKPIT_FOV_DEG, 1, NEAR_M, FAR_M);
  private readonly cockpit: Cockpit;
  private readonly sun = new DirectionalLight();
  private readonly sky = new HemisphereLight();
  private readonly toVehicle = new Quaternion();
  private readonly hands: CockpitMotion = { steerAngle: 0, throttle: 0, leftLever: 0, rightLever: 0 };

  constructor(cockpit: Cockpit) {
    this.cockpit = cockpit;
    this.scene.add(cockpit.root, this.sun, this.sky);
  }

  update(motion: VehicleMotion, grip: Grip, reading: Reading, dt: number): void {
    const { hands } = this;
    hands.steerAngle = motion.steerAngle;
    hands.throttle = lag(hands.throttle, grip.throttle, dt, HAND_RESPONSE_S);
    hands.leftLever = lag(hands.leftLever, grip.leftLever, dt, HAND_RESPONSE_S);
    hands.rightLever = lag(hands.rightLever, grip.rightLever, dt, HAND_RESPONSE_S);
    this.cockpit.animate(hands);
    this.cockpit.panel.update(reading, dt);
  }

  /** Menyamakan arah kepala dan cahaya dengan dunia. */
  follow(head: RiderHead, motion: VehicleMotion, world: Daylight, aspect: number): void {
    this.camera.quaternion.copy(head.inCockpit);
    this.camera.position.set(head.slide, 0, 0);
    if (this.camera.aspect !== aspect) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    bodyTurn(this.toVehicle, motion).invert();
    this.sun.color.copy(world.sun.color);
    this.sun.intensity = world.sun.intensity;
    this.sun.position.copy(world.toLight).applyQuaternion(this.toVehicle);
    this.sky.color.copy(world.sky.color);
    this.sky.groundColor.copy(world.sky.groundColor);
    this.sky.intensity = world.sky.intensity;
    this.cockpit.panel.dim(world.lamps);
    this.sky.position.set(0, 1, 0).applyQuaternion(this.toVehicle);
  }

  showCracks(on: boolean): void {
    if (this.cockpit.cracks) this.cockpit.cracks.visible = on;
  }

  dispose(): void {
    this.cockpit.dispose();
  }
}
