import { Color, type Scene, Vector3 } from 'three';
import type { ImpactTier } from '../../sim/damage';
import type { Solid } from '../../sim/solidProps';
import type { VehicleClass } from '../../sim/types';
import { toScene } from '../coords';
import type { VehicleMotion } from '../motion';
import type { FallenPart } from '../vehicles/looseParts';
import type { Vec3 } from '../vehicles/shapes';
import { Debris } from './debris';
import type { Particles, Puff } from './particles';
import { SPILLS } from './spills';

const SPARK: Puff = {
  color: new Color('#ffc15a'),
  opacity: 1,
  fromM: 0.07,
  toM: 0.03,
  lifeS: 0.5,
  fallMS2: 9.8,
};
const BURST_SMOKE: Puff = {
  color: new Color('#8b8e92'),
  opacity: 0.4,
  fromM: 0.4,
  toM: 2.4,
  lifeS: 1.6,
  fallMS2: -0.5,
};
const SPARKS_FROM_MS = 2;
const SPARKS_PER_MS = 1.4;
const MAX_SPARKS = 18;
const HIT_HEIGHT_M = 0.5;
/** Asap terus keluar dari titik kena setelah tabrakan parah. */
const SMOKING_S = 3.5;
const SMOKE_PER_S = 7;
const GLASS = new Color('#cfe3e6');
const PLASTIC = new Color('#1f2226');
const GLASS_SIZE: Vec3 = [0.07, 0.012, 0.055];
const CHIP_SIZE: Vec3 = [0.16, 0.02, 0.1];
/** Banyaknya pecahan tiap jenis menurut tingkat benturan. */
const SHARDS: Record<ImpactTier, { glass: number; paint: number; plastic: number; smoke: number }> = {
  none: { glass: 0, paint: 0, plastic: 0, smoke: 0 },
  light: { glass: 0, paint: 0, plastic: 0, smoke: 0 },
  hard: { glass: 4, paint: 3, plastic: 2, smoke: 0 },
  severe: { glass: 9, paint: 7, plastic: 5, smoke: 8 },
};

export interface CrashFrame {
  motion: VehicleMotion;
  /** Tumbukan terkeras sejak frame sebelumnya, tingkatnya, dan titik kenanya dari tengah kendaraan. */
  hit: number;
  hitTier: ImpactTier;
  hitAheadM: number;
  hitLeftM: number;
  /** Benda jalan yang baru saja tertabrak. */
  broken: readonly Solid[];
  /** Tinggi tempat serpihan mendarat di satu titik. Di atas sungai, dasarnya. */
  floorAt(x: number, y: number): number;
}

/** Kendaraan yang menabrak, dan bagiannya yang lepas di frame ini. */
export interface CrashSource {
  cls: VehicleClass;
  paint: string;
  fallen: readonly FallenPart[];
}

const spread = (size: number) => (Math.random() - 0.5) * 2 * size;

/** Percikan, pecahan, dan asap dari kendaraan yang menabrak dan benda yang ditabraknya. */
export class CrashEffects {
  readonly debris = new Debris();
  private readonly particles: Particles;
  private readonly at = new Vector3();
  private readonly from = new Vector3();
  private readonly velocity = new Vector3();
  private readonly paint = new Color();
  private readonly partColor = new Color();
  private smokingS = 0;
  private smokeOwed = 0;
  private smokeAheadM = 0;

  constructor(scene: Scene, particles: Particles) {
    this.particles = particles;
    scene.add(this.debris.mesh);
  }

  update(frame: CrashFrame, source: CrashSource, light: number, dt: number): void {
    const { motion, hit, hitTier, hitAheadM, hitLeftM } = frame;
    if (hit > SPARKS_FROM_MS) this.sparks(frame);
    if (hitTier === 'hard' || hitTier === 'severe') {
      this.paint.set(source.paint);
      this.shatter(frame, source);
    }
    if (hitTier === 'severe') {
      this.smokingS = SMOKING_S;
      this.smokeAheadM = hitAheadM;
      this.placeOn(this.at, motion, hitAheadM, hitLeftM, HIT_HEIGHT_M);
      for (let i = 0; i < SHARDS.severe.smoke; i++) this.smoke(1.2, light);
    }
    this.keepSmoking(motion, light, dt);
    for (const solid of frame.broken) this.spill(solid);
    this.debris.update(frame.floorAt, dt);
  }

  dispose(): void {
    this.debris.dispose();
  }

  private placeOn(out: Vector3, { x, y, yaw }: VehicleMotion, ahead: number, left: number, height: number) {
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    toScene(out, x + c * ahead - s * left, y + s * ahead + c * left, height);
  }

  private sparks({ motion, hit, hitAheadM, hitLeftM }: CrashFrame): void {
    this.placeOn(this.at, motion, hitAheadM, hitLeftM, HIT_HEIGHT_M);
    const count = Math.min(MAX_SPARKS, hit * SPARKS_PER_MS);
    for (let i = 0; i < count; i++) {
      toScene(this.velocity, spread(4), spread(4), 1 + Math.random() * 3);
      this.particles.emit(SPARK, this.at, this.velocity, 1);
    }
  }

  /** Pecahan terpantul dari titik kena ke arah badan kendaraan, sisanya menyebar. */
  private shatter({ motion, hit, hitTier, hitAheadM, hitLeftM }: CrashFrame, { cls, fallen }: CrashSource) {
    this.placeOn(this.from, motion, hitAheadM, hitLeftM, HIT_HEIGHT_M);
    const back = Math.min(5, hit * 0.25) / (Math.hypot(hitAheadM, hitLeftM) || 1);
    const scatter = 1.5 + Math.min(3, hit * 0.12);
    const throwOne = (color: Color, size: Vec3) => {
      const [ahead, left] = [-hitAheadM * back, -hitLeftM * back];
      const [c, s] = [Math.cos(motion.yaw), Math.sin(motion.yaw)];
      const [vx, vy] = [c * ahead - s * left + spread(scatter), s * ahead + c * left + spread(scatter)];
      toScene(this.velocity, vx, vy, 1.5 + Math.random() * scatter);
      this.debris.emit(color, size, this.from, this.velocity);
    };
    const { glass, paint, plastic } = SHARDS[hitTier];
    if (cls === 'car') for (let i = 0; i < glass; i++) throwOne(GLASS, GLASS_SIZE);
    for (let i = 0; i < paint; i++) throwOne(this.paint, CHIP_SIZE);
    for (let i = 0; i < plastic; i++) throwOne(PLASTIC, CHIP_SIZE);
    for (const { at, size, color } of fallen) {
      this.placeOn(this.from, motion, at[0], -at[2], at[1]);
      throwOne(color ? this.partColor.set(color) : this.paint, size);
    }
  }

  private smoke(sideways: number, light: number): void {
    toScene(this.velocity, spread(sideways), spread(sideways), 0.5 + Math.random() * 0.8);
    this.particles.emit(BURST_SMOKE, this.at, this.velocity, light);
  }

  private keepSmoking(motion: VehicleMotion, light: number, dt: number): void {
    if (motion.drop < 0) this.smokingS = 0;
    if (this.smokingS <= 0) return;
    this.smokingS -= dt;
    this.placeOn(this.at, motion, this.smokeAheadM * 0.8, spread(0.2), 0.8);
    for (this.smokeOwed += SMOKE_PER_S * dt; this.smokeOwed >= 1; this.smokeOwed--) this.smoke(0.3, light);
  }

  private spill({ kind, knock, scale }: Solid): void {
    const spills = SPILLS[kind];
    if (!spills || !knock || knock.wasDown) return;
    const { x, y, heading, speed } = knock;
    const push = Math.min(7, speed * 0.6);
    for (const { color, size, count } of spills)
      for (let i = 0; i < count; i++) {
        toScene(this.at, x + spread(0.3) * scale, y + spread(0.3) * scale, 0.35 + Math.random() * 0.6);
        const [vx, vy] = [Math.cos(heading) * push, Math.sin(heading) * push];
        toScene(this.velocity, vx + spread(1.6), vy + spread(1.6), 1 + Math.random() * 2.2);
        this.debris.emit(color, size, this.at, this.velocity);
      }
  }
}
