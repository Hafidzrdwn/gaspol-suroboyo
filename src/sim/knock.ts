import { breakageOf, SOLID_RULES, type SolidKind } from './solidRules';

const GRAVITY = 9.81;
const MAX_THROW_MS = 16;
/** Tiang yang sudah rebah hanya terseret. */
const DRAG_S = 0.25;
const TOPPLE_S = 0.5;
/** Sisi benda yang rebah dibanding radiusnya. */
const LYING_SHARE = 0.8;

/** Jatuh atau terpental searah `heading`, mulai dari `x`, `y`. */
export interface Knock {
  heading: number;
  speed: number;
  ageS: number;
  x: number;
  y: number;
  /** Arah rebah pertama. Tiang yang terseret tetap menghadap ke sana. */
  lay: number;
  /** Tinggi di awal dan saat mendarat, dari tempat berdirinya semula. */
  fromM: number;
  toM: number;
  /** Sudah tergeletak sebelum ditabrak lagi. */
  wasDown: boolean;
}

interface Path {
  seconds: number;
  distanceM: number;
  /** Kecepatan naik di awal lontaran. */
  riseMs: number;
}

/** Lama, jauh, dan tingginya gerak benda setelah ditabrak. */
export function pathOf(kind: SolidKind, { speed, wasDown }: Pick<Knock, 'speed' | 'wasDown'>): Path {
  const launch = Math.min(speed, MAX_THROW_MS);
  if (breakageOf(kind) !== 'tumble') {
    return { seconds: TOPPLE_S, distanceM: wasDown ? launch * DRAG_S : 0, riseMs: 0 };
  }
  const loft = SOLID_RULES[kind].loft ?? 1;
  const riseMs = (1.5 + launch * 0.22) * Math.sqrt(loft);
  const seconds = (2 * riseMs) / GRAVITY;
  return { seconds, distanceM: launch * loft * seconds, riseMs };
}

export const isSettled = (kind: SolidKind, knock: Knock): boolean =>
  knock.ageS >= pathOf(kind, knock).seconds;

export interface KnockPlace {
  x: number;
  y: number;
  up: number;
  /** 0 saat baru kena, 1 saat berhenti. */
  settled: number;
}

/** Letak benda sekarang. Ditulis ke `out` supaya tidak membuat objek tiap frame. */
export function placeAlong(out: KnockPlace, kind: SolidKind, scale: number, knock: Knock): KnockPlace {
  const { seconds, distanceM, riseMs } = pathOf(kind, knock);
  const t = Math.min(knock.ageS, seconds);
  out.settled = t / seconds;
  const along = distanceM * out.settled;
  out.x = knock.x + Math.cos(knock.heading) * along;
  out.y = knock.y + Math.sin(knock.heading) * along;
  const ground = knock.fromM + (knock.toM - knock.fromM) * out.settled;
  const lying = SOLID_RULES[kind].radiusM * scale * LYING_SHARE;
  const isTumbling = breakageOf(kind) === 'tumble';
  out.up =
    ground +
    (isTumbling ? riseMs * t - (GRAVITY * t * t) / 2 + lying * (knock.wasDown ? 1 : out.settled) : 0);
  return out;
}
