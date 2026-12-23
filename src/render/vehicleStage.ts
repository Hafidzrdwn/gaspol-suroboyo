import type { ControlInput, VehicleClass, VehicleSpec } from '../sim/types';
import { type CameraFeel, type CameraMode, nextMode } from './camera/cameraModes';
import { type CameraRide, CameraRig } from './camera/cameraRig';
import type { Cockpit } from './cockpit/cockpit';
import { CockpitStage, type Grip } from './cockpit/cockpitStage';
import type { Reading } from './cockpit/instrumentPanel';
import type { View } from './renderer';
import type { Vec3 } from './vehicles/shapes';
import type { VehicleModel } from './vehicles/vehicleModel';
import { VehicleView } from './vehicles/vehicleView';
import type { WorldScene } from './worldScene';

const BRAKING_MS = 0.3;

export interface VehicleLook {
  paint: string;
  /** Letak mata pengendara di badan kendaraan. */
  eye: Vec3;
  build(paint: string): VehicleModel;
  buildCockpit(paint: string): Cockpit;
}

export interface StageFrame extends CameraRide {
  control: ControlInput;
  reading: Reading;
}

/** Kendaraan pemain di dunia: model luar, kokpit, dan kamera. */
export class VehicleStage {
  private readonly view: View;
  private readonly world: WorldScene;
  private readonly rig: CameraRig;
  private readonly modes: Record<VehicleClass, CameraMode> = { bike: 'chase', car: 'chase' };
  private readonly grip: Grip = { throttle: 0, leftLever: 0, rightLever: 0 };
  private look: VehicleLook;
  private cls: VehicleClass;
  private body: VehicleView;
  private cockpit: CockpitStage | null = null;

  constructor(view: View, world: WorldScene, look: VehicleLook, spec: VehicleSpec) {
    this.view = view;
    this.world = world;
    this.rig = new CameraRig(view.camera);
    this.look = look;
    this.cls = spec.cls;
    this.body = this.addBody(spec);
  }

  get mode(): CameraMode {
    return this.modes[this.cls];
  }

  get feel(): CameraFeel {
    return this.rig.feel;
  }

  setMode(mode: CameraMode, motion: CameraRide['motion']): void {
    this.modes[this.cls] = mode;
    this.rig.setMode(mode, motion);
    this.body.model.root.visible = mode !== 'rider' && !(mode === 'wheel' && this.cls === 'car');
    if (mode === 'rider') this.cockpit ??= new CockpitStage(this.look.buildCockpit(this.look.paint));
  }

  cycleMode(motion: CameraRide['motion']): void {
    this.setMode(nextMode(this.mode), motion);
  }

  /** Mengganti kendaraan, lalu memakai kamera terakhir untuk kelasnya. */
  swap(look: VehicleLook, spec: VehicleSpec): void {
    this.body.dispose();
    this.cockpit?.dispose();
    this.cockpit = null;
    this.look = look;
    this.cls = spec.cls;
    this.body = this.addBody(spec);
  }

  /** Dipanggil setelah kendaraan dipindah. */
  snap(motion: CameraRide['motion']): void {
    this.setMode(this.mode, motion);
    this.rig.snap(motion, this.cls);
  }

  render(frame: StageFrame, dt: number): void {
    const { motion, control } = frame;
    const slowing = control.brake > 0 && motion.speed > BRAKING_MS;
    this.body.update(motion, slowing || control.handbrake, dt);
    this.rig.update(frame, this.look.eye, dt);
    const cockpit = this.mode === 'rider' ? this.cockpit : null;
    if (cockpit) {
      const brake = slowing ? control.brake : 0;
      this.grip.throttle = control.throttle;
      this.grip.leftLever = control.handbrake ? 1 : brake;
      this.grip.rightLever = brake;
      cockpit.update(motion, this.grip, frame.reading, dt);
      cockpit.follow(this.rig.head, motion, this.world, this.view.camera.aspect);
    }
    this.world.update?.(this.view.camera);
    this.view.render(this.world.scene, cockpit);
  }

  dispose(): void {
    this.cockpit?.dispose();
    this.body.dispose();
  }

  private addBody(spec: VehicleSpec): VehicleView {
    const body = new VehicleView(this.look.build(this.look.paint), spec);
    this.world.scene.add(body.model.root);
    return body;
  }
}
