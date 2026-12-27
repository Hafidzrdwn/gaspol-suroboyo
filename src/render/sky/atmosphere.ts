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
  /** Kuatnya silau dan pendar di sekitar matahari. */
  glare: number;
  /** Kabut tipis per meter di dekat tanah. */
  hazePerM: number;
  /** Tebalnya lapisan polusi cokelat di kaki langit. */
  smog: number;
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
type Powers = readonly [
  light: number,
  sky: number,
  night: number,
  glare: number,
  hazePerM: number,
  smog: number,
];

const keyframe = (hour: number, colors: Colors, powers: Powers): Keyframe => ({
  hour,
  skyTop: hexToRgb(colors[0]),
  skyBottom: hexToRgb(colors[1]),
  light: hexToRgb(colors[2]),
  lightPower: powers[0],
  skyPower: powers[1],
  night: powers[2],
  glare: powers[3],
  hazePerM: powers[4],
  smog: powers[5],
});
const night = (hour: number) =>
  keyframe(hour, ['#0D1529', '#2C3248', '#A9BCE0'], [0.5, 0.62, 1, 0, 0.0007, 0.3]);
/** Langit pucat karena uap air dan debu, dan bayangannya pekat karena matahari nyaris tegak lurus. */
const noon = (hour: number) =>
  keyframe(hour, ['#6A9EC9', '#DDDCD0', '#FFF4DE'], [4.5, 1.5, 0, 0.5, 0.0011, 0.6]);

// Malam dan siang ditulis dua kali supaya bertahan, bukan mulai berubah begitu puncaknya lewat.
const KEYFRAMES: readonly Keyframe[] = [
  night(4.25),
  keyframe(5 + 10 / 60, ['#50739E', '#EDC4A6', '#FFD9B0'], [2.2, 1.5, 0.6, 0.8, 0.0014, 0.4]),
  keyframe(7.5, ['#4C8CC4', '#D3DFE2', '#FFF3DA'], [3.6, 1.65, 0, 0.5, 0.0008, 0.35]),
  noon(10.5),
  noon(15),
  keyframe(17.25, ['#7FA6C6', '#F1E0C2', '#FFC78E'], [5.2, 2.2, 0.1, 1, 0.0013, 0.5]),
  keyframe(17 + 50 / 60, ['#34436E', '#E58A63', '#FF8A5C'], [1.6, 1.2, 0.7, 0.8, 0.0012, 0.4]),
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
    glare: mix(previous.glare, next.glare, t),
    hazePerM: mix(previous.hazePerM, next.hazePerM, t),
    smog: mix(previous.smog, next.smog, t),
  };
}

export const toCssColor = (color: Rgb) => `rgb(${color.map(Math.round).join(' ')})`;
