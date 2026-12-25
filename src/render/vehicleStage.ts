import type { ImpactSide } from '../sim/collide';
import type { VehicleClass, VehicleSpec } from '../sim/types';
import { type CameraFeel, type CameraMode, nextMode } from './camera/cameraModes';
import { type CameraRide, CameraRig } from './camera/cameraRig';
import { placeTourCamera } from './camera/tourCamera';
import type { Cockpit } from './cockpit/cockpit';
import { CockpitStage, type Grip } from './cockpit/cockpitStage';
import type { Reading } from './cockpit/instrumentPanel';
import { type EffectFrame, VehicleEffects } from './effects/vehicleEffects';
import type { Quality } from './quality';
import type { View } from './renderer';
import type { Daylight } from './sky/daylight';
import { fallSideOf } from './vehicles/fallPose';
import { Headlight } from './vehicles/headlight';
import type { Vec3 } from './vehicles/shapes';
import { Stance } from './vehicles/stance';
import type { VehicleModel } from './vehicles/vehicleModel';
import { VehicleView } from './vehicles/vehicleView';

const BRAKING_MS = 0.3;
/** Bagian hentakan jalan yang ikut menggoyang kamera. */
const SEEN_HEAVE: Record<CameraMode, number> = { rider: 0.8, wheel: 1, chase: 0.25, far: 0.1 };

export interface VehicleLook {
  paint: string;
  /** Letak mata pengendara di badan kendaraan. */
  eye: Vec3;
  build(paint: string): VehicleModel;
  buildCockpit(paint: string): Cockpit;
}

export interface StageFrame extends CameraRide, EffectFrame {
  hitSide: ImpactSide;
  reading: Reading;
}

/** Kendaraan pemain di dunia: model luar, kokpit, dan kamera. */
export class VehicleStage {
  private readonly view: View;
  private readonly world: Daylight;
  private readonly headlight: Headlight;
  private readonly effects: VehicleEffects;
  private hasSunShadow = false;
  private limits: Pick<Quality, 'particles' | 'debris'> = { particles: 0, debris: 0 };
  private readonly rig: CameraRig;
  private readonly modes: Record<VehicleClass, CameraMode> = { bike: 'chase', car: 'chase' };
  private readonly grip: Grip = { throttle: 0, leftLever: 0, rightLever: 0 };
  private look: VehicleLook;
  private spec: VehicleSpec;
  private body: VehicleView;
  private cockpit: CockpitStage | null = null;
  private isDown = false;
  private isScreenCracked = false;
  private readonly stance = new Stance();

  constructor(view: View, world: Daylight, look: VehicleLook, spec: VehicleSpec) {
    this.view = view;
    this.world = world;
    this.rig = new CameraRig(view.camera);
    this.headlight = new Headlight(world.scene);
    this.effects = new VehicleEffects(world.scene);
    this.look = look;
    this.spec = spec;
    this.body = this.addBody(spec);
  }

  private get cls(): VehicleClass {
    return this.spec.cls;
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

  /** Memakai pilihan kamera yang tersimpan untuk tiap kelas kendaraan. */
  useModes(modes: Record<VehicleClass, CameraMode>, motion: CameraRide['motion']): void {
    const before = this.mode;
    Object.assign(this.modes, modes);
    if (this.mode !== before) this.setMode(this.mode, motion);
  }

  setQuality({ shadow, particles, debris }: Quality): void {
    this.hasSunShadow = shadow !== 'none' && this.world.effects.shadow;
    this.body.setSunShadow(this.hasSunShadow);
    this.limits = { particles, debris };
  }

  cycleMode(motion: CameraRide['motion']): void {
    this.setMode(nextMode(this.mode), motion);
  }

  /** Mengganti kendaraan, lalu memakai kamera terakhir untuk kelasnya. */
  swap(look: VehicleLook, spec: VehicleSpec): void {
    this.body.dispose();
    this.cockpit?.dispose();
    this.cockpit = null;
    this.isScreenCracked = false;
    this.look = look;
    this.spec = spec;
    this.body = this.addBody(spec);
  }

  /** Dipanggil setelah kendaraan dipindah. */
  snap(motion: CameraRide['motion']): void {
    this.isDown = false;
    this.setMode(this.mode, motion);
    this.rig.snap(motion, this.cls);
  }

  render(frame: StageFrame, dt: number): void {
    const { motion, control } = frame;
    const { world, cls } = this;
    const slowing = control.brake > 0 && motion.speed > BRAKING_MS;
    this.showFall(frame);
    // Penyok dulu, supaya goresan di sekitarnya ikut tercat.
    this.strike(frame);
    this.body.setCondition(frame.condition.body);
    this.body.update(motion, slowing || control.handbrake, world.lamps, dt);
    this.rig.update(frame, this.look.eye, dt);
    this.stance.update(motion, this.spec, frame.groundAt, dt);
    this.stance.applyTo(this.body.model, motion.heave);
    this.view.camera.position.y += this.stance.height + motion.heave * SEEN_HEAVE[this.mode];
    this.headlight.update(motion, cls, world.lamps);
    const { particles, debris } = this.limits;
    this.effects.setLimit(world.effects.particles ? particles : 0, debris);
    const source = { cls, paint: this.look.paint, fallen: this.body.model.takeFallen() };
    this.effects.update(frame, source, world.brightness, dt);
    world.update(this.view.camera, motion, dt);
    const cockpit = this.mode === 'rider' && !this.isDown ? this.cockpit : null;
    if (cockpit) {
      const brake = slowing ? control.brake : 0;
      this.grip.throttle = control.throttle;
      this.grip.leftLever = control.handbrake ? 1 : brake;
      this.grip.rightLever = brake;
      cockpit.update(motion, this.grip, frame.reading, dt);
      cockpit.showCracks(this.isScreenCracked);
      cockpit.follow(this.rig.head, motion, world, this.view.camera.aspect);
    }
    this.view.render(world.scene, cockpit);
  }

  /** Kamera lepas untuk layar judul, sementara kendaraan diam di tempatnya. */
  renderTour(from: { x: number; y: number; yaw: number }, parked: CameraRide['motion'], dt: number): void {
    const { world, view } = this;
    this.body.model.root.visible = true;
    this.body.update(parked, false, world.lamps, dt);
    this.headlight.update(parked, this.cls, world.lamps);
    placeTourCamera(view.camera, from);
    world.update(view.camera, from, dt);
    view.render(world.scene, null);
  }

  dispose(): void {
    this.headlight.dispose();
    this.effects.dispose();
    this.cockpit?.dispose();
    this.body.dispose();
  }

  /** Tanpa kerusakan, bodi tetap mulus walau pecahannya berhamburan. */
  private strike({ condition, hitTier, hitAheadM, hitLeftM, hitSide }: StageFrame): void {
    if (condition.body === 1) this.isScreenCracked = false;
    else if (hitTier === 'hard' || hitTier === 'severe') {
      const isSevere = hitTier === 'severe';
      this.body.model.strike({ aheadM: hitAheadM, leftM: hitLeftM, side: hitSide, isSevere });
      this.isScreenCracked ||= hitSide === 'front';
    }
  }

  /** Jatuh selalu dilihat dari luar. Kamera pilihan pemain kembali lewat `snap` saat bangkit. */
  private showFall({ motion, grid, down, hitSide, hitTier }: StageFrame): void {
    if (down > 0 && !this.isDown) {
      this.isDown = true;
      if (this.mode === 'rider' || this.mode === 'wheel') this.rig.setMode('chase', motion);
      this.body.model.root.visible = true;
      this.body.startFall({ side: fallSideOf(motion, grid), hitSide, isFlung: hitTier === 'severe' });
    }
    this.body.setFall(down);
  }

  private addBody(spec: VehicleSpec): VehicleView {
    const body = new VehicleView(this.look.build(this.look.paint), spec);
    body.setSunShadow(this.hasSunShadow);
    this.world.scene.add(body.model.root);
    return body;
  }
}
