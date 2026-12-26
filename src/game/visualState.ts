import type { VehicleState } from '../sim/types';
import type { Pose } from '../world/roadPose';

/** Keadaan yang digambar, hasil interpolasi dua langkah sim. */
export interface VisualState extends Pose {
  speed: number;
  slip: number;
  steerAngle: number;
  lean: number;
  forwardAccel: number;
  lateralAccel: number;
  /** Naik turun dan mendongaknya kendaraan di polisi tidur dan lubang. */
  heave: number;
  nose: number;
  /** Amblasnya badan di atas lubang. */
  dip: number;
  /** Tinggi kendaraan terhadap aspal saat jatuh ke sungai, 0 di jalan. */
  drop: number;
  /** Lama pengendara terlempar dari motornya, 0 kalau masih di sadel. */
  flightS: number;
}

export const visualOf = (s: VehicleState): VisualState => ({
  x: s.x,
  y: s.y,
  yaw: s.yaw,
  speed: s.speed,
  slip: s.slip,
  steerAngle: s.steerAngle,
  lean: s.lean,
  forwardAccel: 0,
  lateralAccel: 0,
  heave: 0,
  nose: 0,
  dip: 0,
  drop: 0,
  flightS: 0,
});

export const VISUAL_KEYS = Object.keys(visualOf({} as VehicleState)) as Array<keyof VisualState>;
