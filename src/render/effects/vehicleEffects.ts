import { Color, type Scene, Vector3 } from 'three';
import type { ImpactSide } from '../../sim/collide';
import type { Condition, ControlInput, Surface, VehicleClass } from '../../sim/types';
import { toScene } from '../coords';
import type { VehicleMotion } from '../motion';
import { Particles, type Puff } from './particles';

const DUST: Puff = {
  color: new Color('#b59a76'),
  opacity: 0.34,
  fromM: 0.4,
  toM: 2,
  lifeS: 1.1,
  fallMS2: 0.2,
};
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
const SPARK: Puff = {
  color: new Color('#ffc15a'),
  opacity: 1,
  fromM: 0.07,
  toM: 0.03,
  lifeS: 0.45,
  fallMS2: 9.8,
};

const DUST_FROM_MS = 3;
const DUST_PER_M = 1.6;
const MAX_DUST_PER_S = 24;
const SLIDE_FROM_MS = 1.6;
const SMOKE_PER_S = 30;
const SMOKING_ENGINE = 0.3;
const ENGINE_SMOKE_PER_S = { least: 5, most: 13 } as const;
/** Letak mesin dari tengah kendaraan. */
const ENGINE_M: Record<VehicleClass, { ahead: number; height: number }> = {
  bike: { ahead: -0.3, height: 0.45 },
  car: { ahead: 1.6, height: 0.95 },
};
const SPARK_FROM_MS = 2;
const SPARKS_PER_MS = 1.6;
const MAX_SPARKS = 18;
const REAR_AXLE_M: Record<VehicleClass, number> = { bike: 0.63, car: 1.25 };
const HALF_TRACK_M: Record<VehicleClass, number> = { bike: 0, car: 0.74 };
const HALF_LENGTH_M: Record<VehicleClass, number> = { bike: 0.95, car: 2.05 };
const SPARK_HEIGHT_M = 0.45;

export interface EffectFrame {
  motion: VehicleMotion;
  surface: Surface;
  control: ControlInput;
  /** Tumbukan terkeras sejak frame sebelumnya. */
  hit: number;
  hitSide: ImpactSide;
  condition: Condition;
}

const spread = (size: number) => (Math.random() - 0.5) * 2 * size;

/** Debu di tanah, asap ban saat selip, dan percikan saat menabrak. */
export class VehicleEffects {
  private readonly particles = new Particles();
  private readonly at = new Vector3();
  private readonly velocity = new Vector3();
  private owed = 0;
  private engineOwed = 0;

  constructor(scene: Scene) {
    scene.add(this.particles.mesh);
  }

  setLimit(limit: number): void {
    this.particles.limit = limit;
  }

  update(frame: EffectFrame, cls: VehicleClass, light: number, dt: number): void {
    const { motion, surface, control, hit } = frame;
    const speed = Math.abs(motion.speed);
    const isSliding = Math.abs(motion.slip) > SLIDE_FROM_MS || (control.handbrake && speed > DUST_FROM_MS);
    const isDusty = surface === 'dirt' && speed > DUST_FROM_MS;
    const dustRate = Math.min(MAX_DUST_PER_S, speed * DUST_PER_M);
    const smokeRate = isSliding ? SMOKE_PER_S : 0;
    this.owed = Math.min(4, this.owed + (isDusty ? dustRate : smokeRate) * dt);
    for (; this.owed >= 1; this.owed--) this.trail(isDusty ? DUST : SMOKE, motion, cls, light);
    this.smokeEngine(frame, cls, light, dt);
    if (hit > SPARK_FROM_MS) this.burst(frame, cls);
    this.particles.update(dt);
  }

  dispose(): void {
    this.particles.dispose();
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

  private burst({ motion, hit, hitSide }: EffectFrame, cls: VehicleClass): void {
    const { x, y, yaw } = motion;
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const reach = { front: 1, flank: 0, rear: -1 }[hitSide] * HALF_LENGTH_M[cls];
    toScene(this.at, x + c * reach, y + s * reach, SPARK_HEIGHT_M);
    const count = Math.min(MAX_SPARKS, hit * SPARKS_PER_MS);
    for (let i = 0; i < count; i++) {
      toScene(this.velocity, spread(3.5), spread(3.5), 1 + Math.random() * 2.5);
      this.particles.emit(SPARK, this.at, this.velocity, 1);
    }
  }
}
