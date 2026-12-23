export type Rgb = readonly [red: number, green: number, blue: number];

export interface Atmosphere {
  skyTop: Rgb;
  skyBottom: Rgb;
}

interface Keyframe extends Atmosphere {
  hour: number;
}

const HOURS_PER_DAY = 24;

function hexToRgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

const keyframe = (hour: number, skyTop: string, skyBottom: string): Keyframe => ({
  hour,
  skyTop: hexToRgb(skyTop),
  skyBottom: hexToRgb(skyBottom),
});

// Malam ditulis dua kali supaya langit tetap gelap sampai menjelang subuh.
const KEYFRAMES: readonly Keyframe[] = [
  keyframe(4.25, '#0F1A30', '#26314B'),
  keyframe(5 + 10 / 60, '#3C5F86', '#E8B99A'),
  keyframe(11, '#3E8FCB', '#CFE4EA'),
  keyframe(17.25, '#4B78A8', '#FFC48A'),
  keyframe(17 + 50 / 60, '#2E3F6B', '#E07F62'),
  keyframe(20, '#0F1A30', '#26314B'),
];

const mix = (from: number, to: number, t: number) => Math.round(from + (to - from) * t);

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
  };
}

export const toCssColor = (color: Rgb) => `rgb(${color.join(' ')})`;

export function luminance(color: Rgb): number {
  const [red, green, blue] = color.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
