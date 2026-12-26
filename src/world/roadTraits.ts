import type { RoadClass } from './mapFormat';

export const SIDEWALK_M = 2;
/** Trotoar yang sudah dilebarkan, sebagian menerus sampai ke dinding toko. */
const WIDE_WALKS_M: ReadonlyMap<string, number> = new Map([
  ['Jalan Tunjungan', 4.5],
  ['Jalan Jenderal Basuki Rachmat', 3.6],
  ['Jalan Embong Malang', 3.6],
  ['Jalan Pemuda', 3.2],
  ['Jalan Yos Sudarso', 3.2],
  ['Jalan Gubernur Suryo', 3],
  ['Jalan Walikota Mustajab', 3.4],
  ['Jalan Pahlawan', 3.2],
  ['Jalan Kebon Rojo', 3],
  ['Jalan Panglima Besar Sudirman', 2.6],
  ['Jalan Kayoon', 3],
]);
export const walkwayM = (street: string) => WIDE_WALKS_M.get(street) ?? SIDEWALK_M;
export const KERB_HEIGHT_M = 0.12;
/** Halaman dan taman di luar trotoar sedikit lebih rendah daripada aspal. */
export const YARD_HEIGHT_M = -0.08;
/** Penggeser supaya jarak ke kiri dan kanan sumbu muat di Uint16. */
export const LATERAL_ZERO = 32768;
export const MAX_TONE = 7;
/** Susunan ubin trotoar, disimpan di `tone` karena trotoar tidak punya usia. */
export const WALK_STYLE = { plain: 0, terracotta: 1, piano: 2, striped: 3 } as const;
/** Susunan paving gang, juga disimpan di `tone`. */
export const GANG_STYLE = { plain: 0, laced: 1, painted: 2 } as const;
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
