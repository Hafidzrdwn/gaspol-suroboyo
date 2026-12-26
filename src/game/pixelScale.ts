import { p90Of } from './tierPicker';

/** Cukup pendek supaya titik kota yang berat cepat teratasi. */
const WINDOW_S = 0.7;
const STEP_DOWN = 0.1;
/** Frame selama ini di atas batas berarti turun dua langkah sekaligus. */
const VERY_SLOW = 1.6;
const STEP_UP = 0.05;
export const LEAST_PIXEL_SHARE = 0.65;
/** Lancar selama ini sebelum resolusinya dicoba naik. Tiap kali gagal, jedanya dilipatgandakan. */
const CALM_S = { first: 4, longest: 64 } as const;

/** Resolusi mengikuti waktu frame: turun sebentar di titik yang berat, lalu naik lagi pelan-pelan. */
export class PixelScale {
  /** Bagian dari resolusi penuh, per sisi layar. */
  share = 1;
  private readonly frames: number[] = [];
  private elapsed = 0;
  private calm = 0;
  private waitS: number = CALM_S.first;
  private isTrying = false;

  reset(): void {
    this.share = 1;
    this.waitS = CALM_S.first;
    this.isTrying = false;
    this.restart();
  }

  /** Dipanggil tiap frame. Mengembalikan benar kalau `share` baru saja berubah. */
  watch(frameSeconds: number, slowestMs: number): boolean {
    this.elapsed += frameSeconds;
    this.frames.push(frameSeconds * 1000);
    if (this.elapsed < WINDOW_S) return false;
    const p90 = p90Of(this.frames);
    this.calm += this.elapsed;
    this.elapsed = 0;
    this.frames.length = 0;
    return p90 > slowestMs ? this.lower(p90 > slowestMs * VERY_SLOW ? 2 : 1) : this.raise();
  }

  private lower(steps: number): boolean {
    const failed = this.isTrying;
    this.isTrying = false;
    this.calm = 0;
    if (!failed) return this.move(this.share - STEP_DOWN * steps);
    // Percobaan naik yang gagal cukup dibatalkan, karena ukuran sebelumnya terbukti lancar.
    this.waitS = Math.min(CALM_S.longest, this.waitS * 2);
    return this.move(this.share - STEP_UP);
  }

  private raise(): boolean {
    this.isTrying = false;
    if (this.calm < this.waitS || this.share === 1) return false;
    this.isTrying = true;
    this.calm = 0;
    return this.move(this.share + STEP_UP);
  }

  private move(to: number): boolean {
    const share = Math.min(1, Math.max(LEAST_PIXEL_SHARE, to));
    if (share === this.share) return false;
    this.share = share;
    this.restart();
    return true;
  }

  private restart(): void {
    this.frames.length = 0;
    this.elapsed = 0;
    this.calm = 0;
  }
}
