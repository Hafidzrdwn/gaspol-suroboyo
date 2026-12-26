import { Color, type Scene, Vector3 } from 'three';
import { WATER_LEVEL_M } from '../../sim/basin';
import { clamp } from '../../sim/math';
import { toScene } from '../coords';
import type { VehicleMotion } from '../motion';
import { addRing, ageRings } from '../water/rings';
import { Particles, type Puff } from './particles';

const CAPACITY = 160;
/** Air butuh lebih banyak butir daripada debu. */
const PER_PARTICLE = 2;

const COLUMN: Puff = {
  color: new Color('#c4c8b0'),
  opacity: 0.8,
  fromM: 0.5,
  toM: 1.7,
  lifeS: 1.35,
  fallMS2: 9.8,
};
const DROP: Puff = { ...COLUMN, color: new Color('#dfe3d0'), opacity: 0.9, fromM: 0.09, toM: 0.05 };
const MIST: Puff = { ...COLUMN, opacity: 0.22, fromM: 1, toM: 3.6, lifeS: 1.9, fallMS2: 0.6 };
const BUBBLE: Puff = {
  color: new Color('#d9dccb'),
  opacity: 0.6,
  fromM: 0.05,
  toM: 0.17,
  lifeS: 0.8,
  fallMS2: 0,
};
const DRIP: Puff = { ...DROP, opacity: 0.7, fromM: 0.05, toM: 0.04, lifeS: 0.5 };

/** Hantaman sekeras ini memberi kolom air tertinggi. */
const FULL_SPLASH_MS = 13;
const COLUMN_COUNT = 56;
const CROWN_COUNT = 40;
/** Setelah kolom pertama runtuh, air yang menutup lagi menyembur sekali lagi di tengahnya. */
const JET = { delayS: 0.45, count: 12 } as const;
const BUBBLES_PER_S = 26;
const RING_EVERY_S = { still: 0.55, moving: 0.22 } as const;
/** Bagian laju kendaraan yang terbawa airnya. */
const DRAGGED = 0.5;
/** Haluan yang masih melaju menyibak air ke kiri dan kanan. */
const PLOUGH = { fromMs: 1.5, perM: 7, mostPerS: 60, aheadM: 1.4, sideM: 0.75 } as const;
/** Air menetes dari kolong selama kendaraan masih basah. */
const DRIPS = { perS: 16, fullS: 8 } as const;

export interface WaterFrame {
  motion: VehicleMotion;
  /** Hantaman ke air terkeras sejak frame sebelumnya. `speed` 0 kalau tidak ada. */
  splash: { x: number; y: number; speed: number };
  /** Sisa waktu kendaraan masih basah. */
  wetS: number;
}

const spread = (size: number) => (Math.random() - 0.5) * 2 * size;

/** Kolom air, percikan, cincin riak, gelembung, dan tetesan. */
export class WaterEffects {
  private readonly particles = new Particles(CAPACITY, Number.NEGATIVE_INFINITY, 1);
  private readonly at = new Vector3();
  private readonly velocity = new Vector3();
  private readonly jet = { x: 0, y: 0, power: 0, inS: 0 };
  private bubblesOwed = 0;
  private sprayOwed = 0;
  /** Hanyutnya percikan, dalam sumbu sim. */
  private readonly drift = { x: 0, y: 0 };
  private dripsOwed = 0;
  private sinceRingS = 0;

  constructor(scene: Scene) {
    scene.add(this.particles.mesh);
  }

  setLimit(particles: number): void {
    this.particles.limit = Math.min(CAPACITY, Math.round(particles * PER_PARTICLE));
  }

  update({ motion, splash, wetS }: WaterFrame, light: number, dt: number): void {
    const carried = Math.max(0, motion.speed) * DRAGGED;
    this.drift.x = Math.cos(motion.yaw) * carried;
    this.drift.y = Math.sin(motion.yaw) * carried;
    if (splash.speed > 0) this.burst(splash, light);
    this.spout(light, dt);
    if (motion.drop < WATER_LEVEL_M) {
      this.plough(motion, light, dt);
      this.bubble(motion, light, dt);
    }
    if (wetS > 0 && motion.drop === 0) this.drip(motion, wetS, light, dt);
    ageRings(dt);
    this.particles.update(dt);
  }

  dispose(): void {
    this.particles.dispose();
  }

  private burst({ x, y, speed }: WaterFrame['splash'], light: number): void {
    const power = clamp(speed / FULL_SPLASH_MS, 0.2, 1);
    // Kolamnya selebar mobil. Pengendara yang jatuh sendirian hanya menyibak sedikit air.
    const wideM = 1.9 * power;
    addRing(x, y, power);
    Object.assign(this.jet, { x, y, power, inS: JET.delayS });
    for (let i = 0; i < COLUMN_COUNT * power; i++) {
      const climb = (2.5 + Math.random() * 7) * power;
      this.toss(COLUMN, x + spread(wideM), y + spread(wideM), [spread(1.3), spread(1.3), climb], light);
    }
    for (let i = 0; i < CROWN_COUNT * power; i++) {
      const turn = Math.random() * 2 * Math.PI;
      const out = (2 + Math.random() * 4.5) * power;
      const way = [Math.cos(turn) * out, Math.sin(turn) * out, (3 + Math.random() * 5) * power] as const;
      this.toss(DROP, x + Math.cos(turn) * wideM, y + Math.sin(turn) * wideM, way, light);
    }
    for (let i = 0; i < 6 * power; i++)
      this.toss(MIST, x + spread(1), y + spread(1), [spread(0.8), spread(0.8), 1.4], light);
  }

  private spout(light: number, dt: number): void {
    const { jet } = this;
    if (jet.inS <= 0) return;
    jet.inS -= dt;
    if (jet.inS > 0) return;
    addRing(jet.x, jet.y, jet.power * 0.5);
    for (let i = 0; i < JET.count * jet.power; i++) {
      const climb = (4 + Math.random() * 3.5) * jet.power;
      this.toss(COLUMN, jet.x, jet.y, [spread(0.35), spread(0.35), climb], light);
    }
  }

  private plough({ x, y, yaw, speed }: VehicleMotion, light: number, dt: number): void {
    this.sinceRingS += dt;
    const isMoving = Math.abs(speed) > PLOUGH.fromMs;
    if (this.sinceRingS > (isMoving ? RING_EVERY_S.moving : RING_EVERY_S.still)) {
      this.sinceRingS = 0;
      addRing(x + spread(0.6), y + spread(0.6), Math.min(0.6, 0.16 + 0.05 * Math.abs(speed)));
    }
    if (!isMoving) return;
    const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
    const rate = Math.min(PLOUGH.mostPerS, Math.abs(speed) * PLOUGH.perM);
    for (this.sprayOwed += rate * dt; this.sprayOwed >= 1; this.sprayOwed--) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const ahead = PLOUGH.aheadM * Math.sign(speed) + spread(0.5);
      const left = side * PLOUGH.sideM;
      const out = side * (0.8 + Math.random() * 0.25 * Math.abs(speed));
      const [px, py] = [x + cos * ahead - sin * left, y + sin * ahead + cos * left];
      const puff = Math.random() < 0.4 ? COLUMN : DROP;
      this.toss(puff, px, py, [-sin * out, cos * out, 1.2 + Math.random() * 0.3 * Math.abs(speed)], light);
    }
  }

  /** Udara dari kabin naik ke permukaan selama kendaraan tenggelam. */
  private bubble({ x, y, drop }: VehicleMotion, light: number, dt: number): void {
    const deep = Math.min(WATER_LEVEL_M - drop, 2.2);
    for (this.bubblesOwed += BUBBLES_PER_S * dt; this.bubblesOwed >= 1; this.bubblesOwed--) {
      // Tepat sampai di permukaan saat umurnya habis.
      const from = Math.random() < 0.5 ? 0 : deep * Math.random();
      toScene(this.at, x + spread(1.5), y + spread(1.5), WATER_LEVEL_M + 0.02 - from);
      toScene(this.velocity, spread(0.1), spread(0.1), from / BUBBLE.lifeS);
      this.particles.emit(BUBBLE, this.at, this.velocity, light);
    }
  }

  private drip({ x, y }: VehicleMotion, wetS: number, light: number, dt: number): void {
    const rate = DRIPS.perS * Math.min(1, wetS / DRIPS.fullS);
    for (this.dripsOwed += rate * dt; this.dripsOwed >= 1; this.dripsOwed--) {
      toScene(this.at, x + spread(0.8), y + spread(0.8), 0.25 + Math.random() * 0.4);
      toScene(this.velocity, 0, 0, 0);
      this.particles.emit(DRIP, this.at, this.velocity, light);
    }
  }

  private toss(
    puff: Puff,
    x: number,
    y: number,
    [vx, vy, up]: readonly [number, number, number],
    light: number,
  ) {
    toScene(this.at, x, y, WATER_LEVEL_M + 0.05);
    toScene(this.velocity, vx + this.drift.x, vy + this.drift.y, up);
    this.particles.emit(puff, this.at, this.velocity, light);
  }
}
