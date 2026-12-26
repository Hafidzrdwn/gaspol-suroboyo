import list from '../../data/buildings.json';
import { FACADE_KINDS, type FacadeKind } from '../../src/world/facades';
import { artOf, SHOPS } from '../../src/world/signArt';
import type { Point } from './project';

export interface KnownLook {
  kind: FacadeKind;
  wall: number;
  /** Nomor gambar papan namanya, kalau ditentukan. */
  sign?: number;
}

/** Gedung yang jumlah lantai dan rupanya sudah dicocokkan dengan foto. OSM sering tidak mencatatnya. */
interface Entry {
  id: string;
  floors: number;
  kind: string;
  wall: number;
  sign?: string;
  /** Penentu petak untuk gedung yang titik tengahnya di luar peta. Tapaknya dipotong di batas petak itu. */
  at?: number[];
}

function signArtOf(name: string): number {
  const n = SHOPS.findIndex((shop) => shop.name === name);
  if (n < 0) throw new Error(`data/buildings.json: papan ${name} tidak ada di data/shops.json`);
  return artOf('shop', n);
}

export const KNOWN_BUILDINGS = new Map(
  (list as Entry[]).map(({ id, floors, kind, wall, sign, at }) => {
    const known = FACADE_KINDS.find((name) => name === kind);
    if (!known) throw new Error(`data/buildings.json: tipe ${kind} tidak dikenal`);
    const look: KnownLook = { kind: known, wall, ...(sign && { sign: signArtOf(sign) }) };
    return [id, { floors, look, at: at as Point | undefined }];
  }),
);
