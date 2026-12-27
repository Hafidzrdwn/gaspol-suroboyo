import { clamp } from './math';

/** Rata-rata suhu tertinggi dan terendah harian di Juanda 1991 sampai 2020, Januari sampai Desember. */
const MEAN_MAX_C = [32.1, 32, 32.1, 32, 31.9, 31.4, 31.1, 31.3, 32.4, 33.5, 33.5, 32.5] as const;
const MEAN_MIN_C = [24.6, 24.5, 24.8, 25.3, 25, 24.2, 23.3, 22.8, 23.1, 24.7, 25.4, 25] as const;
/** Hari di permainan selalu cerah terik, jadi di atas rata-rata bulannya. */
const CLEAR_DAY_C = 3;
const COOLEST_H = 5.5;
const HOTTEST_H = 13;
const WARMING_H = HOTTEST_H - COOLEST_H;
/** Aspal melepas panasnya pelan, jadi malam mendingin lebih lama daripada pagi memanas. */
const COOLING_H = 24 - WARMING_H;
const COOLING_CURVE = 1.4;
/** Mulai terasa gerah, dan terik penuh. */
const HOT_C = { from: 28, to: 35.5 } as const;

/** Suhu udara di tempat teduh. `month` 1 sampai 12, `hours` jam WIB 0 sampai 24. */
export function airTemperatureC(month: number, hours: number): number {
  const i = clamp(Math.floor(month), 1, 12) - 1;
  const [low, high] = [MEAN_MIN_C[i]!, MEAN_MAX_C[i]! + CLEAR_DAY_C];
  const isWarming = hours >= COOLEST_H && hours < HOTTEST_H;
  const since = (hours - (isWarming ? COOLEST_H : HOTTEST_H) + 24) % 24;
  const share = isWarming
    ? (1 - Math.cos((Math.PI * since) / WARMING_H)) / 2
    : ((1 + Math.cos((Math.PI * since) / COOLING_H)) / 2) ** COOLING_CURVE;
  return low + (high - low) * share;
}

/** 0 sejuk, 1 terik. */
export const heatShare = (temperatureC: number): number =>
  clamp((temperatureC - HOT_C.from) / (HOT_C.to - HOT_C.from), 0, 1);
