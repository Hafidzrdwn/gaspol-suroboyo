import type { Arc } from './arc';
import type { Bot, Stage } from './bot';
import { sharedUntil } from './curves';
import { laneAfter } from './exits';
import { EASY_BRAKE_MS2, SAME_WAY } from './follow';

/** Ruang di seberang simpang harus muat, kecuali kendaraan di sana masih melaju. */
const EXIT_GAP_M = 1.5;
const MOVING_CREDIT_S = 2;
const MEET_GAP_M = 0.25;
/** Setelah menunggu selama ini, arus lain harus memberi jalan. Dari gang lebih lama. */
const PATIENCE_S = { main: 2.5, kampung: 5 } as const;
const KAMPUNG_RANK = 1;

/** Dua kendaraan bisa berpapasan di gang kalau keduanya menepi dan masih ada sela. */
const canMeet = (a: Bot, b: Bot, arc: Arc) =>
  a.restIn(arc, 0) + b.restIn(arc, 0) >= a.halfWidthM + b.halfWidthM + MEET_GAP_M;

/** Gang satu lajur dipakai bergantian kalau tidak cukup untuk berpapasan. */
export function isGangOpen(arc: Arc, bot: Bot, bots: readonly Bot[]): boolean {
  const { rival } = arc;
  if (!rival) return true;
  return bots.every((other) => {
    if (other === bot || canMeet(bot, other, arc)) return true;
    const isInside = other.stages[0]!.arc === rival || other.tail?.arc === rival;
    return (
      !isInside &&
      !other.stages.some((stage, n) => n > 0 && stage.arc === rival && other.stages[n - 1]!.isCleared)
    );
  });
}

function hasRoomAfter(bot: Bot, { exit }: Stage, left: number, bots: readonly Bot[]): boolean {
  const { to } = exit!;
  let roomM = Number.POSITIVE_INFINITY;
  for (const other of bots) {
    const now = other.stages[0]!;
    if (other === bot || now.arc !== to || other.driven >= now.turnAt) continue;
    if (Math.abs(other.leftAt(now, other.driven) - left) > bot.halfWidthM + other.halfWidthM + 0.2) continue;
    const rearM = other.driven - now.begin - other.halfLengthM;
    roomM = Math.min(roomM, rearM + other.speed * MOVING_CREDIT_S);
  }
  return roomM > bot.traits.lengthM + EXIT_GAP_M;
}

/** Yang di belakang belum boleh memesan giliran, supaya tidak menahan simpang sambil mengantre. */
function isFirstInLine(bot: Bot, stage: Stage, lineM: number, bots: readonly Bot[]): boolean {
  const left = bot.leftAt(stage, bot.driven);
  return bots.every((other) => {
    const now = other.stages[0]!;
    if (other === bot || now.arc !== stage.arc || now.isCleared) return true;
    const otherM = now.turnAt - other.driven - other.halfLengthM;
    if (otherM < 0 || otherM >= lineM) return true;
    return Math.abs(other.leftAt(now, other.driven) - left) > bot.halfWidthM + other.halfWidthM;
  });
}

/** Dua lajur dari jalan yang sama masuk ke lajur yang sama. */
const isNarrowing = (a: Stage, b: Stage) =>
  a.lane !== b.lane && a.exit === b.exit && laneAfter(a.exit!, a.lane) === laneAfter(b.exit!, b.lane);

/** Bergabung dari arah yang mirip. Dari arah yang jauh berbeda, badannya masih menyilang. */
const isMerging = (a: Stage, b: Stage) =>
  a.exit!.to === b.exit!.to && Math.cos(a.arc.endYaw - b.arc.endYaw) > SAME_WAY;

/** Dua arus yang bergabung saling menyelip: cukup kalau salah satunya sudah jelas di depan. */
function canZip(bot: Bot, stage: Stage, other: Bot, held: Stage): boolean {
  const aheadM = stage.end - bot.driven - (held.end - other.driven);
  const [back, front] = aheadM > 0 ? [bot, other] : [other, bot];
  const closingMs = Math.max(0, back.speed - front.speed);
  const neededM =
    back.traits.gapM + back.speed * back.traits.headwayS + closingMs ** 2 / (2 * EASY_BRAKE_MS2);
  return Math.abs(aheadM) - bot.halfLengthM - other.halfLengthM > neededM;
}

/** Benar kalau jalurnya tidak bersinggungan dengan bot lain yang sudah mendapat giliran. */
function isWayClear(bot: Bot, stage: Stage): boolean {
  for (const other of stage.arc.junction.holders) {
    if (other === bot) continue;
    for (const held of [other.tail, ...other.stages]) {
      if (!held?.isCleared || !held.curve || held.arc.junction !== stage.arc.junction) continue;
      // Yang datang dari jalan yang sama cukup saling menjaga jarak, kecuali lajurnya menyatu.
      if (held.arc === stage.arc && !isNarrowing(stage, held)) continue;
      if (isMerging(stage, held) && canZip(bot, stage, other, held)) continue;
      if (held.arc === stage.arc) return false;
      const rearM = other.driven - held.turnAt - other.halfLengthM;
      if (rearM < sharedUntil(held.curve, stage.curve!)) return false;
    }
  }
  return true;
}

const patienceOf = ({ arc }: Stage) => PATIENCE_S[arc.road.rank <= KAMPUNG_RANK ? 'kampung' : 'main'];

/** Bergantian: yang baru datang mengalah kepada yang sudah lama menunggu di garisnya. */
function mustYield(bot: Bot, stage: Stage, bots: readonly Bot[]): boolean {
  return bots.some((other) => {
    const waiting = other.stages[0]!;
    if (waiting.arc.junction !== stage.arc.junction || waiting.arc === stage.arc) return false;
    if (other === bot || waiting.isCleared || !waiting.curve || other.driven >= waiting.turnAt) return false;
    if (other.stuckS < patienceOf(waiting) || other.stuckS <= bot.stuckS) return false;
    return sharedUntil(stage.curve!, waiting.curve) >= 0;
  });
}

/** Giliran lewat di simpang tanpa lampu, dan di simpang berlampu saat hijau: yang datang duluan. */
export function isMyTurn(bot: Bot, n: number, lineM: number, bots: readonly Bot[]): boolean {
  const [stage, next] = [bot.stages[n]!, bot.stages[n + 1]!];
  if (n === 0 && !isFirstInLine(bot, stage, lineM, bots)) return false;
  if (!isGangOpen(next.arc, bot, bots) || !isWayClear(bot, stage)) return false;
  return !mustYield(bot, stage, bots) && hasRoomAfter(bot, stage, next.left, bots);
}
