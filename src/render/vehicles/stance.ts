import { lag } from '../../sim/math';
import type { VehicleSpec } from '../../sim/types';
import type { VehicleMotion } from '../motion';
import type { VehicleModel } from './vehicleModel';

/** Ban turun dari trotoar secepat ini. Naiknya langsung, supaya tidak menembus tepinya. */
const DROP_S = 0.06;
/** Kamera mengikuti lebih pelan daripada ban. */
const EYE_S = 0.08;
/** Letak ban dari garis tengah dibanding setengah lebar bodi. */
const TRACK_SHARE = 0.85;
/** Titik di telapak ban, dibanding jari-jarinya, dan setinggi apa titik itu dari dasar ban. */
const TREAD = [-0.7, -0.4, 0, 0.4, 0.7].map((along) => ({ along, up: 1 - Math.sqrt(1 - along * along) }));
/** Setengah lebar telapak ban motor. Saat miring, tepinya yang menyentuh aspal. */
const HALF_TREAD_M = 0.033;

type GroundAt = (x: number, y: number) => number;

/** Tinggi dan miringnya kendaraan mengikuti tanah di bawah tiap ban. */
export class Stance {
  /** Tinggi tanah yang sudah dihaluskan, untuk kamera. */
  height = 0;
  /** Depan kiri, depan kanan, belakang kiri, belakang kanan. */
  private readonly wheels: [number, number, number, number] = [0, 0, 0, 0];
  private lift = 0;
  private nose = 0;
  private roll = 0;

  update(motion: VehicleMotion, spec: VehicleSpec, groundAt: GroundAt, dt: number): void {
    // Saat jatuh, tinggi dan miringnya sudah dihitung sim.
    if (motion.drop !== 0) this.letGo(dt);
    else this.follow(motion, spec, groundAt, dt);
  }

  private letGo(dt: number): void {
    this.wheels.fill(0);
    this.lift = lag(this.lift, 0, dt, DROP_S);
    this.nose = lag(this.nose, 0, dt, DROP_S);
    this.roll = lag(this.roll, 0, dt, DROP_S);
    this.height = lag(this.height, 0, dt, EYE_S);
  }

  private follow({ x, y, yaw, lean }: VehicleMotion, spec: VehicleSpec, groundAt: GroundAt, dt: number) {
    const { wheels } = this;
    const ahead = spec.wheelbaseM / 2;
    const side = spec.cls === 'car' ? spec.hull[0]![1] * TRACK_SHARE : 0;
    const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
    for (let i = 0; i < wheels.length; i++) {
      const forward = i < 2 ? ahead : -ahead;
      const left = i % 2 === 0 ? side : -side;
      let floor = Number.NEGATIVE_INFINITY;
      for (const { along, up } of TREAD) {
        const reach = forward + along * spec.wheelRadiusM;
        const ground = groundAt(x + cos * reach - sin * left, y + sin * reach + cos * left);
        floor = Math.max(floor, ground - up * spec.wheelRadiusM);
      }
      wheels[i] = Math.max(floor, lag(wheels[i]!, floor, dt, DROP_S));
    }
    const [frontLeft, frontRight, rearLeft, rearRight] = wheels;
    const rise = (frontLeft + frontRight - rearLeft - rearRight) / 2;
    const bank = (frontLeft + rearLeft - frontRight - rearRight) / 2;
    // Empat ban jarang sebidang, jadi diangkat sampai tidak ada yang terbenam.
    const twist = Math.abs(frontLeft + rearRight - frontRight - rearLeft) / 4;
    const middle = (frontLeft + frontRight + rearLeft + rearRight) / 4;
    this.lift = middle + twist + HALF_TREAD_M * Math.abs(Math.sin(lean));
    this.nose = Math.atan2(rise, 2 * ahead);
    this.roll = side && Math.atan2(bank, 2 * side);
    this.height = lag(this.height, middle, dt, EYE_S);
  }

  /** Dipanggil setelah pose biasa kendaraan dipasang. */
  applyTo({ root }: VehicleModel, heave: number): void {
    root.position.y += this.lift + heave;
    root.rotation.z += this.nose;
    root.rotation.x += this.roll;
  }
}
