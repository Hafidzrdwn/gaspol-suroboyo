export const SIGN_FIELDS = 9;

/**
 * Cara papan terpasang. `board` rata di dinding, `blade` menjorok dari dinding, `banner` kain di antara
 * dua tiang, `billboard` di atas tiang besar, `guide` di lengan tiang, `flat` hanya gambarnya, `gate` di atas gapura,
 * `cable` dan `lights` rentangan kabel dengan `height` sebagai lengkungannya. `roof` iklan di tepi atap, `pylon`
 * rangka papan bertumpuk, `bridge` jembatan penyeberangan, dan `stairs` tangganya dengan `width` sebagai panjangnya.
 * `bunting` bendera segitiga merah putih yang melintang di gang, dengan `height` sebagai lengkungannya.
 */
export const SIGN_MOUNTS = [
  'board',
  'blade',
  'banner',
  'billboard',
  'guide',
  'flat',
  'gate',
  'cable',
  'lights',
  'plate',
  'roof',
  'pylon',
  'bridge',
  'stairs',
  'bunting',
] as const;
export type SignMount = (typeof SIGN_MOUNTS)[number];

/** Letak titik tengah dan ukuran dalam meter. `yaw` arah hadap muka papan. */
export interface Sign {
  x: number;
  y: number;
  z: number;
  yaw: number;
  width: number;
  height: number;
  /** Nomor gambar dari `signArt`. */
  art: number;
  mount: SignMount;
  /** Jarak tiang ke samping dari tengah papan, hanya untuk `guide`. */
  poleAside: number;
}
