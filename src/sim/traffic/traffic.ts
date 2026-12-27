import type { Body, Bot } from './bot';
import { followOthers } from './follow';
import { heedGates, isAtRed } from './gates';
import type { Network } from './network';
import { extendRoute, type Random, reroute } from './route';
import { LEAVING_M, Spawner, VANISH_M, type Watcher } from './spawn';
import { weave } from './weave';

/** Otak bot cukup 30 kali per detik. Gerakannya dihaluskan saat digambar. */
export const TRAFFIC_STEP_S = 1 / 30;
const POPULATE_EVERY_S = 0.2;
/** Bot yang macet mencari jalan lain dulu, lalu dihapus saat tidak terlihat. */
const TRY_ELSEWHERE_S = 6;
const STUCK_S = 12;
const STANDING_MS = 0.3;
/** Jalur dihitung ulang sebelum sisanya lebih pendek dari ini. */
const TRACK_LEFT_M = 45;

/** Angka acak yang bisa diulang dari benih yang sama. */
export function seededRandom(seed: number): Random {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Semua kendaraan lain di sekitar pemain. */
export class Traffic {
  readonly bots: Bot[] = [];
  /** Banyaknya bot yang diinginkan. */
  wanted = 0;
  private readonly random: Random;
  private readonly spawner: Spawner;
  private readonly bodies: Body[] = [];
  private untilPopulateS = 0;
  private isFirst = true;

  constructor(network: Network, seed: number) {
    this.random = seededRandom(seed);
    this.spawner = new Spawner(network, this.random);
  }

  /** Setelah pemain dipindah jauh, jalan di sekitarnya langsung terisi lagi. */
  restart(): void {
    for (const bot of this.bots) bot.letGo();
    this.bots.length = 0;
    this.isFirst = true;
  }

  /** `seconds` jam sim yang sama dengan lampu merah. `others` benda bergerak selain bot. */
  step(seconds: number, watcher: Watcher, others: readonly Body[]): void {
    this.populate(watcher);
    const { bots, bodies } = this;
    bodies.length = 0;
    bodies.push(...bots, ...others);
    for (const bot of bots) {
      if (weave(bot, bodies, TRAFFIC_STEP_S, this.random)) bot.track.lay(bot);
      bot.accel = Math.min(followOthers(bot, bodies), heedGates(bot, seconds, bots));
    }
    for (const bot of bots) this.move(bot, seconds);
  }

  private move(bot: Bot, seconds: number): void {
    bot.remember();
    bot.speed = Math.max(0, bot.speed + bot.accel * TRAFFIC_STEP_S);
    bot.driven += bot.speed * TRAFFIC_STEP_S;
    const isWaiting = bot.speed < STANDING_MS && !isAtRed(bot, seconds);
    const before = bot.stuckS;
    bot.stuckS = isWaiting ? before + TRAFFIC_STEP_S : 0;
    if (before < TRY_ELSEWHERE_S && bot.stuckS >= TRY_ELSEWHERE_S && bot.driven < bot.stages[0]!.turnAt) {
      reroute(bot, this.random);
      bot.track.lay(bot);
    }
    this.turnPage(bot);
    if (bot.track.reach - bot.driven < TRACK_LEFT_M) {
      extendRoute(bot, this.random);
      bot.track.lay(bot);
    }
    bot.place();
  }

  /** Pindah ke ruas berikutnya, dan melepas persimpangan setelah ekornya lewat. */
  private turnPage(bot: Bot): void {
    const [now, next] = bot.stages;
    if (next && bot.driven >= now!.end) {
      if (bot.tail) bot.giveUp(bot.tail);
      bot.tail = now!;
      bot.stages.shift();
    }
    if (!bot.tail || bot.driven - bot.halfLengthM < bot.tail.end) return;
    bot.giveUp(bot.tail);
    bot.tail = null;
  }

  private populate(watcher: Watcher): void {
    this.untilPopulateS -= TRAFFIC_STEP_S;
    if (this.untilPopulateS > 0 && !this.isFirst) return;
    this.untilPopulateS = POPULATE_EVERY_S;
    this.thinOut(watcher);
    const missing = this.wanted - this.bots.length;
    for (let i = 0; i < (this.isFirst ? missing * 3 : Math.min(missing, 1)); i++) {
      if (this.bots.length >= this.wanted) break;
      const bot = this.spawner.spawn(watcher, this.bots, this.isFirst);
      if (bot) this.bots.push(bot);
    }
    this.isFirst = false;
  }

  /** Yang terlalu jauh hilang. Yang macet atau berlebih hilang saat tidak terlihat. */
  private thinOut(watcher: Watcher): void {
    let extra = this.bots.length - this.wanted;
    for (let i = this.bots.length - 1; i >= 0; i--) {
      const bot = this.bots[i]!;
      const [dx, dy] = [bot.x - watcher.x, bot.y - watcher.y];
      const awayM = Math.hypot(dx, dy);
      const isLeaving = awayM > LEAVING_M && dx * Math.cos(bot.yaw) + dy * Math.sin(bot.yaw) > 0;
      const isUnwanted = isLeaving || bot.stuckS > STUCK_S || extra > 0 || bot.stages.length < 2;
      if (awayM < VANISH_M && !(isUnwanted && !watcher.sees(bot.x, bot.y))) continue;
      bot.letGo();
      this.bots.splice(i, 1);
      extra--;
    }
  }
}
