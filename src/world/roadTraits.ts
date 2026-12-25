import type { RoadClass } from './mapFormat';

export const SIDEWALK_M = 2;
/** Trotoar pertokoan yang menerus sampai ke dinding toko. */
const WIDE_WALK_M = 4.5;
const WIDE_WALKS: ReadonlySet<string> = new Set(['Jalan Tunjungan']);
export const walkwayM = (street: string) => (WIDE_WALKS.has(street) ? WIDE_WALK_M : SIDEWALK_M);
export const KERB_HEIGHT_M = 0.12;
/** Halaman dan taman di luar trotoar sedikit lebih rendah daripada aspal. */
export const YARD_HEIGHT_M = -0.08;
/** Penggeser supaya jarak ke kiri dan kanan sumbu muat di Uint16. */
export const LATERAL_ZERO = 32768;
export const MAX_TONE = 7;
export const MAX_HOLD = 7;
/** Urutan tumpuk. Jalan memakai 1 sampai di bawah kotak merah, marka selalu paling atas. */
export const RED_BOX_ORDER = 62;
export const MARKING_ORDER = 63;
const MAX_HALF_DM = 127;
const MAX_LANES = 7;

export const hasSidewalk = (cls: RoadClass) => cls !== 'service' && cls !== 'living_street';

export interface RoadTraits {
  widthM: number;
  /** 0 berarti tanpa jejak ban, misalnya cakram persimpangan. */
  lanes: number;
  /** 0 aspal baru yang gelap sampai `MAX_TONE` aspal tua yang pudar. */
  tone: number;
  /** Kekuatan ciri khas jalan ini. 0 di ujung yang bertemu jalan setara, supaya sambungannya rata. */
  hold: number;
}

/** Empat ciri dalam satu Uint16. Dibaca lagi oleh shader kota. */
export const packTraits = ({ widthM, lanes, tone, hold }: RoadTraits): number =>
  Math.min(MAX_HALF_DM, Math.round(widthM * 5)) |
  (Math.min(MAX_LANES, lanes) << 7) |
  (tone << 10) |
  (Math.round(hold * MAX_HOLD) << 13);
