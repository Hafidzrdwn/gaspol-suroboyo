export type QualityTier = 'low' | 'medium' | 'high';

export interface Quality {
  chunkRadius: number;
  maxPixelRatio: number;
  /** Benda yang membuat bayangan sungguhan. Lingkaran gelap di bawah kendaraan selalu ada. */
  shadow: 'none' | 'vehicle' | 'city';
  propShare: number;
  fogFarM: number;
  /** Pantulan langit di kaca dan aspal. */
  sheen: boolean;
  sway: boolean;
  particles: number;
}

export const QUALITY: Record<QualityTier, Quality> = {
  low: {
    chunkRadius: 1,
    maxPixelRatio: 1,
    shadow: 'none',
    propShare: 0.4,
    fogFarM: 280,
    sheen: false,
    sway: false,
    particles: 20,
  },
  medium: {
    chunkRadius: 2,
    maxPixelRatio: 1.5,
    shadow: 'vehicle',
    propShare: 0.75,
    fogFarM: 520,
    sheen: true,
    sway: true,
    particles: 40,
  },
  high: {
    chunkRadius: 3,
    maxPixelRatio: 2,
    shadow: 'city',
    propShare: 1,
    fogFarM: 800,
    sheen: true,
    sway: true,
    particles: 60,
  },
};

/** Sakelar panel debug untuk mengukur biaya tiap efek. */
export const allEffects = () => ({
  light: true,
  haze: true,
  grounding: true,
  asphalt: true,
  sheen: true,
  sway: true,
  shadow: true,
  particles: true,
});
export type Effects = ReturnType<typeof allEffects>;
