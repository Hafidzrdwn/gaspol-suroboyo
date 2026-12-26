import type { Vector3 } from 'three';

const SUNRISE_H = 5.25;
const SUNSET_H = 17.75;
/** Matahari tetap menyinari sebentar setelah terbenam, lalu bulan mengambil alih. */
const MOON_FROM_H = 18.4;
const MOON_UNTIL_H = 4.85;
/** Cahaya meredup ke nol di sekitar pergantian, jadi bayangan tidak terlihat meloncat arah. */
const HANDOVER_H = 0.3;
const SOUTH_TILT = 0.3;
/** Cahaya tidak pernah lebih rendah dari ini, supaya aspal tetap terbaca saat matahari di ufuk. */
const LOWEST_LIGHT_UP = 0.42;
const HOURS_PER_DAY = 24;

/** Busur dari timur ke barat. `share` 0 di ufuk timur, 1 di ufuk barat. */
const arc = (out: Vector3, share: number, lowestUp: number) =>
  out.set(Math.cos(share * Math.PI), Math.max(lowestUp, Math.sin(share * Math.PI)), SOUTH_TILT).normalize();

const hoursApart = (a: number, b: number) => {
  const gap = Math.abs(a - b);
  return Math.min(gap, HOURS_PER_DAY - gap);
};

export interface CelestialPath {
  toSun: Vector3;
  toMoon: Vector3;
  toLight: Vector3;
  /** Sama dengan `toLight`, tapi boleh serendah ufuk. */
  toShine: Vector3;
}

/** Mengisi arah matahari, bulan, dan cahaya utama. Mengembalikan pengali kekuatan cahaya 0 sampai 1. */
export function placeCelestials(hours: number, { toSun, toMoon, toLight, toShine }: CelestialPath): number {
  const sunShare = (hours - SUNRISE_H) / (SUNSET_H - SUNRISE_H);
  const nightHours = MOON_UNTIL_H + HOURS_PER_DAY - MOON_FROM_H;
  const moonShare = ((hours - MOON_FROM_H + HOURS_PER_DAY) % HOURS_PER_DAY) / nightHours;
  const isMoonlit = moonShare < 1;
  arc(toSun, sunShare, -1);
  arc(toMoon, moonShare, -1);
  arc(toLight, isMoonlit ? moonShare : sunShare, LOWEST_LIGHT_UP);
  arc(toShine, isMoonlit ? moonShare : sunShare, 0.02);
  const handover = Math.min(hoursApart(hours, MOON_FROM_H), hoursApart(hours, MOON_UNTIL_H));
  return Math.min(1, handover / HANDOVER_H);
}
