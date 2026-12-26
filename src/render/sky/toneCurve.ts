import { type Color, Matrix3, SRGBColorSpace, Vector3 } from 'three';
import type { Rgb } from './atmosphere';

// Angka yang sama dengan ACESFilmicToneMapping milik Three, baris demi baris.
const INTO_ACES = new Matrix3(0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777);
const OUT_OF_ACES = new Matrix3(
  1.60475,
  -0.53108,
  -0.07367,
  -0.10208,
  1.10813,
  -0.00605,
  -0.00327,
  -0.07276,
  1.07602,
);
const FROM_SCREEN = OUT_OF_ACES.clone().invert();
const TO_SCENE = INTO_ACES.clone().invert();
/** Three membagi pencahayaan dengan angka ini sebelum kurvanya. */
const EXPOSURE_SCALE = 0.6;
/** Di atas ini kurvanya hampir datar, jadi kebalikannya meledak. */
const BRIGHTEST = 0.96;

const channel = new Vector3();

/** Terang sebelum kurva yang hasilnya `shown`. */
function beforeCurve(shown: number): number {
  const y = Math.min(BRIGHTEST, Math.max(0, shown));
  const a = 1 - 0.983729 * y;
  const b = 0.0245786 - 0.432951 * y;
  const c = -0.000090537 - 0.238081 * y;
  return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
}

/** Mengisi `out` dengan terang yang tampil persis sebagai warna layar `rgb` setelah kurva film. */
export function setFromScreen(out: Color, [r, g, b]: Rgb): Color {
  out.setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);
  channel.set(out.r, out.g, out.b).applyMatrix3(FROM_SCREEN);
  channel.set(beforeCurve(channel.x), beforeCurve(channel.y), beforeCurve(channel.z)).applyMatrix3(TO_SCENE);
  const { x, y, z } = channel.multiplyScalar(EXPOSURE_SCALE);
  return out.setRGB(Math.max(0, x), Math.max(0, y), Math.max(0, z));
}
