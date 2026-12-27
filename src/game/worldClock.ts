import { wibHours, wibMonth } from '../platform/clockWib';
import { readLaunchOptions } from '../platform/launchOptions';
import { airTemperatureC } from '../sim/climate';

const REFRESH_MS = 1000;

export const TIME_PRESETS = {
  auto: null,
  subuh: 5 + 10 / 60,
  siang: 11,
  sore: 17.25,
  malam: 20,
} as const;
export type TimeChoice = keyof typeof TIME_PRESETS;

/** Jam di dalam permainan: mengikuti WIB, atau berhenti di jam pilihan. */
class WorldClock {
  /** Jam dari alamat atau panel debug, menang atas pilihan pemain. */
  fixed: number | null = readLaunchOptions().time;
  choice: TimeChoice = 'auto';
  private readonly month = wibMonth(new Date());
  private live = 0;
  private readAt = Number.NEGATIVE_INFINITY;

  hours(): number {
    const chosen = this.fixed ?? TIME_PRESETS[this.choice];
    if (chosen !== null) return chosen;
    const now = performance.now();
    if (now - this.readAt > REFRESH_MS) {
      this.live = wibHours(new Date());
      this.readAt = now;
    }
    return this.live;
  }

  /** Suhu udara untuk jam permainan ini di bulan yang sedang berjalan. */
  temperatureC(): number {
    return airTemperatureC(this.month, this.hours());
  }
}

export const worldClock = new WorldClock();
