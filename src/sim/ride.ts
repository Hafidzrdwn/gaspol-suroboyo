import { clamp } from './math';
import type { RoughRoad } from './roughRoad';
import type { VehicleSpec, VehicleState } from './types';

const GRAVITY = 9.81;
/** Kecepatan naik terbesar saat terlontar, supaya lompatannya tetap wajar. */
const MAX_LAUNCH_MS = 1.5;

/** Naik turunnya kendaraan di atas jalan. Hanya tampilan, tidak memengaruhi laju. */
export interface Ride {
  /** Tinggi roda terhadap aspal dan mendongaknya badan, dalam meter dan radian. */
  heave: number;
  nose: number;
  climb: number;
}

export const createRide = (): Ride => ({ heave: 0, nose: 0, climb: 0 });

/** Roda menempel di jalan, atau melayang sebentar kalau polisi tidurnya diterjang. */
export function stepRide(
  ride: Ride,
  road: RoughRoad | undefined,
  spec: VehicleSpec,
  s: VehicleState,
  dt: number,
) {
  const half = spec.wheelbaseM / 2;
  const front = road?.heightUnder(spec, s, half) ?? 0;
  const rear = road?.heightUnder(spec, s, -half) ?? 0;
  const ground = (front + rear) / 2;
  const falling = ride.climb - GRAVITY * dt;
  const free = ride.heave + falling * dt;
  if (free > ground) {
    ride.heave = free;
    ride.climb = falling;
  } else {
    ride.climb = clamp((ground - ride.heave) / dt, -MAX_LAUNCH_MS, MAX_LAUNCH_MS);
    ride.heave = ground;
  }
  ride.nose = Math.atan2(front - rear, spec.wheelbaseM);
}
