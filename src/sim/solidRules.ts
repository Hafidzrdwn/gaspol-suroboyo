export type SolidKind =
  | 'rainTree'
  | 'shadeTree'
  | 'tabebuya'
  | 'columnTree'
  | 'palm'
  | 'fanPalm'
  | 'shrub'
  | 'streetLamp'
  | 'trafficLight'
  | 'cone'
  | 'roadSign'
  | 'signPole'
  | 'flag'
  | 'bench'
  | 'gardenLamp'
  | 'bin'
  | 'planter'
  | 'bollard'
  | 'barrier'
  | 'waterBarrier'
  | 'fence'
  | 'yardWall'
  | 'utilityPole'
  | 'cart'
  | 'tent'
  | 'becak'
  | 'parkedBike'
  | 'tomb'
  | 'flowerStall'
  | 'flowerBoard'
  | 'railing'
  | 'parapet';

/** Rebah di tempat, terpental dan berguling, atau pecah berkeping-keping. */
export type Breakage = 'topple' | 'tumble' | 'shatter';

interface SolidRule {
  /** Jari-jari benda bulat, atau setengah tebal benda memanjang. */
  radiusM: number;
  /** Setengah panjang benda memanjang seperti pagar, searah hadapnya. Yang berjajar tidak bercelah. */
  halfM?: number;
  /** Momentum kendaraan (kg m/s) yang merobohkannya. */
  toppleNs: number;
  /** Bawaannya `topple`: rebah di tempat. */
  breaks?: Breakage;
  /** Tiang kurus yang bengkok dulu sebelum roboh. */
  bends?: true;
  /** Bagian ambang yang benar-benar mengurangi laju. Bawaannya seluruhnya. */
  absorbs?: number;
  /** Bagian kecepatan kendaraan yang ikut terbawa benda ini. */
  carry?: number;
  /** Sisi rebahnya: ke depan atau belakang, atau ke samping seperti motor. Tanpa ini searah tabrakan. */
  tips?: 'ahead' | 'side';
}

export const SOLID_RULES: Record<SolidKind, SolidRule> = {
  rainTree: { radiusM: 0.36, toppleNs: Number.POSITIVE_INFINITY },
  shadeTree: { radiusM: 0.2, toppleNs: Number.POSITIVE_INFINITY },
  tabebuya: { radiusM: 0.14, toppleNs: Number.POSITIVE_INFINITY },
  columnTree: { radiusM: 0.16, toppleNs: Number.POSITIVE_INFINITY },
  palm: { radiusM: 0.2, toppleNs: Number.POSITIVE_INFINITY },
  fanPalm: { radiusM: 0.16, toppleNs: Number.POSITIVE_INFINITY },
  shrub: { radiusM: 0.4, toppleNs: Number.POSITIVE_INFINITY },
  streetLamp: { radiusM: 0.12, toppleNs: 9000, bends: true },
  trafficLight: { radiusM: 0.1, toppleNs: 7500, bends: true },
  cone: { radiusM: 0.2, toppleNs: 0, breaks: 'tumble', carry: 0.75 },
  roadSign: { radiusM: 0.06, toppleNs: 2500, bends: true },
  /** Tiang palang iklan pada skala 1. Tiang spanduk dan papan penunjuk memakai skala kecil. */
  signPole: { radiusM: 0.3, toppleNs: Number.POSITIVE_INFINITY },
  flag: { radiusM: 0.05, toppleNs: 1200, bends: true },
  bench: { radiusM: 0.55, toppleNs: 4500, breaks: 'tumble', carry: 0.32, tips: 'ahead' },
  gardenLamp: { radiusM: 0.1, toppleNs: 5000, bends: true },
  bin: { radiusM: 0.4, toppleNs: 1400, breaks: 'tumble', carry: 0.5, tips: 'ahead' },
  planter: { radiusM: 0.4, toppleNs: 6000, breaks: 'shatter' },
  bollard: { radiusM: 0.2, toppleNs: Number.POSITIVE_INFINITY },
  barrier: { radiusM: 0.5, toppleNs: Number.POSITIVE_INFINITY },
  waterBarrier: { radiusM: 0.5, toppleNs: 1600, breaks: 'tumble', carry: 0.4, tips: 'ahead' },
  /** Pagar besi pembatas, satu ruas 1,6 m. */
  fence: { radiusM: 0.4, toppleNs: 6500, tips: 'side' },
  /** Tembok pagar halaman, satu ruas 1,6 m. */
  yardWall: { radiusM: 0.5, toppleNs: Number.POSITIVE_INFINITY },
  utilityPole: { radiusM: 0.17, toppleNs: Number.POSITIVE_INFINITY },
  cart: { radiusM: 0.65, toppleNs: 2200, breaks: 'tumble', carry: 0.36, tips: 'ahead' },
  tent: { radiusM: 1.1, toppleNs: 3000, tips: 'ahead' },
  becak: { radiusM: 0.65, toppleNs: 1800, breaks: 'tumble', carry: 0.4, tips: 'side' },
  parkedBike: { radiusM: 0.42, toppleNs: 1500, breaks: 'tumble', carry: 0.4, tips: 'side' },
  tomb: { radiusM: 0.75, toppleNs: Number.POSITIVE_INFINITY },
  /** Ember dan rak kecil berisi bunga, jadi motor pun menghamburkannya. */
  flowerStall: { radiusM: 0.7, toppleNs: 1100, breaks: 'shatter' },
  flowerBoard: { radiusM: 0.5, toppleNs: 500, tips: 'ahead' },
  /**
   * Pagar besi jembatan. Mobil 1,1 ton menembusnya kalau kecepatan tegak lurusnya di atas 33 km/jam,
   * jadi pada 90 km/jam cukup serong 22 derajat. Motor tidak pernah.
   */
  railing: {
    radiusM: 0.09,
    halfM: 0.8,
    toppleNs: 10_300,
    absorbs: 0.4,
    breaks: 'tumble',
    carry: 0.5,
    tips: 'side',
  },
  /** Tembok jembatan dan bibir tanggul, mulai 36 km/jam tegak lurus. */
  parapet: {
    radiusM: 0.16,
    halfM: 0.8,
    toppleNs: 11_200,
    absorbs: 0.45,
    breaks: 'tumble',
    carry: 0.42,
    tips: 'side',
  },
};
export const isSolidKind = (kind: string): kind is SolidKind => kind in SOLID_RULES;
export const breakageOf = (kind: SolidKind): Breakage => SOLID_RULES[kind].breaks ?? 'topple';
