import { Color, type Scene, Vector3 } from 'three';
import type { Condition, ControlInput, Surface, VehicleClass } from '../../sim/types';
import { toScene } from '../coords';
import type { VehicleMotion } from '../motion';
import type { FallenPart } from '../vehicles/looseParts';
import { CrashEffects, type CrashFrame } from './crashEffects';
import { Particles, type Puff } from './particles';
import { type MarkLook, TyreMarks } from './tyreMarks';
import { WaterEffects, type WaterFrame } from './waterEffects';

const DUST: Puff = {
  color: new Color('#b59a76'),
  opacity: 0.34,
  fromM: 0.4,
  toM: 2,
  lifeS: 1.1,
  fallMS2: 0.2,
};
/** Debu tipis yang mengendap di tepi aspal. */
const ROADSIDE_DUST: Puff = { ...DUST, opacity: 0.26, fromM: 0.3, toM: 1.7, lifeS: 1 };
const SMOKE: Puff = {
  color: new Color('#d9dcdf'),
  opacity: 0.3,
  fromM: 0.35,
  toM: 1.9,
  lifeS: 0.9,
  fallMS2: -0.5,
};
const ENGINE_SMOKE: Puff = {
  color: new Color('#5c5f63'),
  opacity: 0.42,
  fromM: 0.25,
  toM: 1.5,
  lifeS: 1.5,
  fallMS2: -0.7,
};
const DUST_FROM_MS = 3;
const DUST_PER_M = 1.6;
const MAX_DUST_PER_S = 24;
const ROADSIDE = { fromMS: 6, perM: 1.8 } as const;
const SLIDE_FROM_MS = 1.6;
const SMOKE_PER_S = 30;
const SMOKING_ENGINE = 0.3;
const ENGINE_SMOKE_PER_S = { least: 5, most: 13 } as const;
/** Letak mesin dari tengah kendaraan. */
const ENGINE_M: Record<VehicleClass, { ahead: number; height: number }> = {
  bike: { ahead: -0.3, height: 0.45 },
  car: { ahead: 1.6, height: 0.95 },
};
const REAR_AXLE_M: Record<VehicleClass, number> = { bike: 0.63, car: 1.25 };
const HALF_TRACK_M: Record<VehicleClass, number> = { bike: 0, car: 0.74 };
/** Rem ditekan sedalam ini pada kecepatan ini meninggalkan jejak. */
const LOCKED_BRAKE = 0.9;
const LOCKED_FROM_MS = 7;
const MARKS: Record<Surface, Omit<MarkLook, 'halfWidthM'>> = {
  asphalt: { rgb: [0.012, 0.012, 0.014], opacity: 0.5 },
  paving: { rgb: [0.02, 0.018, 0.016], opacity: 0.38 },
  dirt: { rgb: [0.09, 0.058, 0.034], opacity: 0.5 },
};
const TREAD_HALF_M: Record<VehicleClass, number> = { bike: 0.045, car: 0.085 };

export interface EffectFrame extends CrashFrame, WaterFrame {
  surface: Surface;
  /** Banyaknya debu di permukaan jalan, 0 sampai 1. */
  dust: number;
  control: ControlInput;
  condition: Condition;
  /** Tinggi tanah di bawah kendaraan dalam meter. */
  ground: number;
  /** 1 saat baru jatuh, 0 saat berdiri. */
  down: number;
}

/** Yang perlu diketahui dari kendaraan yang sedang dipakai. */
export interface EffectSource {
  cls: VehicleClass;
  paint: string;
  fallen: readonly FallenPart[];
}

const spread = (size: number) => (Math.random() - 0.5) * 2 * size;

/** Debu di tanah, asap dan jejak ban saat selip, lalu semua akibat tabrakan. */
export class VehicleEffects {
  private readonly particles = new Particles();
  private readonly crash: CrashEffects;
  private readonly marks = new TyreMarks();
  private readonly water: WaterEffects;
  private readonly at = new Vector3();
  private readonly velocity = new Vector3();
  private owed = 0;
  private engineOwed = 0;

  constructor(scene: Scene) {
    this.crash = new CrashEffects(scene, this.particles);
    this.water = new WaterEffects(scene);
    scene.add(this.marks.mesh, this.particles.mesh);
  }

  setLimit(particles: number, debris: number): void {
    this.particles.limit = particles;
    this.crash.debris.limit = debris;
    this.water.setLimit(particles);
  }

  update(frame: EffectFrame, { cls, paint, fallen }: EffectSource, light: number, dt: number): void {
    if (frame.motion.drop < 0) this.marks.lift();
    else this.trackRoad(frame, cls, light, dt);
    this.crash.update(frame, fallen, paint, light, dt);
    this.water.update(frame, light, dt);
    this.particles.update(dt);
  }

  dispose(): void {
    this.particles.dispose();
    this.marks.dispose();
    this.crash.dispose();
    this.water.dispose();
  }

  /** Debu, asap, dan jejak selama rodanya masih di tanah. */
  private trackRoad(frame: EffectFrame, cls: VehicleClass, light: number, dt: number): void {
    const { motion, surface, control } = frame;
    const speed = Math.abs(motion.speed);
    const isSliding = Math.abs(motion.slip) > SLIDE_FROM_MS || (control.handbrake && speed > DUST_FROM_MS);
    const isDusty = surface === 'dirt' && speed > DUST_FROM_MS;
    const roadside = isDusty || speed < ROADSIDE.fromMS ? 0 : frame.dust * ROADSIDE.perM;
    const dustRate = Math.min(MAX_DUST_PER_S, speed * (isDusty ? DUST_PER_M : roadside));
    const isSmoking = isSliding && !isDusty;
    this.owed = Math.min(4, this.owed + (isSmoking ? SMOKE_PER_S : dustRate) * dt);
    const puff = isSmoking ? SMOKE : isDusty ? DUST : ROADSIDE_DUST;
    for (; this.owed >= 1; this.owed--) this.trail(puff, motion, cls, light);
    this.smokeEngine(frame, cls, light, dt);
    const isLocked = control.brake > LOCKED_BRAKE && motion.speed > LOCKED_FROM_MS;
    if (frame.down === 0 && (isSliding || isDusty || isLocked)) this.mark(frame, cls);
    else this.marks.lift();
  }

  private trail(puff: Puff, { x, y, yaw, speed }: VehicleMotion, cls: VehicleClass, light: number): void {
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const side = (Math.random() < 0.5 ? -1 : 1) * HALF_TRACK_M[cls];
    const back = REAR_AXLE_M[cls];
    toScene(this.at, x - c * back - s * side, y - s * back + c * side, 0.12);
    const drift = speed * 0.18;
    toScene(this.velocity, c * drift + spread(0.5), s * drift + spread(0.5), 0.5 + Math.random() * 0.6);
    this.particles.emit(puff, this.at, this.velocity, light);
  }

  private smokeEngine(
    { motion, condition }: EffectFrame,
    cls: VehicleClass,
    light: number,
    dt: number,
  ): void {
    const harm = 1 - condition.engine / SMOKING_ENGINE;
    if (harm <= 0) return;
    const { least, most } = ENGINE_SMOKE_PER_S;
    this.engineOwed = Math.min(2, this.engineOwed + (least + (most - least) * harm) * dt);
    const { ahead, height } = ENGINE_M[cls];
    const [x, y] = [motion.x + Math.cos(motion.yaw) * ahead, motion.y + Math.sin(motion.yaw) * ahead];
    for (; this.engineOwed >= 1; this.engineOwed--) {
      toScene(this.at, x + spread(0.15), y + spread(0.15), height);
      toScene(this.velocity, spread(0.25), spread(0.25), 0.7 + Math.random() * 0.5);
      this.particles.emit(ENGINE_SMOKE, this.at, this.velocity, light);
    }
  }

  private mark({ motion: { x, y, yaw }, surface, ground }: EffectFrame, cls: VehicleClass): void {
    const look = { ...MARKS[surface], halfWidthM: TREAD_HALF_M[cls] };
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const back = REAR_AXLE_M[cls];
    for (const wheel of cls === 'car' ? ([0, 1] as const) : ([0] as const)) {
      const side = (wheel === 0 ? 1 : -1) * HALF_TRACK_M[cls];
      this.marks.draw(wheel, x - c * back - s * side, y - s * back + c * side, ground, look);
    }
  }
}
