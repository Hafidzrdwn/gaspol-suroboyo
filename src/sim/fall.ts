import type { Impact } from './collide';
import type { VehicleSpec, VehicleState } from './types';

const FALL_IMPACT_MS = 4.5;
const FALL_S = 1.4;

export function shouldFall(spec: VehicleSpec, s: VehicleState, impact: Impact): boolean {
  return spec.cls === 'bike' && s.fallTimer === 0 && impact.speed > FALL_IMPACT_MS;
}

/** 1 saat baru jatuh, turun ke 0 saat siap bangkit. */
export const downShare = (s: VehicleState) => s.fallTimer / FALL_S;

export function startFall(s: VehicleState): void {
  s.fallTimer = FALL_S;
  stopMotion(s);
}

/** Mengembalikan true tepat pada langkah pengendara siap bangkit. */
export function stepFall(s: VehicleState, dt: number): boolean {
  if (s.fallTimer === 0) return false;
  s.fallTimer = Math.max(0, s.fallTimer - dt);
  return s.fallTimer === 0;
}

export function standUp(s: VehicleState, x: number, y: number, yaw: number): void {
  s.x = x;
  s.y = y;
  s.yaw = yaw;
  s.gear = 1;
  stopMotion(s);
}

function stopMotion(s: VehicleState): void {
  s.speed = 0;
  s.slip = 0;
  s.yawRate = 0;
  s.steerAngle = 0;
  s.lean = 0;
}
