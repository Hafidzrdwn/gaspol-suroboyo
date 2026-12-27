import { type Arc, laneLeft } from './arc';
import { type Spot, spotOn } from './axis';
import { Bot } from './bot';
import { pickKind } from './botKinds';
import { EASY_BRAKE_MS2 } from './follow';
import type { Network } from './network';
import { isGangOpen } from './priority';
import { extendRoute, type Random, stageOn } from './route';

/** Tempat bot boleh muncul: titik berjarak tetap di sepanjang jalan. */
interface Slot extends Spot {
  arc: Arc;
  along: number;
  /** Makin besar makin ramai. */
  weight: number;
  /** `weight` dikali letaknya terhadap pemain, dihitung ulang tiap mencari tempat. */
  chance: number;
}

/** Dari mana lalu lintas dilihat. Bot tidak boleh muncul atau hilang di depan mata. */
export interface Watcher extends Spot {
  /** Arah laju pemain. Kebanyakan bot muncul di depannya. */
  yaw: number;
  sees(x: number, y: number): boolean;
}

const SLOT_EVERY_M = 24;
/** Jarak hidung terpanjang sampai garis henti. */
const SLOT_END_M = 6;
/** Kepadatan tiap lajur menurut tingkat jalannya. */
const BUSY = [0.05, 0.2, 0.8, 1.2, 1.5] as const;
/** Yang terlihat hanya boleh muncul jauh, saat gambarnya tinggal beberapa piksel. */
export const APPEAR_M = { hidden: 110, seen: 230, far: 285 } as const;
export const VANISH_M = 300;
/** Yang tidak terlihat dan sedang menjauh sudah boleh dipakai ulang dari jarak ini. */
export const LEAVING_M = 150;
const NEAREST_FIRST_M = 22;
const FREE_M = 11;
const TRIES = 5;
const ROLLING_SHARE = 0.7;
/** Peluang muncul di samping dan belakang, dibanding tepat di depan. */
const BESIDE_SHARE = 0.12;
/** Yang muncul dekat garis henti harus masih sempat berhenti. */
const LINE_ROOM_M = 2;

export class Spawner {
  private readonly slots: Slot[] = [];
  private readonly random: Random;
  private readonly near: Slot[] = [];

  constructor({ arcs }: Network, random: Random) {
    this.random = random;
    for (const arc of arcs) {
      if (!arc.takes[0]) continue;
      const weight = BUSY[arc.road.rank]! * arc.lanes;
      for (let along = arc.start + SLOT_EVERY_M / 2; along < arc.end - SLOT_END_M; along += SLOT_EVERY_M)
        this.slots.push({ arc, along, weight, chance: 0, ...spotOn(arc.axis, along, 0, { x: 0, y: 0 }) });
    }
  }

  /** Satu bot baru, atau `null` kalau tidak ada tempat yang pantas. `isFirst` sebelum ada yang melihat. */
  spawn(watcher: Watcher, bots: readonly Bot[], isFirst: boolean): Bot | null {
    const nearestM = isFirst ? NEAREST_FIRST_M : APPEAR_M.hidden;
    this.near.length = 0;
    let total = 0;
    for (const slot of this.slots) {
      const [dx, dy] = [slot.x - watcher.x, slot.y - watcher.y];
      const away = dx * dx + dy * dy;
      if (away < nearestM ** 2 || away > APPEAR_M.far ** 2) continue;
      const ahead = (dx * Math.cos(watcher.yaw) + dy * Math.sin(watcher.yaw)) / Math.sqrt(away);
      slot.chance = (slot.weight * (BESIDE_SHARE + Math.max(0, ahead) ** 2)) / away;
      this.near.push(slot);
      total += slot.chance;
    }
    for (let i = 0; i < TRIES && this.near.length > 0; i++) {
      const slot = this.draw(total);
      const isFar = Math.hypot(slot.x - watcher.x, slot.y - watcher.y) > APPEAR_M.seen;
      if (!isFirst && !isFar && watcher.sees(slot.x, slot.y)) continue;
      const bot = this.place(slot, bots);
      if (bot) return bot;
    }
    return null;
  }

  private draw(total: number): Slot {
    let left = this.random() * total;
    for (const slot of this.near) {
      left -= slot.chance;
      if (left <= 0) return slot;
    }
    return this.near.at(-1)!;
  }

  private place({ arc, along }: Slot, bots: readonly Bot[]): Bot | null {
    const { random } = this;
    const bot = new Bot(pickKind(arc.road.rank, arc.takes, random()), random());
    const lane = Math.floor(random() * arc.lanes);
    const { x, y } = spotOn(arc.axis, along, laneLeft(arc, lane), { x: 0, y: 0 });
    const reach = bot.halfLengthM + FREE_M;
    if (bots.some((other) => Math.hypot(other.x - x, other.y - y) < reach + other.halfLengthM)) return null;
    if (!isGangOpen(arc, bot, bots)) return null;
    bot.stages = [stageOn(bot, arc, lane, arc.start - along)];
    extendRoute(bot, random);
    const lineM = Math.max(0, arc.end - along - bot.halfLengthM - LINE_ROOM_M);
    const canStopMs = Math.sqrt(2 * EASY_BRAKE_MS2 * lineM);
    bot.speed = Math.min(arc.road.speedMs * bot.pace * ROLLING_SHARE, canStopMs);
    bot.track.lay(bot);
    bot.place();
    bot.remember();
    return bot;
  }
}
