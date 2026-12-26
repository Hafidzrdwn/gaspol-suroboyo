import { QUALITY, type Quality } from '../render/quality';
import { guessTier, readDevice } from './deviceGuess';
import { PixelScale } from './pixelScale';
import {
  beforeDriving,
  type Detected,
  type Fps,
  type FpsMode,
  firstChoice,
  judge,
  p90Of,
  type QualityMode,
  SLOWEST_MS,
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

interface Screen {
  /** Selesai setelah kualitas barunya tampil. */
  setQuality(quality: Quality): Promise<void>;
  /** `share` bagian dari resolusi penuh per sisi layar. */
  setPixels(maxPixelRatio: number, share: number): void;
}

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
  private readonly screen: Screen;
  private readonly pixels = new PixelScale();
  private readonly frames: number[] = [];
  private elapsed = 0;
  /** Lebih dari nol selama kualitas baru disiapkan, jadi waktu framenya belum bisa dinilai. */
  private changing = 0;

  constructor(gl: WebGL2RenderingContext, saved: Detected | null, screen: Screen) {
    const device = readDevice(gl);
    this.screen = screen;
    this.gpu = device.gpu;
    this.isPhone = device.isPhone;
    this.guess = guessTier(device);
    this.choice = firstChoice({ quality: 'auto', fps: 'auto' }, this.guess, saved);
    this.use(this.choice);
  }

  get shortestFrameMs(): number {
    return SHORTEST_FRAME_MS[this.choice.fps];
  }

  /** Bagian resolusi yang sedang dipakai, 1 berarti penuh. */
  get pixelShare(): number {
    return this.pixels.share;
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
    if (this.changing > 0) return;
    if (!isTitle && this.pixels.watch(frameSeconds, SLOWEST_MS[this.choice.fps])) {
      this.resize();
      this.restart();
    }
    const phase = isTitle ? 'title' : 'drive';
    this.elapsed += frameSeconds;
    if (this.elapsed > SETTLE_S[phase]) this.frames.push(frameSeconds * 1000);
    if (this.elapsed < SETTLE_S[phase] + WINDOW_S[phase]) return;
    this.p90Ms = p90Of(this.frames);
    this.restart();
    const before = this.choice;
    const next = judge(before, this.p90Ms, { quality: this.mode, fps: this.fpsMode, isTitle });
    if (next === before) return;
    const { tier, fps, isSettled } = next;
    if (tier === before.tier) this.choice = next;
    else this.use(next);
    if (this.mode === 'auto' && isSettled) this.onDetected({ tier, fps });
  }

  private use(choice: TierChoice): void {
    const quality = QUALITY[choice.tier];
    this.choice = choice;
    this.changing++;
    const shown = this.isPhone ? { ...quality, bloom: false, depthFirst: false } : quality;
    void this.screen.setQuality(shown).then(() => {
      this.changing--;
      this.restart();
      this.pixels.reset();
      this.resize();
    });
  }

  private resize(): void {
    this.screen.setPixels(QUALITY[this.choice.tier].maxPixelRatio, this.pixels.share);
  }

  private restart(): void {
    this.frames.length = 0;
    this.elapsed = 0;
  }
}
