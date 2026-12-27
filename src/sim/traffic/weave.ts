import { clamp } from '../math';
import { laneLeft } from './arc';
import type { Body, Bot } from './bot';
import type { Side } from './laneRules';
import { carryLeft, lanesFor, type Random, refitRoute, reroute } from './route';

const THINK_EVERY_S = 0.4;
const LOOK_M = 45;
/** Pindah hanya kalau kecepatannya bertambah sebanyak ini. */
const WORTH_MS = { nimble: 0.8, wide: 1.6 } as const;
const SLIDE_M = { nimble: 0.8, wide: 0 } as const;
const SPARE_M = { nimble: 0.14, wide: 0.3 } as const;
/** Panjang geseran: paling pendek, dan menurut kecepatan. */
const SLIDE_OVER = {
  nimble: { leastM: 4, seconds: 1.1, shortestM: 2.5 },
  wide: { leastM: 11, seconds: 2, shortestM: 8 },
} as const;
const EDGE_M = 0.5;
/** Sela di depan dan belakang yang harus kosong sebelum bergeser. */
const CLEAR_M = { nimble: 0.6, wide: 2.2 } as const;
/** Motor bergeser paling jauh segini sekali jalan. */
const LONGEST_SLIDE_M = 1.6;
/** Maju sejauh ini untuk tiap meter ke samping, supaya tidak menghadap menyilang. */
const AHEAD_PER_ASIDE = { nimble: 2.6, wide: 4 } as const;
/** Dekat garis henti, mobil di lajur yang salah memilih belokan lain. */
const TOO_LATE_M = 9;

interface Room {
  aheadM: number;
  aheadMs: number;
  isBesideFree: boolean;
}
const room: Room = { aheadM: 0, aheadMs: 0, isBesideFree: true };

/** Ruang kalau bot bergeser `shift` meter ke kiri, diukur lurus dari arah hadapnya. */
function lookAside(bot: Bot, bodies: readonly Body[], shift: number, spareM: number): Room {
  const [cos, sin] = [Math.cos(bot.yaw), Math.sin(bot.yaw)];
  room.aheadM = Number.POSITIVE_INFINITY;
  room.aheadMs = 0;
  room.isBesideFree = true;
  for (const other of bodies) {
    if (other === bot) continue;
    const [dx, dy] = [other.x - bot.x, other.y - bot.y];
    const ahead = dx * cos + dy * sin;
    if (Math.abs(ahead) > LOOK_M) continue;
    if (Math.abs(dy * cos - dx * sin - shift) > bot.halfWidthM + other.halfWidthM + spareM) continue;
    const along = other.speed * Math.cos(other.yaw - bot.yaw);
    const gapM = Math.abs(ahead) - bot.halfLengthM - other.halfLengthM;
    if (ahead > 0 && gapM < room.aheadM) {
      room.aheadM = gapM;
      room.aheadMs = along;
    }
    const closing = ahead > 0 ? bot.speed - along : along - bot.speed;
    if (gapM < CLEAR_M[bot.isNimble ? 'nimble' : 'wide'] + Math.max(0, closing) * 1.3)
      room.isBesideFree = false;
  }
  return room;
}

/** Kecepatan yang bisa dicapai dengan ruang di depan sebesar itu. */
const speedIn = ({ aheadM, aheadMs }: Room, wantedMs: number, headwayS: number) =>
  Math.min(wantedMs, Math.max(0, aheadMs) + Math.max(0, aheadM - 1) / (headwayS * 3));

function slide(bot: Bot, left: number, lane: number): boolean {
  const { leastM, seconds, shortestM } = SLIDE_OVER[bot.isNimble ? 'nimble' : 'wide'];
  const stage = bot.stages[0]!;
  const roomM = stage.turnAt - bot.driven - 0.5;
  const asideM = Math.abs(left - bot.leftAt(stage, bot.driven));
  const neededM = Math.max(shortestM, asideM * AHEAD_PER_ASIDE[bot.isNimble ? 'nimble' : 'wide']);
  if (roomM < neededM) return false;
  const overM = Math.min(roomM, Math.max(leastM, neededM, bot.speed * seconds));
  bot.driftTo(left, overM);
  if (lane !== stage.lane) {
    stage.lane = lane;
    refitRoute(bot);
  } else if (bot.isNimble) carryLeft(bot);
  return true;
}

/** Mobil pindah selajur penuh, ke lajur yang dibutuhkan atau yang lebih lancar. */
function thinkWide(bot: Bot, bodies: readonly Body[], wantedMs: number, random: Random): boolean {
  const stage = bot.stages[0]!;
  const { arc, lane } = stage;
  const [first, last] = lanesFor(bot);
  const now = bot.leftAt(stage, bot.driven);
  const spareM = SPARE_M.wide;
  const goal = clamp(lane, first, last);
  if (goal !== lane) {
    const next = lane + Math.sign(goal - lane);
    const left = bot.restIn(arc, next);
    if (lookAside(bot, bodies, left - now, spareM).isBesideFree) return slide(bot, left, next);
    const { exit, turnAt } = stage;
    const isWrong = exit !== null && (lane < exit.first || lane > exit.last);
    if (isWrong && turnAt - bot.driven - bot.halfLengthM < TOO_LATE_M) reroute(bot, random);
    return isWrong;
  }
  const { headwayS } = bot.traits;
  const current = speedIn(lookAside(bot, bodies, 0, spareM), wantedMs, headwayS);
  for (const next of [lane + 1, lane - 1]) {
    if (next < first || next > last) continue;
    const left = bot.restIn(arc, next);
    const aside = lookAside(bot, bodies, left - now, spareM);
    if (aside.isBesideFree && speedIn(aside, wantedMs, headwayS) > current + WORTH_MS.wide)
      return slide(bot, left, next);
  }
  return false;
}

/** Di lajur yang dipakai berdua, yang akan berbelok merapat ke sisi belokannya dan yang lurus menjauh. */
function sideBounds(bot: Bot, most: number, least: number): readonly [most: number, least: number] {
  const { arc, exit } = bot.stages[0]!;
  const half = arc.laneM / 2;
  const has = (side: Side) => arc.exits.some((other) => other.side === side);
  const isStraight = exit?.side === 'straight';
  const lastOf = arc.widthM / 2 - arc.lanes * arc.laneM + EDGE_M;
  const firstOf = arc.widthM / 2 - EDGE_M;
  if (exit?.side === 'left' && has('straight')) return [most, Math.max(least, firstOf - half)];
  if (exit?.side === 'right' && has('straight')) return [Math.min(most, lastOf + half), least];
  return [
    isStraight && has('left') ? Math.min(most, firstOf - half) : most,
    isStraight && has('right') ? Math.max(least, lastOf + half) : least,
  ];
}

/** Motor bergeser sedikit demi sedikit ke sela yang lebih lancar, termasuk di antara dua lajur. */
function thinkNimble(bot: Bot, bodies: readonly Body[], wantedMs: number): boolean {
  const stage = bot.stages[0]!;
  const { arc } = stage;
  const [first, last] = lanesFor(bot);
  const half = arc.laneM / 2 - EDGE_M;
  const [most, least] = sideBounds(bot, laneLeft(arc, first) + half, laneLeft(arc, last) - half);
  const now = bot.leftAt(stage, bot.driven);
  const { headwayS } = bot.traits;
  const goal = clamp(now, least, most);
  const current = speedIn(lookAside(bot, bodies, 0, SPARE_M.nimble), wantedMs, headwayS);
  let [best, bestMs] = [now, goal === now ? current + WORTH_MS.nimble : -1];
  for (const steps of [1, -1, 2, -2]) {
    const left =
      goal === now
        ? clamp(now + steps * SLIDE_M.nimble, least, most)
        : now + clamp(goal - now, -LONGEST_SLIDE_M, LONGEST_SLIDE_M);
    if (Math.abs(left - now) < 0.2) continue;
    const aside = lookAside(bot, bodies, left - now, SPARE_M.nimble);
    const speed = speedIn(aside, wantedMs, headwayS);
    if (aside.isBesideFree && speed > bestMs) [best, bestMs] = [left, speed];
  }
  if (best === now) return false;
  const lane = clamp(Math.floor((arc.widthM / 2 - best) / arc.laneM), 0, arc.lanes - 1);
  return slide(bot, best, lane);
}

/** Memikirkan lajur beberapa kali per detik. Benar kalau jalurnya berubah. */
export function weave(bot: Bot, bodies: readonly Body[], dt: number, random: Random): boolean {
  bot.thinkS -= dt;
  const { arc, turnAt } = bot.stages[0]!;
  if (bot.thinkS > 0 || bot.isDrifting || bot.driven > turnAt || arc.rival) return false;
  bot.thinkS = THINK_EVERY_S;
  const wantedMs = arc.road.speedMs * bot.pace;
  return bot.isNimble ? thinkNimble(bot, bodies, wantedMs) : thinkWide(bot, bodies, wantedMs, random);
}
