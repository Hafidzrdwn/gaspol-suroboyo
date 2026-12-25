import type { DecodedMesh } from '../../world/decodeChunk';
import { BAY_M, type FacadeKind, unpackStyle, type WallStyle } from '../../world/facades';

const VERTICES_PER_WALL = 4;

export const columnsOf = (lengthM: number, kind: FacadeKind) =>
  Math.min(255, Math.round(lengthM / BAY_M[kind]));

/** Dinding dari empat titik: bawah kiri, bawah kanan, atas kanan, atas kiri. */
export function eachWall(
  { position, facade }: DecodedMesh,
  visit: (first: number, style: WallStyle, size: { lengthM: number; heightM: number }) => void,
): void {
  if (!facade) return;
  for (let first = 0; first < facade.length / 2; first += VERTICES_PER_WALL) {
    const lengthM = (facade[(first + 1) * 2]! - facade[first * 2]!) / 10;
    visit(first, unpackStyle(facade[first * 2 + 1]!), {
      lengthM,
      heightM: position[(first + 2) * 3 + 2]! / 100,
    });
  }
}
