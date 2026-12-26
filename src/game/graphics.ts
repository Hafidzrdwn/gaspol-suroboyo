import { QUALITY, type Quality } from '../render/quality';
import { guessTier, readDevice } from './deviceGuess';
import {
  beforeDriving,
  type Detected,
  type Fps,
  type FpsMode,
  firstChoice,
  judge,
  p90Of,
  type QualityMode,
  type TierChoice,
} from './tierPicker';

/** Lama menilai satu tingkat. Di layar judul lebih singkat supaya pencariannya selesai sebelum mulai. */
const WINDOW_S = { title: 1.5, drive: 4 } as const;
/** Frame pertama setelah perubahan selalu berat karena shader dan bayangan disiapkan. */
const SETTLE_S = { title: 1, drive: 2 } as const;
/**
 * Jeda terpendek antar gambar. Sedikit di bawah targetnya, supaya layar 75, 90, 120, dan 144 Hz tetap
 * mendapat irama yang rata.
 */
const SHORTEST_FRAME_MS: Record<Fps, number> = { 60: 10, 30: 26.5 };

type Apply = (quality: Quality, pixelRatio: number) => void;

/** Memilih tingkat kualitas dan batas FPS dari pilihan pemain dan waktu frame. */
export class Graphics {
  mode: QualityMode = 'auto';
  fpsMode: FpsMode = 'auto';
  choice: TierChoice;
  /** Dari jendela terakhir, untuk panel debug. */
  p90Ms = 0;
  readonly gpu: string;
  onDetected: (result: Detected) => void = () => {};
  private readonly guess: ReturnType<typeof guessTier>;
  private readonly isPhone: boolean;
  private readonly apply: Apply;
  private readonly frames: number[] = [];
  private elapsed = 0;

  constructor(gl: WebGL2RenderingContext, saved: Detected | null, apply: Apply) {
    const device = readDevice(gl);
    this.apply = apply;
    this.gpu = device.gpu;
    this.isPhone = device.isPhone;
    this.guess = guessTier(device);
    this.choice = firstChoice({ quality: 'auto', fps: 'auto' }, this.guess, saved);
    this.use(this.choice);
  }

  get shortestFrameMs(): number {
    return SHORTEST_FRAME_MS[this.choice.fps];
  }

  /** Tanpa `saved`, Otomatis mencari ulang dari awal. */
  choose(mode: QualityMode, fpsMode: FpsMode, saved: Detected | null = null): void {
    this.mode = mode;
    this.fpsMode = fpsMode;
    this.use(firstChoice({ quality: mode, fps: fpsMode }, this.guess, saved));
  }

  /** Menerapkan ulang tingkat yang sama, misalnya setelah sakelar debug berubah. */
  refresh(): void {
    this.use(this.choice);
  }

  startDriving(): void {
    const next = beforeDriving(this.choice);
    if (next !== this.choice) this.use(next);
  }

  /** Dipanggil tiap frame dengan lama frame sebelumnya. */
  watch(frameSeconds: number, isTitle: boolean): void {
    const phase = isTitle ? 'title' : 'drive';
    this.elapsed += frameSeconds;
    if (this.elapsed > SETTLE_S[phase]) this.frames.push(frameSeconds * 1000);
    if (this.elapsed < SETTLE_S[phase] + WINDOW_S[phase]) return;
    this.p90Ms = p90Of(this.frames);
    this.restart();
    const before = this.choice;
    const next = judge(before, this.p90Ms, { quality: this.mode, fps: this.fpsMode, isTitle });
    if (next === before) return;
    const { tier, fps, pixelRatio, isSettled } = next;
    if (tier === before.tier && pixelRatio === before.pixelRatio) this.choice = next;
    else this.use(next);
    if (this.mode === 'auto' && isSettled) this.onDetected({ tier, fps });
  }

  private use(choice: TierChoice): void {
    const quality = QUALITY[choice.tier];
    this.choice = choice;
    this.restart();
    this.apply(this.isPhone ? { ...quality, bloom: false } : quality, choice.pixelRatio);
  }

  private restart(): void {
    this.frames.length = 0;
    this.elapsed = 0;
  }
}
