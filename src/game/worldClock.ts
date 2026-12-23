import { wibHours } from '../platform/clockWib';
import { readLaunchOptions } from '../platform/launchOptions';

const REFRESH_MS = 1000;

export const TIME_PRESETS = {
  auto: null,
  subuh: 5 + 10 / 60,
  siang: 11,
  sore: 17.25,
  malam: 20,
} as const;

/** Jam di dalam permainan: mengikuti WIB, atau berhenti di jam pilihan. */
class WorldClock {
  fixed: number | null = readLaunchOptions().time;
  private live = 0;
  private readAt = Number.NEGATIVE_INFINITY;

  hours(): number {
    if (this.fixed !== null) return this.fixed;
    const now = performance.now();
    if (now - this.readAt > REFRESH_MS) {
      this.live = wibHours(new Date());
      this.readAt = now;
    }
    return this.live;
  }
}

export const worldClock = new WorldClock();
