import { type Arc, type Exit, laneLeft } from './arc';
import type { Bot, Stage } from './bot';
import { curveOf } from './curves';
import { laneAfter } from './exits';

const PLAN_M = 140;
const MOST_STAGES = 10;
/** Jarak yang dibutuhkan untuk pindah satu lajur. */
export const LANE_CHANGE_M: Record<'nimble' | 'wide', number> = { nimble: 9, wide: 22 };
const UNREACHABLE = 0.02;
const STRAIGHT_ON = 2.2;
/** Daya tarik jalan menurut tingkatnya, dari jalan besar dan dari kampung. */
const APPEAL = {
  main: [0.02, 0.07, 0.5, 1, 1.1],
  kampung: [0.35, 0.7, 1, 1, 1],
  becak: [1, 1, 0.12, 0.04, 0.02],
} as const;
const KAMPUNG_RANK = 1;

export type Random = () => number;

const laneIn = ({ first, last }: Exit, lane: number) => Math.min(last, Math.max(first, lane));

export function stageOn(bot: Bot, arc: Arc, lane: number, begin: number): Stage {
  const turnAt = begin + arc.end - arc.start;
  const left = bot.restIn(arc, lane);
  return { arc, lane, left, exit: null, curve: null, begin, turnAt, end: turnAt, isCleared: false };
}

function appealOf(bot: Bot, { arc, lane, begin, turnAt }: Stage, exit: Exit): number {
  const kampung = arc.road.rank <= KAMPUNG_RANK ? 'kampung' : 'main';
  const appeal = APPEAL[bot.kind === 'becak' ? 'becak' : kampung][exit.to.road.rank] ?? 1;
  const roomM = turnAt - Math.max(begin, bot.driven);
  const neededM = Math.abs(laneIn(exit, lane) - lane) * LANE_CHANGE_M[bot.isNimble ? 'nimble' : 'wide'];
  return appeal * (exit.side === 'straight' ? STRAIGHT_ON : 1) * (neededM > roomM ? UNREACHABLE : 1);
}

function pickExit(bot: Bot, stage: Stage, options: readonly Exit[], random: Random): Exit | null {
  const weights = options.map((exit) => appealOf(bot, stage, exit));
  let left = random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (const [i, exit] of options.entries()) {
    left -= weights[i]!;
    if (left <= 0) return exit;
  }
  return options.at(-1) ?? null;
}

const openTo = (bot: Bot, { exits }: Arc) => exits.filter(({ to }) => to.takes[bot.traits.size]);

/** Motor yang berdampingan tetap berdampingan setelah belok, tidak menuju titik yang sama. */
export function carryLeft({ stages, halfWidthM }: Bot): void {
  for (const [n, { arc, exit, lane, left }] of stages.entries()) {
    const next = stages[n + 1];
    if (!exit || !next || next.arc.rival || arc.rival) continue;
    const most = Math.max(0, next.arc.laneM / 2 - halfWidthM);
    const off = left - laneLeft(arc, laneIn(exit, lane));
    next.left = laneLeft(next.arc, next.lane) + Math.min(most, Math.max(-most, off));
  }
}

function goVia(bot: Bot, stage: Stage, exit: Exit): void {
  stage.exit = exit;
  stage.curve = curveOf(stage.arc, exit, laneIn(exit, stage.lane));
  stage.end = stage.turnAt + stage.curve.axis.length;
  bot.stages.push(stageOn(bot, exit.to, laneAfter(exit, stage.lane), stage.end));
  if (bot.isNimble) carryLeft(bot);
}

/** Menambah rencana sampai cukup jauh ke depan. */
export function extendRoute(bot: Bot, random: Random): void {
  while (bot.stages.length < MOST_STAGES) {
    const last = bot.stages.at(-1)!;
    if (last.turnAt - bot.driven > PLAN_M) return;
    const exit = pickExit(bot, last, openTo(bot, last.arc), random);
    if (!exit) return;
    goVia(bot, last, exit);
  }
}

/** Setelah lajurnya berubah, ruas berikutnya dimasuki lewat lajur yang sesuai. */
export function refitRoute(bot: Bot): void {
  const [first, ...rest] = bot.stages;
  for (const stage of bot.stages) bot.giveUp(stage);
  bot.stages = [first!];
  for (const { exit } of [first!, ...rest]) if (exit) goVia(bot, bot.stages.at(-1)!, exit);
}

/** Dari lajur yang salah menjelang garis henti: ambil belokan lain yang boleh dari lajur ini. */
export function reroute(bot: Bot, random: Random): void {
  const stage = bot.stages[0]!;
  const options = openTo(bot, stage.arc).filter(
    ({ first, last }) => stage.lane >= first && stage.lane <= last,
  );
  const exit = pickExit(bot, stage, options, random);
  if (!exit) return;
  for (const each of bot.stages) bot.giveUp(each);
  bot.stages = [stage];
  goVia(bot, stage, exit);
  extendRoute(bot, random);
}

/** Lajur di ruas sekarang yang paling cocok untuk belokan-belokan berikutnya. */
export function lanesFor(bot: Bot): readonly [first: number, last: number] {
  let wanted: readonly [number, number] | null = null;
  for (const { arc, exit } of bot.stages.toReversed()) {
    if (!exit) {
      wanted = [0, arc.lanes - 1];
      continue;
    }
    const { first, last, shift } = exit;
    if (!wanted) wanted = [first, last];
    else {
      const [low, high]: readonly [number, number] = [
        laneIn(exit, wanted[0] - shift),
        laneIn(exit, wanted[1] - shift),
      ];
      wanted = [Math.max(first, low), Math.min(last, high)];
    }
  }
  return wanted ?? [0, 0];
}
