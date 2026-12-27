import type { VehicleClass, VehicleSpec } from '../sim/types';
import { type CameraFeel, type CameraMode, nextMode } from './camera/cameraModes';
import { type CameraRide, CameraRig } from './camera/cameraRig';
import { placeTourCamera } from './camera/tourCamera';
import { CockpitStage } from './cockpit/cockpitStage';
import { VehicleEffects } from './effects/vehicleEffects';
import type { Quality } from './quality';
import type { View } from './renderer';
import type { Daylight } from './sky/daylight';
import type { StageFrame } from './stageFrame';
import { fallSideOf } from './vehicles/fallPose';
import { Headlight } from './vehicles/headlight';
import { Stance } from './vehicles/stance';
import type { VehicleLook } from './vehicles/vehicleLook';
import { VehicleView } from './vehicles/vehicleView';

const BRAKING_MS = 0.3;
/** Asap dan debu tepat di bawah lampu jalan, dibanding siang hari. */
const STREET_LIT = 0.5;
/** Bagian hentakan jalan yang ikut menggoyang kamera. */
const SEEN_HEAVE: Record<CameraMode, number> = { rider: 0.8, wheel: 1, chase: 0.25, far: 0.1 };

/** Kendaraan pemain di dunia: model luar, kokpit, dan kamera. */
export class VehicleStage {
  private readonly view: View;
  private readonly world: Daylight;
  private readonly headlight = new Headlight();
  private readonly effects: VehicleEffects;
  private hasSunShadow = false;
  private limits: Pick<Quality, 'particles' | 'debris'> = { particles: 0, debris: 0 };
  private readonly rig: CameraRig;
  private readonly modes: Record<VehicleClass, CameraMode> = { bike: 'chase', car: 'chase' };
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
    this.body.setSeen(mode !== 'rider' && !(mode === 'wheel' && this.cls === 'car'));
    if (mode === 'rider') this.openCockpit();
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
    const { body, cockpit } = this;
    this.isScreenCracked = false;
    this.look = look;
    this.spec = spec;
    this.body = this.addBody(spec);
    this.cockpit = null;
    this.openCockpit();
    // Yang lama dilepas belakangan, supaya shader yang sama tidak disusun ulang.
    body.dispose();
    cockpit?.dispose();
  }

  /** Dibangun lebih dulu dari dipakai, supaya pindah kamera tidak tersendat. */
  openCockpit(): CockpitStage {
    const { look } = this;
    this.cockpit ??= new CockpitStage((rear) => look.buildCockpit(look.paint, rear));
    return this.cockpit;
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
    this.body.update(motion, slowing || control.handbrake, world, dt);
    this.rig.update(frame, this.look.eye, dt);
    this.stance.update(motion, this.spec, frame.groundAt, dt);
    this.stance.applyTo(this.body.model, motion.heave);
    this.view.camera.position.y += this.stance.height + (motion.heave + motion.dip) * SEEN_HEAVE[this.mode];
    this.headlight.update(this.body.model, this.body.lampPower);
    const { particles, debris } = this.limits;
    this.effects.setLimit(world.effects.particles ? particles : 0, debris);
    const source = { cls, paint: this.look.paint, fallen: this.body.model.takeFallen() };
    const light = Math.min(1, world.brightness + STREET_LIT * world.lampAt(motion.x, motion.y));
    this.effects.update(frame, source, light, dt);
    world.update(this.view.camera, motion, dt);
    const cockpit = this.mode === 'rider' && !this.isDown ? this.cockpit : null;
    if (cockpit) {
      cockpit.update(motion, control, slowing, frame.reading, dt);
      cockpit.showCracks(this.isScreenCracked);
      cockpit.follow(this.rig.head, motion, world, this.view.camera.aspect);
    }
    world.mirrorSky(this.view.renderer);
    this.view.render(world, cockpit);
    cockpit?.drawBehind(this.view, world);
    world.mirrorWater(this.view, dt);
  }

  /** Kamera lepas untuk layar judul, sementara kendaraan diam di tempatnya. */
  renderTour(from: { x: number; y: number; yaw: number }, parked: CameraRide['motion'], dt: number): void {
    const { world, view } = this;
    this.body.setSeen(true);
    this.body.update(parked, false, world, dt);
    this.headlight.update(this.body.model, this.body.lampPower);
    placeTourCamera(view.camera, from);
    world.update(view.camera, from, dt);
    world.mirrorSky(view.renderer);
    view.render(world, null);
    world.mirrorWater(view, dt);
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
  private showFall({ motion, grid, down, flung, hitSide, hitTier, hitLeftM }: StageFrame): void {
    this.body.setFall(down, flung);
    if ((down > 0 || flung) && !this.isDown) {
      this.isDown = true;
      if (this.mode === 'rider' || this.mode === 'wheel') this.rig.setMode('chase', motion);
      this.body.setSeen(true);
      const side = fallSideOf(motion, grid, hitLeftM);
      this.body.startFall({ side, hitSide, isFlung: hitTier === 'severe' });
    }
  }

  private addBody(spec: VehicleSpec): VehicleView {
    const body = new VehicleView(this.look.build(this.look.paint), spec);
    body.setSunShadow(this.hasSunShadow);
    this.world.scene.add(body.model.root);
    return body;
  }
}
