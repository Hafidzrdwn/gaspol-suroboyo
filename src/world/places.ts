import { type Gspl, openGspl, readFloats } from './decodeChunk';
import type { BufferRef } from './mapFormat';

/** Terpisah dari format chunk, jadi menambah nama tidak mengubah chunk. */
export const PLACES_VERSION = 1;

export const TOWN_KINDS = [
  'landmark',
  'monument',
  'museum',
  'mall',
  'market',
  'hotel',
  'food',
  'cafe',
  'shop',
  'minimart',
  'bank',
  'office',
  'government',
  'mosque',
  'church',
  'temple',
  'school',
  'health',
  'park',
  'cemetery',
  'station',
  'fuel',
  'repair',
] as const;
export type TownKind = (typeof TOWN_KINDS)[number];

/** 1 landmark, mal besar, dan gedung tinggi. 2 dikenal orang sekitarnya. 3 sisanya. */
export type PlaceRank = 1 | 2 | 3;

interface PlaceBase {
  id: string;
  name: string;
  /** Untuk ruang sempit seperti peta kecil. */
  short: string;
  /** Nama lain yang dipakai orang, misalnya TP. */
  also: string[];
  kind: TownKind;
  /** Landmark utama kota, apa pun jenisnya. */
  isLandmark: boolean;
  rank: PlaceRank;
  x: number;
  y: number;
  /** Titik di tepi jalan utamanya, tujuan rute. */
  doorX: number;
  doorY: number;
  road: string;
  /** Tinggi atapnya, 0 untuk lapangan dan titik tanpa gedung. */
  topM: number;
}

export interface PlaceRecord extends PlaceBase {
  outline: BufferRef | null;
}

export interface Place extends PlaceBase {
  /** Tapak berupa x dan y berselang-seling. */
  outline: Float32Array | null;
}

/** Tinggi gedung dalam kotak-kotak, untuk tahu apakah sebuah atap terlihat dari jalan. */
export interface RoofGrid {
  minX: number;
  minY: number;
  cellM: number;
  columns: number;
  heights: Uint8Array;
}

export interface PlacesHeader {
  version: number;
  places: PlaceRecord[];
  roofs: Omit<RoofGrid, 'heights'> & { heights: BufferRef };
}

export interface TownFile {
  places: Place[];
  roofs: RoofGrid;
}

export async function openPlaces(compressed: BlobPart): Promise<TownFile> {
  const file: Gspl<PlacesHeader> = await openGspl<PlacesHeader>(compressed, PLACES_VERSION);
  const { places, roofs } = file.header;
  const { offset, count } = roofs.heights;
  return {
    places: places.map((place) => ({ ...place, outline: place.outline && readFloats(file, place.outline) })),
    roofs: { ...roofs, heights: new Uint8Array(file.bytes, file.dataStart + offset, count) },
  };
}

/** Tinggi gedung di satu titik, 0 di jalan dan halaman. */
export function roofAt(roofs: readonly RoofGrid[], x: number, y: number): number {
  let top = 0;
  for (const { minX, minY, cellM, columns, heights } of roofs) {
    const column = Math.floor((x - minX) / cellM);
    if (column < 0 || column >= columns) continue;
    top = Math.max(top, heights[Math.floor((y - minY) / cellM) * columns + column] ?? 0);
  }
  return top;
}

const STEP_M = 6;

interface Eye {
  x: number;
  y: number;
  z: number;
}

/** Garis pandang dari mata ke `to`, berhenti `spareM` sebelum sampai supaya gedungnya sendiri tidak dihitung. */
export function isRoofVisible(roofs: readonly RoofGrid[], eye: Eye, to: Eye, spareM: number): boolean {
  const [dx, dy, dz] = [to.x - eye.x, to.y - eye.y, to.z - eye.z];
  const length = Math.hypot(dx, dy);
  for (let along = STEP_M; along < length - spareM; along += STEP_M) {
    const share = along / length;
    if (roofAt(roofs, eye.x + dx * share, eye.y + dy * share) > eye.z + dz * share) return false;
  }
  return true;
}
