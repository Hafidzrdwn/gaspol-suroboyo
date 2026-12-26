import { BANK_LIP_M, type Basin, WATER_LEVEL_M } from './basin';
import { BUOYS, G, gather, isOverEdge, support } from './buoyancy';
import { bounceOff, type Impact } from './collide';
import { clamp } from './math';
import type { VehicleSpec, VehicleState } from './types';

const STEEPEST_RAD = 1.25;
/** Hambatan air: sebanding kecepatan, lalu sebanding kuadratnya. */
const DRAG = { sinkS: 2.2, sinkM: 0.25, driftS: 0.7, driftM: 0.15, turnS: 2.6 } as const;
const BANK_PUSH_M = 0.03;
const SUNK = { belowM: 0.5, afterS: 2.2, latestS: 8 } as const;

export type PlungePhase = 'dry' | 'air' | 'afloat' | 'sinking' | 'sunk';

/** Gerak naik turun dan miring kendaraan setelah rodanya melewati tepi. */
export interface Plunge {
  phase: PlungePhase;
  /** Tinggi roda terhadap aspal. */
  z: number;
  climb: number;
  /** Hidung naik positif, dan sisi kiri naik positif. */
  pitch: number;
  pitchRate: number;
  roll: number;
  rollRate: number;
  /** Lama sejak menyentuh air, dan bagian badan yang sudah kemasukan air. */
  wetS: number;
  flood: number;
  /** Kecepatan menghantam air di langkah ini, 0 di langkah lain. */
  splash: number;
}

export const createPlunge = (): Plunge => ({
  phase: 'dry',
  z: 0,
  climb: 0,
  pitch: 0,
  pitchRate: 0,
  roll: 0,
  rollRate: 0,
  wetS: 0,
  flood: 0,
  splash: 0,
});

/** Melayang: arah lajunya tetap walau badannya berputar. */
function coast(s: VehicleState, dt: number): void {
  const [cos, sin] = [Math.cos(s.yaw), Math.sin(s.yaw)];
  const [vx, vy] = [s.speed * cos - s.slip * sin, s.speed * sin + s.slip * cos];
  s.yaw += s.yawRate * dt;
  s.x += vx * dt;
  s.y += vy * dt;
  const [toCos, toSin] = [Math.cos(s.yaw), Math.sin(s.yaw)];
  s.speed = vx * toCos + vy * toSin;
  s.slip = vy * toCos - vx * toSin;
}

/** Badan yang sudah di bawah bibir tanggul tetap di sisi air. */
function keepOffBank(p: Plunge, spec: VehicleSpec, s: VehicleState, basin: Basin, impact: Impact): void {
  for (const [forward, radius] of spec.hull) {
    if (p.z + forward * Math.sin(p.pitch) > BANK_LIP_M) continue;
    const [x, y] = [s.x + Math.cos(s.yaw) * forward, s.y + Math.sin(s.yaw) * forward];
    let [nearest, nx, ny] = [Number.POSITIVE_INFINITY, 0, 0];
    basin.banks.forEachNear(x, y, ({ ax, ay, bx, by }) => {
      const [ex, ey] = [bx - ax, by - ay];
      const length = Math.hypot(ex, ey) || 1;
      const t = clamp(((x - ax) * ex + (y - ay) * ey) / (length * length), 0, 1);
      const away = Math.hypot(x - ax - ex * t, y - ay - ey * t);
      if (away >= Math.abs(nearest)) return;
      nearest = (x - ax) * -ey + (y - ay) * ex >= 0 ? away : -away;
      [nx, ny] = [-ey / length, ex / length];
    });
    if (nearest < radius) bounceOff(s, nx, ny, Math.min(BANK_PUSH_M, radius - nearest), impact);
  }
}

/** Air menahan laju, putaran, dan jatuhnya. */
function dragThrough(p: Plunge, s: VehicleState, wet: number, dt: number): void {
  const keep = (v: number, perS: number, perM: number) => v / (1 + (perS + perM * Math.abs(v)) * wet * dt);
  s.speed = keep(s.speed, DRAG.driftS, DRAG.driftM);
  s.slip = keep(s.slip, DRAG.driftS, DRAG.driftM);
  s.yawRate = keep(s.yawRate, DRAG.driftS, 0);
  p.climb = keep(p.climb, DRAG.sinkS, DRAG.sinkM);
  p.pitchRate = keep(p.pitchRate, DRAG.turnS, 0);
  p.rollRate = keep(p.rollRate, DRAG.turnS, 0);
}

function soak(p: Plunge, spec: VehicleSpec, s: VehicleState, dt: number): void {
  if (support.wet === 0) return;
  const { heightM, floodS } = BUOYS[spec.cls];
  if (p.wetS === 0) p.splash = Math.hypot(p.climb, 0.5 * s.speed, 0.5 * s.slip);
  p.wetS += dt;
  p.flood = Math.min(1, p.flood + dt / floodS);
  const isUnder = p.z + heightM < WATER_LEVEL_M - SUNK.belowM;
  if ((isUnder && p.wetS > SUNK.afterS) || p.wetS > SUNK.latestS) p.phase = 'sunk';
  else p.phase = p.flood < 1 ? 'afloat' : 'sinking';
}

/** Kembali menapak penuh, misalnya setelah mundur dari tepi. */
const hasLanded = (p: Plunge) =>
  support.wheels === 4 && Math.abs(p.climb) < 0.3 && Math.abs(p.pitch) < 0.03 && Math.abs(p.roll) < 0.03;

/**
 * Satu langkah jatuh, mengapung, atau tenggelam. Dipanggil hanya kalau `phase` bukan `dry`.
 * Mengembalikan benar selama rodanya masih mencengkeram, jadi kendaraannya masih bisa dikemudikan.
 */
export function stepPlunge(
  p: Plunge,
  { spec, s, basin }: { spec: VehicleSpec; s: VehicleState; basin: Basin },
  impact: Impact,
  dt: number,
): boolean {
  const buoy = BUOYS[spec.cls];
  p.splash = 0;
  gather(p, spec, s, basin);
  const { lift, pitch, roll, wheels, touching, wet } = support;
  p.climb += (lift - G) * dt;
  p.pitchRate += ((pitch - G * buoy.engineAheadM) / buoy.pitchArmM ** 2) * dt;
  p.rollRate += (roll / buoy.rollArmM ** 2) * dt;
  if (touching > 0 && wet === 0) {
    s.speed -= G * Math.sin(p.pitch) * dt;
    s.slip -= G * Math.sin(p.roll) * dt;
  }
  soak(p, spec, s, dt);
  dragThrough(p, s, wet, dt);
  p.z += p.climb * dt;
  p.pitch = clamp(p.pitch + p.pitchRate * dt, -STEEPEST_RAD, STEEPEST_RAD);
  p.roll = clamp(p.roll + p.rollRate * dt, -STEEPEST_RAD, STEEPEST_RAD);
  if (wheels < 2) coast(s, dt);
  keepOffBank(p, spec, s, basin, impact);
  if (p.phase === 'air' && hasLanded(p) && !isOverEdge(spec, s, basin)) Object.assign(p, createPlunge());
  return wheels >= 2;
}

/** Mulai jatuh dari kemiringan terakhirnya di jalan. */
export function startPlunge(p: Plunge, spec: VehicleSpec, s: VehicleState): void {
  Object.assign(p, createPlunge(), { phase: 'air', roll: -s.lean, rollRate: BUOYS[spec.cls].tipsRadS });
}
