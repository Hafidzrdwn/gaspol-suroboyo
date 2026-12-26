import { QUALITY, type QualityTier, TIERS } from '../render/quality';

export type QualityMode = 'auto' | QualityTier;
export type FpsMode = 'auto' | '30' | '60';
export type Fps = 30 | 60;

/** Hasil pencarian otomatis yang disimpan untuk pembukaan berikutnya. */
export interface Detected {
  tier: QualityTier;
  fps: Fps;
}

export interface TierChoice extends Detected {
  pixelRatio: number;
  /** Tingkat tertinggi yang sudah terbukti lancar di layar judul. */
  proven: QualityTier | null;
  /** Tingkat tertinggi yang masih boleh dicoba. */
  ceiling: QualityTier;
  /** Benar setelah pencarian selesai. Sesudahnya tingkat hanya turun. */
  isSettled: boolean;
  /** Alasan perubahan terakhir, untuk panel debug. */
  reason: string;
}

export interface TierRules {
  quality: QualityMode;
  fps: FpsMode;
  /** Tingkat hanya boleh naik di layar judul. */
  isTitle: boolean;
}

/** Frame yang lebih lama dari ini berarti target FPS-nya tidak tertahan. */
const SLOWEST_MS: Record<Fps, number> = { 60: 19, 30: 36 };
const SLOW_SHARE = 0.9;
const PIXEL_RATIO_STEP = 0.125;
const MIN_PIXEL_RATIO = 0.75;

const rank = (tier: QualityTier) => TIERS.indexOf(tier);
const at = (tier: QualityTier) => ({ tier, pixelRatio: QUALITY[tier].maxPixelRatio });

/** 90 persen frame selesai dalam waktu ini. */
export function p90Of(frameMs: readonly number[]): number {
  const sorted = [...frameMs].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length * SLOW_SHARE)] ?? 0;
}

export function firstChoice(
  { quality, fps }: Omit<TierRules, 'isTitle'>,
  guess: QualityTier,
  saved: Detected | null,
): TierChoice {
  const isAuto = quality === 'auto';
  const tier = isAuto ? (saved?.tier ?? guess) : quality;
  const reason = isAuto ? (saved ? 'hasil deteksi tersimpan' : 'tebakan dari jenis alat') : 'pilihan pemain';
  return {
    ...at(tier),
    fps: fps === 'auto' ? (saved?.fps ?? 60) : fps === '30' ? 30 : 60,
    proven: null,
    ceiling: 'ultra',
    isSettled: !isAuto || saved !== null,
    reason,
  };
}

/** Terlalu berat: turunkan FPS dulu kalau Sedang tidak sanggup 60, lalu tingkat, lalu rasio piksel. */
function lighten(now: TierChoice, { quality, fps }: TierRules, why: string): TierChoice {
  const mayHalve = fps === 'auto' && now.fps === 60;
  if (mayHalve && (quality !== 'auto' || rank(now.tier) <= rank('medium'))) {
    const ceiling = now.isSettled ? now.tier : 'ultra';
    return { ...now, fps: 30, proven: null, ceiling, reason: `${why}, FPS dibatasi 30` };
  }
  if (quality !== 'auto') return now;
  const lower = TIERS[rank(now.tier) - 1];
  if (lower) {
    const isSettled = now.isSettled || now.proven === lower;
    return { ...now, ...at(lower), ceiling: lower, isSettled, reason: `${why}, turun ke ${lower}` };
  }
  if (now.pixelRatio <= MIN_PIXEL_RATIO) return now;
  const pixelRatio = now.pixelRatio - PIXEL_RATIO_STEP;
  return { ...now, pixelRatio, isSettled: true, reason: `${why}, rasio piksel turun` };
}

/** Menilai satu jendela frame. Mengembalikan objek yang sama kalau tidak ada yang berubah. */
export function judge(now: TierChoice, p90Ms: number, rules: TierRules): TierChoice {
  const limitMs = SLOWEST_MS[now.fps];
  const p90 = `p90 ${p90Ms.toFixed(1)} ms`;
  if (p90Ms > limitMs) return lighten(now, rules, `${p90} di atas ${limitMs} ms`);
  if (!rules.isTitle || now.isSettled) return now;
  const higher = TIERS[rank(now.tier) + 1];
  if (!higher || rank(higher) > rank(now.ceiling))
    return { ...now, proven: now.tier, isSettled: true, reason: `${p90}, ${now.tier} tertahan` };
  return { ...now, ...at(higher), proven: now.tier, reason: `${p90}, mencoba ${higher}` };
}

/** Pemain mulai sebelum pencarian selesai: pakai tingkat terakhir yang terbukti. */
export function beforeDriving(now: TierChoice): TierChoice {
  if (now.isSettled || !now.proven || now.proven === now.tier) return now;
  return { ...now, ...at(now.proven), reason: `mulai berkendara, kembali ke ${now.proven}` };
}
