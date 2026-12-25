export type InputDevice = 'keyboard' | 'gamepad' | 'touch';

/** Keinginan pemain dari satu alat. Belok positif ke kanan. */
export interface InputSource {
  readonly device: InputDevice;
  steer: number;
  throttle: number;
  brake: number;
  handbrake: boolean;
  /** Permintaan pindah gigi yang belum dipakai sim. */
  shift: -1 | 0 | 1;
  reset: boolean;
  /** Permintaan ganti kamera. */
  camera: boolean;
  /** Permintaan membuka menu jeda dan peta. */
  menu: boolean;
  map: boolean;
  behind: boolean;
  horn: boolean;
  /** Tombol layanan: isi bensin, perbaiki, atau panggil bantuan. */
  action: boolean;
  /** Benar kalau alat ini sedang disentuh pada frame ini. */
  active: boolean;
}

export const createSource = (device: InputDevice): InputSource => ({
  device,
  steer: 0,
  throttle: 0,
  brake: 0,
  handbrake: false,
  shift: 0,
  reset: false,
  camera: false,
  menu: false,
  map: false,
  behind: false,
  horn: false,
  action: false,
  active: false,
});

const STEER_IN_S = 0.18;
const STEER_OUT_S = 0.12;

/** Tombol belok hanya punya dua keadaan, jadi geraknya dihaluskan. */
export function easeSteer(current: number, target: number, dt: number): number {
  const returning = target === 0 || current * target < 0;
  const step = dt / (returning ? STEER_OUT_S : STEER_IN_S);
  return current < target ? Math.min(target, current + step) : Math.max(target, current - step);
}
