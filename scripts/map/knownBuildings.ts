import list from '../../data/buildings.json';
import { FACADE_KINDS, type FacadeKind } from '../../src/world/facades';

export interface KnownLook {
  kind: FacadeKind;
  wall: number;
}

/** Gedung yang jumlah lantai dan rupanya sudah dicocokkan dengan foto. OSM sering tidak mencatatnya. */
export const KNOWN_BUILDINGS = new Map(
  list.map(({ id, floors, kind, wall }) => {
    const known = FACADE_KINDS.find((name) => name === kind);
    if (!known) throw new Error(`data/buildings.json: tipe ${kind} tidak dikenal`);
    return [id, { floors, look: { kind: known, wall } satisfies KnownLook }];
  }),
);
