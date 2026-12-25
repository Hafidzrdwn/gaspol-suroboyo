import { breakageOf, SOLID_RULES, type SolidKind } from './solidRules';

const GRAVITY = 9.81;
const MAX_THROW_MS = 16;
/** Gesekan benda yang terseret di aspal. */
const SLIDE_MS2 = 6;
/** Tiang yang sudah rebah hanya terseret. */
const POLE_CARRY = 0.35;
/** Lama rebah: tiang tinggi lebih pelan daripada gerobak. */
const FALL_S = { topple: 0.9, tumble: 0.55, shatter: 0.2 } as const;
/** Jeda antar dorongan, supaya benda di depan bumper tidak ditabrak tiap langkah. */
const KICK_AGAIN_S = 0.1;
/** Benda ringan ikut melambung sedikit. */
const HOP = { fromCarry: 0.5, perMs: 0.18 } as const;
/** Benda yang kena di ujungnya ikut berputar datar, paling banyak sekian radian. */
const MOST_SWING_RAD = 0.9;
const SWING_PER_MS = 0.07;

/** Tiang yang rebah disentuh di sekitar pertengahan bawahnya. */
const LYING_POLE = { aheadM: 1.2, radiusM: 0.4 } as const;
/** Benda lain rebah sejauh ini dari kakinya, dibanding radiusnya. */
const LYING_AHEAD_SHARE = 1.3;

/** Tempat benda saat ditabrak. `turn` dan `ground` hanya ada kalau sudah rebah. */
export interface Spot {
  x: number;
  y: number;
  turn?: number;
  ground?: number;
}

/** Jatuh atau terseret searah `heading`, mulai dari `x`, `y`. */
export interface Knock {
  heading: number;
  speed: number;
  ageS: number;
  x: number;
  y: number;
  /** Arah rebahnya. Benda yang terseret lagi tetap menghadap ke sana. */
  lay: number;
  /** Putaran datar sejak berdiri, di awal dan di akhir gerakan ini. */
  fromTurn: number;
  toTurn: number;
  /** Tinggi tanah di awal dan di tempat berhentinya. */
  fromM: number;
  toM: number;
  seconds: number;
  distanceM: number;
  /** Sudah tergeletak sebelum ditabrak lagi. */
  wasDown: boolean;
}

type Push = Pick<Knock, 'heading' | 'speed' | 'wasDown'>;

/** Lama dan jauhnya benda terseret sampai berhenti karena gesekan. */
function slideOf(kind: SolidKind, { speed, wasDown }: Push): Pick<Knock, 'seconds' | 'distanceM'> {
  const breakage = breakageOf(kind);
  const carry = breakage === 'tumble' ? (SOLID_RULES[kind].carry ?? 0) : wasDown ? POLE_CARRY : 0;
  const start = Math.min(speed, MAX_THROW_MS) * carry;
  const slideS = start / SLIDE_MS2;
  return { seconds: Math.max(slideS, wasDown ? 0.1 : FALL_S[breakage]), distanceM: (start * slideS) / 2 };
}

/** Arah rebah: gerobak dan motor jatuh ke sisinya sendiri, yang lain searah tabrakan. */
function layOf(kind: SolidKind, yaw: number, heading: number): number {
  const { tips } = SOLID_RULES[kind];
  if (!tips) return heading;
  const side = tips === 'side' ? yaw + Math.PI / 2 : yaw;
  return Math.cos(heading - side) >= 0 ? side : side + Math.PI;
}

/** Putaran datar akibat tabrakan yang tidak searah rebahnya. */
const swingOf = (lay: number, { heading, speed }: Push): number =>
  Math.sin(heading - lay) * Math.min(MOST_SWING_RAD, speed * SWING_PER_MS);

interface Knocked {
  kind: SolidKind;
  yaw: number;
  scale: number;
  knock: Knock | null;
}

/** Letak dan besar bagian yang bisa disentuh setelah rebah, dari kakinya. */
export function lyingSize({ kind, scale }: Knocked): { aheadM: number; radiusM: number } {
  if (breakageOf(kind) === 'topple') return LYING_POLE;
  const radiusM = SOLID_RULES[kind].radiusM * scale;
  return { aheadM: radiusM * LYING_AHEAD_SHARE, radiusM };
}

/** Tanah dan dinding di sekitar benda. */
interface Surroundings {
  groundAt(x: number, y: number): number;
  clearShare(ax: number, ay: number, bx: number, by: number): number;
}

/** Gerakan baru dari titik `x`, `y`, menyambung kemiringan dan putaran sebelumnya. */
export function startKnock(solid: Knocked, from: Spot, push: Push, around: Surroundings): Knock {
  const { x, y, turn: fromTurn = 0, ground: fromM = around.groundAt(x, y) } = from;
  const { kind, yaw, knock } = solid;
  const { seconds, distanceM: freeM } = slideOf(kind, push);
  const [cos, sin] = [Math.cos(push.heading), Math.sin(push.heading)];
  const distanceM = freeM * around.clearShare(x, y, x + cos * freeM, y + sin * freeM);
  const lay = knock?.lay ?? layOf(kind, yaw, push.heading);
  const toTurn = fromTurn + (breakageOf(kind) === 'tumble' ? swingOf(lay + fromTurn, push) : 0);
  const [toX, toY] = [x + cos * distanceM, y + sin * distanceM];
  // Yang rebah melintasi tepi trotoar bertumpu di sisi yang lebih tinggi.
  const tipM = 2 * lyingSize(solid).aheadM;
  const tip = around.groundAt(toX + Math.cos(lay + toTurn) * tipM, toY + Math.sin(lay + toTurn) * tipM);
  const toM = Math.max(around.groundAt(toX, toY), tip);
  return { ...push, ageS: 0, x, y, lay, fromTurn, toTurn, fromM, toM, seconds, distanceM };
}

/** Sudah rebah, mungkin masih terseret. */
export const isDown = (kind: SolidKind, { ageS, wasDown }: Knock): boolean =>
  ageS >= (wasDown ? KICK_AGAIN_S : FALL_S[breakageOf(kind)]);

export interface KnockPlace {
  x: number;
  y: number;
  /** Tinggi tanah di bawahnya, dan lambungannya di atas tanah. */
  ground: number;
  hop: number;
  turn: number;
  /** 0 masih berdiri, 1 sudah rebah. */
  fallen: number;
}

export const createPlace = (): KnockPlace => ({ x: 0, y: 0, ground: 0, hop: 0, turn: 0, fallen: 0 });

/** Letak benda sekarang. Ditulis ke `out` supaya tidak membuat objek tiap frame. */
export function placeAlong(out: KnockPlace, kind: SolidKind, knock: Knock): KnockPlace {
  const { seconds, distanceM, heading, speed, wasDown } = knock;
  const t = Math.min(knock.ageS, seconds);
  // Melambat terus sampai berhenti, seperti benda yang digesek aspal.
  const moved = 1 - (1 - t / seconds) ** 2;
  out.x = knock.x + Math.cos(heading) * distanceM * moved;
  out.y = knock.y + Math.sin(heading) * distanceM * moved;
  out.turn = knock.fromTurn + (knock.toTurn - knock.fromTurn) * moved;
  out.ground = knock.fromM + (knock.toM - knock.fromM) * moved;
  // Makin miring makin cepat jatuhnya.
  out.fallen = wasDown ? 1 : Math.min(1, t / FALL_S[breakageOf(kind)]) ** 2;
  const isLight = (SOLID_RULES[kind].carry ?? 0) >= HOP.fromCarry;
  const riseMs = isLight ? Math.min(speed, MAX_THROW_MS) * HOP.perMs : 0;
  out.hop = Math.max(0, riseMs * t - (GRAVITY * t * t) / 2);
  return out;
}
