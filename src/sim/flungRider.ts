import { type Basin, isVoid, WATER_LEVEL_M } from './basin';
import type { Impact } from './collide';
import type { VehicleSpec, VehicleState } from './types';

const G = 9.81;
/** Tumbukan sekeras ini melemparkan pengendara melewati pagar, bukan hanya menjatuhkannya. */
const FLING_IMPACT_MS = 10;
const SEAT_M = 0.9;
/** Naik lebih dulu, jadi lewat di atas pagar setinggi satu meter. */
const HOP_MS = 3.4;
/** Bagian laju motor yang terbawa pengendara, dan yang tercepat. */
const KEPT_SHARE = 0.7;
const FASTEST_MS = 12;
/** Kalau titik jatuhnya bukan air, coba lebih dekat. */
const REACHES = [1, 0.75, 0.55, 0.4] as const;
/** Di air, lajunya habis dalam waktu ini, dan ia masuk sedalam ini sebelum muncul lagi. */
const DRIFT_S = 0.35;
const DIVE = { deepM: 1.5, atS: 0.4, floatM: 0.3, bobM: 0.05, bobRadS: 2.6 } as const;
const TREADS_WATER_S = 2.4;

/** Lama melayang dari sadel sampai menyentuh air. */
const AIR_S = (HOP_MS + Math.sqrt(HOP_MS ** 2 + 2 * G * (SEAT_M - WATER_LEVEL_M))) / G;
export const FLIGHT_S = AIR_S + TREADS_WATER_S;

/** Pengendara yang terlempar dari `x`, `y` ke sungai. */
export interface Flight {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface Velocity {
  vx: number;
  vy: number;
}

/** Laju mendatar dalam arah dunia, ditulis ke `out`. */
export function velocityOf(out: Velocity, { yaw, speed, slip }: VehicleState): Velocity {
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
  out.vx = speed * cos - slip * sin;
  out.vy = speed * sin + slip * cos;
  return out;
}

/** `before` adalah laju motor sesaat sebelum menabrak. `null` kalau ia tidak akan jatuh ke air. */
export function flingOver(
  spec: VehicleSpec,
  { x, y }: VehicleState,
  { before, impact, basin }: { before: Velocity; impact: Impact; basin: Basin },
): Flight | null {
  if (spec.cls !== 'bike' || impact.speed < FLING_IMPACT_MS) return null;
  const speed = Math.hypot(before.vx, before.vy);
  const kept = Math.min(speed * KEPT_SHARE, FASTEST_MS) / speed;
  for (const reach of REACHES) {
    const [vx, vy] = [before.vx * kept * reach, before.vy * kept * reach];
    if (isVoid(basin, x + vx * AIR_S, y + vy * AIR_S, 0)) return { x, y, vx, vy };
  }
  return null;
}

/** Letak pinggang pengendara, dan putaran badannya di udara. */
export interface FlightSpot {
  x: number;
  y: number;
  z: number;
  spin: number;
}
export const createFlightSpot = (): FlightSpot => ({ x: 0, y: 0, z: 0, spin: 0 });

export const hasSplashed = (ageS: number) => ageS >= AIR_S;

export function flightAt(out: FlightSpot, { x, y, vx, vy }: Flight, ageS: number): FlightSpot {
  const airS = Math.min(ageS, AIR_S);
  const wetS = ageS - airS;
  const carriedS = airS + DRIFT_S * (1 - Math.exp(-wetS / DRIFT_S));
  out.x = x + vx * carriedS;
  out.y = y + vy * carriedS;
  out.spin = airS / AIR_S;
  if (wetS === 0) {
    out.z = SEAT_M + HOP_MS * airS - (G * airS * airS) / 2;
    return out;
  }
  const dive = (wetS / DIVE.atS) * Math.exp(1 - wetS / DIVE.atS);
  const settled = 1 - Math.exp(-wetS / DIVE.atS);
  out.z =
    WATER_LEVEL_M - DIVE.deepM * dive - settled * (DIVE.floatM + DIVE.bobM * Math.sin(wetS * DIVE.bobRadS));
  return out;
}
