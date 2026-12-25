export type QualityTier = 'low' | 'medium' | 'high';

export interface Quality {
  chunkRadius: number;
  maxPixelRatio: number;
  /** Benda yang membuat bayangan sungguhan. Lingkaran gelap di bawah kendaraan selalu ada. */
  shadow: 'none' | 'vehicle' | 'city';
  fogFarM: number;
  /** Pohon memakai model penuh sampai `treeFullM`, model sederhana sampai `treeSimpleM`, lalu gambar datar. */
  treeFullM: number;
  treeSimpleM: number;
  /** Kanopi, lis, AC, dan tandon digambar untuk chunk sedekat ini. */
  partsM: number;
  /** Bangku, pot, gerobak, dan benda setinggi orang digambar sampai sejauh ini. */
  propsM: number;
  /** Pantulan langit di kaca dan aspal. */
  sheen: boolean;
  sway: boolean;
  particles: number;
  /** Pecahan benda dan bodi yang tergambar bersamaan. */
  debris: number;
}

export const QUALITY: Record<QualityTier, Quality> = {
  low: {
    chunkRadius: 1,
    maxPixelRatio: 1,
    shadow: 'none',
    fogFarM: 280,
    treeFullM: 25,
    treeSimpleM: 60,
    partsM: 30,
    propsM: 60,
    sheen: false,
    sway: false,
    particles: 20,
    debris: 28,
  },
  medium: {
    chunkRadius: 2,
    maxPixelRatio: 1.5,
    shadow: 'vehicle',
    fogFarM: 520,
    treeFullM: 45,
    treeSimpleM: 110,
    partsM: 90,
    propsM: 100,
    sheen: true,
    sway: true,
    particles: 40,
    debris: 44,
  },
  high: {
    chunkRadius: 3,
    maxPixelRatio: 2,
    shadow: 'city',
    fogFarM: 800,
    treeFullM: 80,
    treeSimpleM: 180,
    partsM: 200,
    propsM: 170,
    sheen: true,
    sway: true,
    particles: 60,
    debris: 64,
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
  leafShade: true,
  shadow: true,
  particles: true,
});
export type Effects = ReturnType<typeof allEffects>;
