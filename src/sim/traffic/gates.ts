import { signalColor } from '../signals';
import type { Arc } from './arc';
import type { Bot, Stage } from './bot';
import { EASY_BRAKE_MS2, keepDistance } from './follow';
import { isMyTurn } from './priority';

const FIRM_BRAKE_MS2 = 3;
const ASK_EARLY = { metres: 7, seconds: 0.6 } as const;
/** Mobil berhenti di belakang kotak merah, supaya motor bisa di depan. */
const BIKE_BOX_M = 8.35;
const BIKE_BOX_LANES = 3;
const BIKE_BOX_ROOM_M = 14;
const LINE_GAP_M = 0.4;
const hasBikeBox = ({ signal, lanes, end, start }: Arc) =>
  signal !== null && lanes >= BIKE_BOX_LANES && end - start > BIKE_BOX_ROOM_M;

const isGreen = ({ signal }: Arc, seconds: number) =>
  signal === null || signalColor(signal.phase, signal.phases, seconds) === 'green';

function isLit(bot: Bot, { arc, isCleared }: Stage, lineM: number, seconds: number): boolean {
  if (!arc.signal || isGreen(arc, seconds)) return true;
  const color = signalColor(arc.signal.phase, arc.signal.phases, seconds);
  return color === 'yellow' && isCleared && lineM < bot.speed ** 2 / (2 * FIRM_BRAKE_MS2) + 1;
}

function mayPass(bot: Bot, n: number, lineM: number, seconds: number, bots: readonly Bot[]): boolean {
  const stage = bot.stages[n]!;
  const next = bot.stages[n + 1];
  if (!stage.exit || !next) return false;
  if (!isLit(bot, stage, lineM, seconds)) {
    bot.giveUp(stage);
    return false;
  }
  if (stage.isCleared) return true;
  if (!stage.arc.junction.isShared && !next.arc.rival) return true;
  if (!isMyTurn(bot, n, lineM, bots)) return false;
  stage.isCleared = true;
  stage.arc.junction.holders.push(bot);
  return true;
}

/** Benar kalau lampu merah berikutnya yang membuat bot menunggu. */
export function isAtRed({ stages, driven }: Bot, seconds: number): boolean {
  for (const { arc, turnAt } of stages) {
    if (turnAt < driven || !arc.signal) continue;
    return !isGreen(arc, seconds);
  }
  return false;
}

/** Percepatan supaya berhenti di garis yang belum boleh dilewati. */
export function heedGates(bot: Bot, seconds: number, bots: readonly Bot[]): number {
  const { speed, driven, halfLengthM } = bot;
  const askM = speed ** 2 / (2 * EASY_BRAKE_MS2) + speed * ASK_EARLY.seconds + ASK_EARLY.metres;
  for (let n = 0; n < bot.stages.length; n++) {
    const { turnAt, arc } = bot.stages[n]!;
    const lineM = turnAt - driven - halfLengthM;
    if (lineM < 0) continue;
    const boxM = !bot.isNimble && hasBikeBox(arc) && !isGreen(arc, seconds) ? BIKE_BOX_M : 0;
    if (lineM - boxM > askM) return Number.POSITIVE_INFINITY;
    if (mayPass(bot, n, lineM, seconds, bots)) continue;
    const stopM = lineM >= boxM ? lineM - boxM : lineM;
    const gapM = Math.max(0, stopM) + bot.traits.gapM - LINE_GAP_M;
    return keepDistance(bot, arc.road.speedMs * bot.pace, gapM, 0);
  }
  return Number.POSITIVE_INFINITY;
}
