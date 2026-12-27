import type { Size } from './arc';

export type BotKind = 'bike' | 'ojek' | 'familyCar' | 'hatchback' | 'angkot' | 'pickup' | 'bus' | 'becak';

export interface BotTraits {
  size: Size;
  lengthM: number;
  widthM: number;
  accelMs2: number;
  brakeMs2: number;
  /** Jarak ke kendaraan depan: saat berhenti, dan tambahannya dalam detik. */
  gapM: number;
  headwayS: number;
  /** Dibanding kecepatan wajar jalannya. */
  pace: number;
}

const bike: BotTraits = {
  size: 0,
  lengthM: 1.9,
  widthM: 0.72,
  accelMs2: 2.4,
  brakeMs2: 3,
  gapM: 0.8,
  headwayS: 0.8,
  pace: 1.05,
};
const car: BotTraits = {
  size: 1,
  lengthM: 4.3,
  widthM: 1.72,
  accelMs2: 1.7,
  brakeMs2: 2.5,
  gapM: 1.6,
  headwayS: 1.1,
  pace: 1,
};

export const BOT_KINDS: Record<BotKind, BotTraits> = {
  bike,
  ojek: { ...bike, pace: 1 },
  familyCar: car,
  hatchback: { ...car, lengthM: 3.7, widthM: 1.66, accelMs2: 1.9 },
  angkot: { ...car, lengthM: 3.9, widthM: 1.6, accelMs2: 1.4, pace: 0.85 },
  pickup: { ...car, lengthM: 4.2, widthM: 1.66, accelMs2: 1.3, pace: 0.9 },
  bus: {
    size: 2,
    lengthM: 10.2,
    widthM: 2.45,
    accelMs2: 0.9,
    brakeMs2: 1.8,
    gapM: 2.2,
    headwayS: 1.6,
    pace: 0.82,
  },
  becak: { ...bike, lengthM: 2.4, widthM: 1.05, accelMs2: 0.7, headwayS: 1.2, pace: 0.5 },
};

type Mix = Partial<Record<BotKind, number>>;
const MAIN_MIX: Mix = {
  bike: 40,
  ojek: 15,
  familyCar: 19,
  hatchback: 11,
  angkot: 8,
  pickup: 5,
  bus: 2,
};
const KAMPUNG_MIX: Mix = { bike: 62, ojek: 16, becak: 12, familyCar: 6, hatchback: 4 };
const KAMPUNG_RANK = 1;

/** Jenis kendaraan yang wajar untuk jalan ini. `roll` angka acak dari 0 sampai 1. */
export function pickKind(rank: number, takes: Record<Size, boolean>, roll: number): BotKind {
  const mix = Object.entries(rank <= KAMPUNG_RANK ? KAMPUNG_MIX : MAIN_MIX) as Array<[BotKind, number]>;
  const fitting = mix.filter(([kind]) => takes[BOT_KINDS[kind].size]);
  let left = roll * fitting.reduce((sum, [, share]) => sum + share, 0);
  for (const [kind, share] of fitting) {
    left -= share;
    if (left < 0) return kind;
  }
  return 'bike';
}
