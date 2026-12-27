import { type Body, Bot } from './bot';
import { TRACK_STEP_M } from './track';

const SIDE_GAP_M = 0.18;
/** Sela sempit di samping kendaraan yang hampir berhenti dilewati pelan. */
const BRUSH = { gapM: 0.6, slowerThanMs: 2, atMostMs: 4.5 } as const;
const HARDEST_BRAKE_MS2 = 8;
const LOOK_S = 2.2;
const LEAST_LOOK_M = 14;
const TOUCHING_M = 0.25;
const ALIGNED = 0.6;
/** Di sisi luar tikungan, dua titik jalur sedikit lebih renggang. */
const STRETCH = 1.3;
const STANDOFF_S = 0.5;
/** Sebagian badannya sejajar, jadi bukan sedang antre di belakangnya. */
const BESIDE = 0.85;
/** Searah kalau beda arahnya di bawah 60 derajat. */
export const SAME_WAY = 0.5;
/** Pengereman yang dianggap wajar saat memutuskan berhenti. */
export const EASY_BRAKE_MS2 = 2.2;

/** Percepatan menurut model IDM: makin dekat dan makin cepat mendekat, makin kuat mengerem. */
export function keepDistance(bot: Bot, wantedMs: number, gapM: number, otherMs: number): number {
  const { accelMs2, brakeMs2, gapM: restM, headwayS } = bot.traits;
  const { speed } = bot;
  const free = 1 - (speed / Math.max(wantedMs, 0.1)) ** 4;
  if (gapM === Number.POSITIVE_INFINITY) return Math.max(-brakeMs2, accelMs2 * free);
  if (gapM < TOUCHING_M) return -HARDEST_BRAKE_MS2;
  const closing = (speed * (speed - otherMs)) / (2 * Math.sqrt(accelMs2 * brakeMs2));
  const needed = restM + Math.max(0, speed * headwayS + closing);
  return Math.max(-HARDEST_BRAKE_MS2, accelMs2 * (free - (needed / gapM) ** 2));
}

/** Kecepatan yang masih sempat diturunkan sebelum tikungan di depan. */
function wantedSpeed({ track, driven, traits }: Bot, lookM: number): number {
  let wanted = Number.POSITIVE_INFINITY;
  const first = Math.max(0, Math.floor((driven - track.from) / TRACK_STEP_M));
  const last = Math.min(track.count - 1, first + Math.ceil(lookM / TRACK_STEP_M));
  for (let i = first; i <= last; i++) {
    const aheadM = Math.max(0, track.from + i * TRACK_STEP_M - driven);
    const limit = track.limit[i]!;
    wanted = Math.min(wanted, Math.sqrt(limit * limit + 2 * 0.7 * traits.brakeMs2 * aheadM));
  }
  return wanted;
}

/** Hasil pemeriksaan satu kendaraan lain terhadap jalur bot. */
const met = { gapM: Number.POSITIVE_INFINITY, speed: 0 };

/** Jarak dari hidung bot sampai badan `other` di sepanjang jalurnya. */
function meet(bot: Bot, other: Body, lookM: number): boolean {
  const { track, driven, halfLengthM, halfWidthM } = bot;
  const [cos, sin] = [Math.cos(other.yaw), Math.sin(other.yaw)];
  const noseAt = driven + halfLengthM;
  const first = Math.max(0, Math.floor((noseAt - track.from) / TRACK_STEP_M));
  const last = Math.min(track.count - 1, first + Math.ceil(lookM / TRACK_STEP_M));
  const nearM = other.halfLengthM + other.halfWidthM + halfWidthM + SIDE_GAP_M;
  for (let i = first; i <= last; i++) {
    const [dx, dy] = [track.x[i]! - other.x, track.y[i]! - other.y];
    // Titik jalur berjarak tetap, jadi yang pasti belum sampai bisa dilompati.
    const spareM = Math.sqrt(dx * dx + dy * dy) - nearM;
    if (spareM > 0) {
      i += Math.floor(spareM / (TRACK_STEP_M * STRETCH));
      continue;
    }
    const turn = track.yaw[i]! - other.yaw;
    const [along, across] = [Math.cos(turn), Math.abs(Math.sin(turn))];
    const ahead = dx * cos + dy * sin;
    const aside = Math.abs(dy * cos - dx * sin);
    const halfLong = other.halfLengthM + halfWidthM * across;
    if (aside >= other.halfWidthM + halfWidthM * Math.abs(along) + SIDE_GAP_M || Math.abs(ahead) >= halfLong)
      continue;
    const inside = Math.abs(along) > ALIGNED ? (ahead * Math.sign(along) + halfLong) / Math.abs(along) : 0;
    met.gapM = track.from + i * TRACK_STEP_M - noseAt - Math.min(inside, TRACK_STEP_M * 2);
    met.speed = other.speed * along;
    return true;
  }
  return false;
}

/** Dua bot berdampingan yang saling menunggu saat menyempit: satu jalan dulu sampai lewat. */
const isStandoff = (bot: Bot, other: Body) =>
  other instanceof Bot && other.stuckS > STANDOFF_S && bot.taste > other.taste;

/** Percepatan paling hati-hati terhadap semua yang ada di jalur bot. */
export function followOthers(bot: Bot, bodies: readonly Body[]): number {
  const { x, y, yaw, speed, traits, halfLengthM, halfWidthM } = bot;
  const lookM = Math.max(LEAST_LOOK_M, speed * LOOK_S + (speed * speed) / (2 * traits.brakeMs2));
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
  let wantedMs = wantedSpeed(bot, lookM);
  let accel = Number.POSITIVE_INFINITY;
  for (const other of bodies) {
    if (other === bot) continue;
    const [dx, dy] = [other.x - x, other.y - y];
    const reach = lookM + halfLengthM + other.halfLengthM;
    if (dx * dx + dy * dy > reach * reach) continue;
    const ahead = dx * cos + dy * sin;
    const lengths = halfLengthM + other.halfLengthM;
    // Yang searah dan sedikit di belakang harus mengalah, supaya tidak saling menunggu saat menyempit.
    if (ahead < -lengths || (ahead < 0 && Math.cos(other.yaw - yaw) > SAME_WAY)) continue;
    const besideM = Math.abs(dy * cos - dx * sin) - halfWidthM - other.halfWidthM;
    const isBrushing = ahead < lengths + 1 && besideM > SIDE_GAP_M && besideM < BRUSH.gapM;
    if (isBrushing && Math.abs(other.speed) < BRUSH.slowerThanMs)
      wantedMs = Math.min(wantedMs, BRUSH.atMostMs);
    if (ahead < BESIDE * lengths && isStandoff(bot, other)) continue;
    if (meet(bot, other, lookM)) accel = Math.min(accel, keepDistance(bot, wantedMs, met.gapM, met.speed));
  }
  return Math.min(accel, keepDistance(bot, wantedMs, Number.POSITIVE_INFINITY, 0));
}
