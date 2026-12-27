import { Color, type HemisphereLight, type Light, SRGBColorSpace } from 'three';
import { clamp } from '../../sim/math';
import type { Atmosphere } from './atmosphere';
import { setFromScreen } from './toneCurve';

const WHITE = new Color('#ffffff');
/** Cahaya langit dibuat lebih pucat dari langitnya, supaya sisi teduh tidak biru pekat. */
const SKY_LIGHT_PALE = 0.55;

/** Lampu menyala bertahap di sekitar ambang malam 0,35. */
const LAMPS_ON = { from: 0.35, to: 0.45 } as const;
/** Jumlah kekuatan matahari dan langit di siang terik. */
const FULL_POWER = 5.4;

/** 0 mati, 1 menyala, dari `nightFactor`. */
export const lampsAt = (night: number): number =>
  clamp((night - LAMPS_ON.from) / (LAMPS_ON.to - LAMPS_ON.from), 0, 1);

export const brightnessOf = (sun: Light, sky: Light): number =>
  Math.min(1, 0.12 + (sun.intensity + sky.intensity) / FULL_POWER);

/** Warna langit, matahari, dan cahaya langit untuk keadaan udara ini. */
export function paintSky(
  { skyTop, skyBottom, skyPower, light: shine }: Atmosphere,
  { top, bottom }: { top: Color; bottom: Color },
  light: Color,
  sky: HemisphereLight,
): void {
  setFromScreen(top, skyTop);
  setFromScreen(bottom, skyBottom);
  light.setRGB(shine[0] / 255, shine[1] / 255, shine[2] / 255, SRGBColorSpace);
  // Hanya rona langit yang dipakai. Terangnya sudah diatur `skyPower`.
  sky.color
    .copy(top)
    .multiplyScalar(1 / Math.max(top.r, top.g, top.b))
    .lerp(WHITE, SKY_LIGHT_PALE);
  sky.intensity = skyPower;
}
