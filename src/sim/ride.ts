import { clamp, lag } from './math';
import type { RoughRoad } from './roughRoad';
import type { VehicleSpec, VehicleState } from './types';

const GRAVITY = 9.81;
/** Kecepatan naik terbesar saat terlontar, supaya lompatannya tetap wajar. */
const MAX_LAUNCH_MS = 1.5;
const NOSE_SMOOTH_S = 0.04;
const DIP_SMOOTH_S = 0.03;

/** Naik turunnya kendaraan di atas jalan. Hanya tampilan, tidak memengaruhi laju. */
export interface Ride {
  /** Tinggi roda terhadap aspal dan mendongaknya badan, dalam meter dan radian. */
  heave: number;
  nose: number;
  climb: number;
  /** Amblasnya badan saat roda masuk lubang, nol atau negatif. */
  dip: number;
}

export const createRide = (): Ride => ({ heave: 0, nose: 0, climb: 0, dip: 0 });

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
  // Lubang digambar rata di aspal, jadi rodanya tetap di permukaan dan badannya yang amblas.
  ride.dip = lag(ride.dip, (Math.min(front, 0) + Math.min(rear, 0)) / 2, dt, DIP_SMOOTH_S);
  const [frontTop, rearTop] = [Math.max(front, 0), Math.max(rear, 0)];
  ride.nose = lag(ride.nose, Math.atan2(frontTop - rearTop, spec.wheelbaseM), dt, NOSE_SMOOTH_S);
  // Mendongaknya sedikit terlambat, jadi badan diangkat sampai kedua roda di atas permukaan.
  const tilt = half * Math.sin(ride.nose);
  const ground = Math.max(frontTop - tilt, rearTop + tilt);
  const falling = ride.climb - GRAVITY * dt;
  const free = ride.heave + falling * dt;
  if (free > ground) {
    ride.heave = free;
    ride.climb = falling;
  } else {
    ride.climb = clamp((ground - ride.heave) / dt, -MAX_LAUNCH_MS, MAX_LAUNCH_MS);
    ride.heave = ground;
  }
}
