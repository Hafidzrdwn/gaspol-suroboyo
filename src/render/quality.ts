export const TIERS = ['low', 'medium', 'high', 'ultra'] as const;
export type QualityTier = (typeof TIERS)[number];

export interface Quality {
  chunkRadius: number;
  maxPixelRatio: number;
  /**
   * Benda yang membuat bayangan sungguhan. Lingkaran gelap di bawah kendaraan selalu ada. `cascade` sama
   * dengan `city`, tapi dua lapis jarak.
   */
  shadow: 'none' | 'vehicle' | 'city' | 'cascade';
  fogFarM: number;
  /** Pohon memakai model penuh sampai `treeFullM`, model sederhana sampai `treeSimpleM`, lalu gambar datar. */
  treeFullM: number;
  treeSimpleM: number;
  /** Kanopi, lis, AC, dan tandon digambar untuk chunk sedekat ini. */
  partsM: number;
  /** Bangku, pot, gerobak, dan benda setinggi orang digambar sampai sejauh ini. */
  propsM: number;
  /** Dinding dan aspal versi murah, untuk GPU yang lemah. */
  lite: boolean;
  /** Pantulan langit di kaca dan aspal. */
  sheen: boolean;
  /** Peta lingkungan dari langit untuk cat dan kaca kendaraan. */
  skyMirror: boolean;
  /** Spion yang menggambar jalan di belakang. */
  mirrors: boolean;
  /** Kalimas memantulkan tanggul, jembatan, dan pohon sungguhan, bukan hanya langit. */
  waterMirror: boolean;
  /** Pendar layar penuh dan berkas cahaya. Di HP tidak pernah dipakai. */
  bloom: boolean;
  /** Udara panas menggoyang gambar di atas aspal. Perlu menyalin sebagian layar. */
  shimmer: boolean;
  /** Kedalaman kota digambar lebih dulu. Percuma dengan shader murah, dan GPU HP sudah melakukannya sendiri. */
  depthFirst: boolean;
  sway: boolean;
  particles: number;
  /** Banyaknya debu melayang di berkas cahaya, 0 sampai 1. */
  dust: number;
  /** Pecahan benda dan bodi yang tergambar bersamaan. */
  debris: number;
  /** Kendaraan lain saat lalu lintas ramai. */
  bots: number;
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
    lite: true,
    sheen: false,
    skyMirror: false,
    mirrors: false,
    waterMirror: false,
    bloom: false,
    shimmer: false,
    depthFirst: false,
    sway: false,
    particles: 20,
    dust: 0,
    debris: 28,
    bots: 10,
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
    lite: false,
    sheen: true,
    skyMirror: true,
    mirrors: false,
    waterMirror: false,
    bloom: false,
    shimmer: false,
    depthFirst: true,
    sway: true,
    particles: 40,
    dust: 0.45,
    debris: 44,
    bots: 18,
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
    lite: false,
    sheen: true,
    skyMirror: true,
    mirrors: true,
    waterMirror: true,
    bloom: false,
    shimmer: true,
    depthFirst: true,
    sway: true,
    particles: 60,
    dust: 0.8,
    debris: 64,
    bots: 32,
  },
  ultra: {
    chunkRadius: 4,
    maxPixelRatio: 2,
    shadow: 'cascade',
    fogFarM: 1050,
    treeFullM: 130,
    treeSimpleM: 260,
    partsM: 300,
    propsM: 240,
    lite: false,
    sheen: true,
    skyMirror: true,
    mirrors: true,
    waterMirror: true,
    bloom: true,
    shimmer: true,
    depthFirst: true,
    sway: true,
    particles: 80,
    dust: 1,
    debris: 80,
    bots: 48,
  },
};

/** Sakelar panel debug untuk mengukur biaya tiap teknik. */
export const allEffects = () => ({
  light: true,
  haze: true,
  clouds: true,
  glare: true,
  grounding: true,
  asphalt: true,
  sheen: true,
  gloss: true,
  rim: true,
  sway: true,
  leafShade: true,
  shadow: true,
  softShadow: true,
  skyMirror: true,
  mirrors: true,
  waterMirror: true,
  caustics: true,
  halos: true,
  lampMap: true,
  adaptation: true,
  heat: true,
  shimmer: true,
  dust: true,
  bloom: true,
  particles: true,
  depthFirst: true,
  covered: true,
  lite: true,
});
export type Effects = ReturnType<typeof allEffects>;
