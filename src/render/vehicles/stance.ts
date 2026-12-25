import { lag } from '../../sim/math';
import type { VehicleSpec } from '../../sim/types';
import type { VehicleMotion } from '../motion';
import type { VehicleModel } from './vehicleModel';

/** Lama ban naik ke trotoar. */
const KERB_CLIMB_S = 0.06;
/** Letak ban dari garis tengah dibanding setengah lebar bodi. */
const TRACK_SHARE = 0.85;

type GroundAt = (x: number, y: number) => number;

/** Tinggi dan miringnya kendaraan mengikuti tanah di bawah tiap ban. */
export class Stance {
  height = 0;
  private nose = 0;
  private roll = 0;

  update({ x, y, yaw }: VehicleMotion, spec: VehicleSpec, groundAt: GroundAt, dt: number): void {
    const ahead = spec.wheelbaseM / 2;
    const side = spec.cls === 'car' ? spec.hull[0]![1] * TRACK_SHARE : 0;
    const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
    const under = (forward: number, left: number) =>
      groundAt(x + cos * forward - sin * left, y + sin * forward + cos * left);
    const [frontLeft, frontRight] = [under(ahead, side), under(ahead, -side)];
    const [rearLeft, rearRight] = [under(-ahead, side), under(-ahead, -side)];
    const rise = (frontLeft + frontRight - rearLeft - rearRight) / 2;
    const bank = (frontLeft + rearLeft - frontRight - rearRight) / 2;
    // Empat ban jarang sebidang, jadi diangkat sampai tidak ada yang terbenam.
    const twist = Math.abs(frontLeft + rearRight - frontRight - rearLeft) / 4;
    const middle = (frontLeft + frontRight + rearLeft + rearRight) / 4;
    this.height = lag(this.height, middle + twist, dt, KERB_CLIMB_S);
    this.nose = lag(this.nose, Math.atan2(rise, 2 * ahead), dt, KERB_CLIMB_S);
    this.roll = lag(this.roll, side && Math.atan2(bank, 2 * side), dt, KERB_CLIMB_S);
  }

  /** Dipanggil setelah pose biasa kendaraan dipasang. */
  applyTo({ root }: VehicleModel, heave: number): void {
    root.position.y += this.height + heave;
    root.rotation.z += this.nose;
    root.rotation.x += this.roll;
  }
}
