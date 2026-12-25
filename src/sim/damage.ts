import type { Impact } from './collide';
import { clamp } from './math';
import type { Condition } from './types';

const HARMLESS_IMPACT_MS = 2.5;
const HARD_IMPACT_MS = 7;
const SEVERE_IMPACT_MS = 14;
const FULL_DAMAGE_SPAN_MS = 22;
const DAMAGE_CURVE = 1.3;
const ENGINE_SHARE = 0.6;
const TIRES_SHARE = 0.4;
const WEAR_FROM_SLIP_MS = 1;
const WEAR_PER_SLIP_M = 0.002;
const REPAIR_S = 4;

export type ImpactTier = 'none' | 'light' | 'hard' | 'severe';

/** Tingkat benturan yang menentukan gambar, suara, dan getaran. Kerusakannya sendiri tetap mulus. */
export function tierOf(speed: number): ImpactTier {
  if (speed > SEVERE_IMPACT_MS) return 'severe';
  if (speed > HARD_IMPACT_MS) return 'hard';
  return speed > HARMLESS_IMPACT_MS ? 'light' : 'none';
}

export function applyImpact(condition: Condition, impact: Impact): void {
  const severity = clamp((impact.speed - HARMLESS_IMPACT_MS) / FULL_DAMAGE_SPAN_MS, 0, 1) ** DAMAGE_CURVE;
  condition.body = Math.max(0, condition.body - severity);
  if (impact.side === 'front') condition.engine = Math.max(0, condition.engine - ENGINE_SHARE * severity);
  if (impact.side === 'flank') condition.tires = Math.max(0, condition.tires - TIRES_SHARE * severity);
}

export function wearTires(condition: Condition, slip: number, dt: number): void {
  const sliding = Math.abs(slip);
  if (sliding < WEAR_FROM_SLIP_MS) return;
  condition.tires = Math.max(0, condition.tires - sliding * WEAR_PER_SLIP_M * dt);
}

export function repair(condition: Condition, dt: number): void {
  const gain = dt / REPAIR_S;
  condition.engine = Math.min(1, condition.engine + gain);
  condition.tires = Math.min(1, condition.tires + gain);
  condition.body = Math.min(1, condition.body + gain);
}
