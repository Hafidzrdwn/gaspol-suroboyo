import { DirectionalLight, Group, HemisphereLight, PerspectiveCamera, Scene } from 'three';
import { lag } from '../../sim/math';
import type { ControlInput } from '../../sim/types';
import { bodyTurn, type RiderHead } from '../camera/mountedCamera';
import type { VehicleMotion } from '../motion';
import type { View } from '../renderer';
import type { Daylight } from '../sky/daylight';
import type { Cockpit, CockpitMotion } from './cockpit';
import type { Reading } from './instrumentPanel';
import { RearView } from './mirrorGlass';

/** FOV kokpit tetap, jadi setang tidak mengecil saat pandangan melebar di kecepatan tinggi. */
const COCKPIT_FOV_DEG = 70;
const NEAR_M = 0.03;
const FAR_M = 6;
const HAND_RESPONSE_S = 0.07;
/** Cahaya lampu jalan yang sampai ke dalam kokpit, dalam satuan cahaya langit. */
const STREET_LIGHT = 2.2;

/** Kokpit di scene sendiri, digambar setelah dunia dengan kedalaman baru. */
export class CockpitStage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(COCKPIT_FOV_DEG, 1, NEAR_M, FAR_M);
  private readonly cockpit: Cockpit;
  private readonly rear = new RearView();
  private readonly sun = new DirectionalLight();
  private readonly sky = new HemisphereLight();
  /** Menghadap sama dengan kendaraan di dunia, jadi cahaya dan pantulan langit tidak perlu diputar. */
  private readonly cabin = new Group();
  private readonly hands: CockpitMotion = { steerAngle: 0, throttle: 0, leftLever: 0, rightLever: 0 };

  constructor(build: (rear: RearView) => Cockpit) {
    this.cockpit = build(this.rear);
    this.cabin.add(this.cockpit.root, this.camera);
    this.scene.add(this.cabin, this.sun, this.sky);
  }

  update(motion: VehicleMotion, control: ControlInput, slowing: boolean, reading: Reading, dt: number): void {
    const { hands } = this;
    const brake = slowing ? control.brake : 0;
    hands.steerAngle = motion.steerAngle;
    hands.throttle = lag(hands.throttle, control.throttle, dt, HAND_RESPONSE_S);
    hands.leftLever = lag(hands.leftLever, control.handbrake ? 1 : brake, dt, HAND_RESPONSE_S);
    hands.rightLever = lag(hands.rightLever, brake, dt, HAND_RESPONSE_S);
    this.cockpit.animate(hands);
    this.cockpit.panel.update(reading, dt);
  }

  /** Menyamakan arah kepala dan cahaya dengan dunia. */
  follow(head: RiderHead, motion: VehicleMotion, world: Daylight, aspect: number): void {
    bodyTurn(this.cabin.quaternion, motion);
    this.camera.quaternion.copy(head.inCockpit);
    this.camera.position.set(head.slide, 0, 0);
    if (this.camera.aspect !== aspect) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    this.sun.color.copy(world.sun.color);
    this.sun.intensity = world.sun.intensity;
    this.sun.position.copy(world.toLight);
    this.sky.color.copy(world.sky.color);
    this.sky.groundColor.copy(world.sky.groundColor);
    // Dasbor dan tangan ikut terang tiap kali lewat di bawah lampu jalan.
    this.sky.intensity = world.sky.intensity + STREET_LIGHT * world.lampAt(motion.x, motion.y);
    this.cockpit.panel.dim(world.lamps);
    this.rear.face(motion.yaw);
  }

  /** Mengisi spion untuk frame berikutnya. */
  drawBehind({ renderer, camera, isHdr }: View, world: Daylight): void {
    if (world.hasLiveMirrors) this.rear.draw(renderer, world, camera, isHdr);
    else this.rear.rest();
  }

  showCracks(on: boolean): void {
    if (this.cockpit.cracks) this.cockpit.cracks.visible = on;
  }

  dispose(): void {
    this.rear.dispose();
    this.cockpit.dispose();
  }
}
