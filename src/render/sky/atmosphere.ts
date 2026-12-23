export type Rgb = readonly [red: number, green: number, blue: number];

export interface Atmosphere {
  skyTop: Rgb;
  /** Juga warna kabut. */
  skyBottom: Rgb;
  /** Matahari di siang hari, bulan di malam hari. */
  light: Rgb;
  lightPower: number;
  skyPower: number;
  /** 0 siang, 1 malam. */
  night: number;
}

interface Keyframe extends Atmosphere {
  hour: number;
}

const HOURS_PER_DAY = 24;

function hexToRgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

type Colors = readonly [skyTop: string, skyBottom: string, light: string];
type Powers = readonly [light: number, sky: number, night: number];

const keyframe = (hour: number, colors: Colors, powers: Powers): Keyframe => ({
  hour,
  skyTop: hexToRgb(colors[0]),
  skyBottom: hexToRgb(colors[1]),
  light: hexToRgb(colors[2]),
  lightPower: powers[0],
  skyPower: powers[1],
  night: powers[2],
});
const night = (hour: number) => keyframe(hour, ['#0F1A30', '#26314B', '#A9BCE0'], [0.6, 0.9, 1]);
const noon = (hour: number) => keyframe(hour, ['#3E8FCB', '#CFE4EA', '#FFF6E3'], [3, 1.3, 0]);

// Malam dan siang ditulis dua kali supaya bertahan, bukan mulai berubah begitu puncaknya lewat.
const KEYFRAMES: readonly Keyframe[] = [
  night(4.25),
  keyframe(5 + 10 / 60, ['#3C5F86', '#E8B99A', '#FFD9B0'], [1.2, 0.9, 0.6]),
  noon(7.5),
  noon(15),
  keyframe(17.25, ['#4B78A8', '#FFC48A', '#FFB765'], [2.6, 1.1, 0.1]),
  keyframe(17 + 50 / 60, ['#2E3F6B', '#E07F62', '#FF8A5C'], [1, 0.8, 0.7]),
  night(20),
];

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

const mixRgb = (from: Rgb, to: Rgb, t: number): Rgb => [
  mix(from[0], to[0], t),
  mix(from[1], to[1], t),
  mix(from[2], to[2], t),
];

export function atmosphereAt(hours: number): Atmosphere {
  const nextIndex = KEYFRAMES.findIndex((frame) => frame.hour > hours);
  const next = KEYFRAMES.at(Math.max(nextIndex, 0)) as Keyframe;
  const previous = KEYFRAMES.at(nextIndex > 0 ? nextIndex - 1 : -1) as Keyframe;
  const elapsed = (hours - previous.hour + HOURS_PER_DAY) % HOURS_PER_DAY;
  const span = (next.hour - previous.hour + HOURS_PER_DAY) % HOURS_PER_DAY;
  const t = elapsed / span;
  return {
    skyTop: mixRgb(previous.skyTop, next.skyTop, t),
    skyBottom: mixRgb(previous.skyBottom, next.skyBottom, t),
    light: mixRgb(previous.light, next.light, t),
    lightPower: mix(previous.lightPower, next.lightPower, t),
    skyPower: mix(previous.skyPower, next.skyPower, t),
    night: mix(previous.night, next.night, t),
  };
}

export const toCssColor = (color: Rgb) => `rgb(${color.map(Math.round).join(' ')})`;

export function luminance(color: Rgb): number {
  const [red, green, blue] = color.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
