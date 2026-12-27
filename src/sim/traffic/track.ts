import type { Bot } from './bot';

export const TRACK_STEP_M = 1.5;
const POINTS = 56;
/** Percepatan menyamping yang masih nyaman. */
const COMFORT_MS2 = 2.2;
/** Tikungan diukur dari titik sejauh ini di depan dan belakangnya. */
const BEND_POINTS = 2;
const LEAST_BEND = 1e-3;

/** Titik-titik jalur di depan bot, dihitung sekali lalu dipakai banyak langkah. */
export class Track {
  readonly x = new Float32Array(POINTS);
  readonly y = new Float32Array(POINTS);
  readonly yaw = new Float32Array(POINTS);
  /** Kecepatan tertinggi di tiap titik. */
  readonly limit = new Float32Array(POINTS);
  readonly count = POINTS;
  /** Nilai `Bot.driven` di titik pertama. */
  from = 0;

  /** Ujung jalur yang sudah dihitung, dalam `Bot.driven`. */
  get reach(): number {
    return this.from + (POINTS - 1) * TRACK_STEP_M;
  }

  lay(bot: Bot): void {
    const { x, y, yaw } = this;
    this.from = bot.driven;
    const spot = { x: 0, y: 0 };
    for (let i = 0; i < POINTS; i++) {
      bot.locate(this.from + i * TRACK_STEP_M, spot);
      x[i] = spot.x;
      y[i] = spot.y;
    }
    for (let i = 0; i < POINTS - 1; i++) yaw[i] = Math.atan2(y[i + 1]! - y[i]!, x[i + 1]! - x[i]!);
    yaw[POINTS - 1] = yaw[POINTS - 2]!;
    this.setLimits(bot);
  }

  private setLimits(bot: Bot): void {
    let n = 0;
    for (let i = 0; i < POINTS; i++) {
      while (n < bot.stages.length - 1 && this.from + i * TRACK_STEP_M >= bot.stages[n]!.end) n++;
      const [a, b] = [Math.max(0, i - BEND_POINTS), Math.min(POINTS - 1, i + BEND_POINTS)];
      const turn = this.yaw[b]! - this.yaw[a]!;
      const bend = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) / ((b - a) * TRACK_STEP_M);
      const usual = bot.stages[n]!.arc.road.speedMs * bot.pace;
      this.limit[i] = Math.min(usual, Math.sqrt(COMFORT_MS2 / Math.max(bend, LEAST_BEND)));
    }
  }
}
