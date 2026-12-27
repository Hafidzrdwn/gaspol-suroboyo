import { Color, Vector3 } from 'three';
import type { Air } from './air';

/** Sejauh ini Kalimas masih tembus pandang. */
const SEEN_M = 6;
/** Tiap meter ke bawah, cahayanya tinggal bagian ini. */
const LIGHT_PER_M = 0.72;
const ABOVE = new Color(0.15, 0.17, 0.07);
const BELOW = new Color(0.05, 0.06, 0.025);

const murk: Air = {
  top: new Color(),
  bottom: new Color(),
  light: new Color(0, 0, 0),
  toSun: new Vector3(0, 1, 0),
  glare: 0,
  hazePerM: 0.22,
  smog: 0,
  farM: SEEN_M,
};

/** Pengganti udara saat kamera di bawah permukaan. */
export function murkAt(depthM: number, brightness: number): Air {
  const light = brightness * LIGHT_PER_M ** depthM;
  murk.top.copy(ABOVE).multiplyScalar(light);
  murk.bottom.copy(BELOW).multiplyScalar(light);
  return murk;
}
