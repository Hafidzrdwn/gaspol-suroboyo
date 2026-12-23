import { QUALITY, type Quality, type QualityTier } from '../render/quality';

export type QualityMode = 'auto' | QualityTier;

const WINDOW_S = 4;
/** Frame pertama setelah perubahan selalu berat karena shader dan bayangan disiapkan. */
const SETTLE_S = 2;
const SLOW_SHARE = 0.9;
const SLOWEST_FRAME_S = { phone: 0.036, laptop: 0.019 } as const;
const LOWER: Record<QualityTier, QualityTier | null> = { high: 'medium', medium: 'low', low: null };
const PIXEL_RATIO_STEP = 0.125;
const MIN_PIXEL_RATIO = 0.75;

/** Memilih tingkat kualitas. Mode auto hanya turun, dan mulai lagi dari atas saat permainan dibuka ulang. */
export class Graphics {
  mode: QualityMode = 'auto';
  tier: QualityTier;
  pixelRatio: number;
  private readonly isPhone = matchMedia('(pointer: coarse)').matches;
  private readonly apply: (quality: Quality, pixelRatio: number) => void;
  private readonly frames: number[] = [];
  private elapsed = -SETTLE_S;

  constructor(apply: (quality: Quality, pixelRatio: number) => void) {
    this.apply = apply;
    this.tier = this.startingTier;
    this.pixelRatio = QUALITY[this.tier].maxPixelRatio;
    this.use(this.tier);
  }

  choose(mode: QualityMode): void {
    this.mode = mode;
    this.use(mode === 'auto' ? this.startingTier : mode);
  }

  /** Dipanggil tiap frame dengan lama frame sebelumnya. */
  watch(frameSeconds: number): void {
    if (this.mode !== 'auto') return;
    this.elapsed += frameSeconds;
    if (this.elapsed > 0) this.frames.push(frameSeconds);
    if (this.elapsed < WINDOW_S) return;
    this.frames.sort((a, b) => a - b);
    const slow = this.frames[Math.floor(this.frames.length * SLOW_SHARE)] ?? 0;
    this.frames.length = 0;
    this.elapsed = 0;
    if (slow > SLOWEST_FRAME_S[this.isPhone ? 'phone' : 'laptop']) this.stepDown();
  }

  private get startingTier(): QualityTier {
    return this.isPhone ? 'medium' : 'high';
  }

  private stepDown(): void {
    const lower = LOWER[this.tier];
    if (lower) this.use(lower);
    else if (this.pixelRatio > MIN_PIXEL_RATIO) this.use(this.tier, this.pixelRatio - PIXEL_RATIO_STEP);
  }

  private use(tier: QualityTier, pixelRatio = QUALITY[tier].maxPixelRatio): void {
    this.tier = tier;
    this.pixelRatio = pixelRatio;
    this.frames.length = 0;
    this.elapsed = -SETTLE_S;
    this.apply(QUALITY[tier], pixelRatio);
  }
}
