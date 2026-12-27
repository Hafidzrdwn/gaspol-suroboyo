import { PLACES_VERSION, type PlaceRecord, type PlacesHeader } from '../../src/world/places';
import type { Building } from './buildings';
import { BufferWriter } from './encodeChunk';
import { insideRings, rectOf, simplifyRing } from './geometry';
import type { Point, Rect } from './project';
import type { PlaceDraft } from './townPlaces';

const CELL_M = 8;
const TALLEST_M = 255;
const SIMPLIFY_M = 1;
const tidy = (metres: number) => Math.round(metres * 10) / 10;

/** Tinggi gedung tertinggi di tiap kotak. */
function roofGrid(buildings: readonly Building[], { minX, minY, maxX, maxY }: Rect) {
  const [columns, rows] = [Math.ceil((maxX - minX) / CELL_M), Math.ceil((maxY - minY) / CELL_M)];
  const heights = new Uint8Array(columns * rows);
  for (const { rings, height } of buildings) {
    const box = rectOf(rings[0]!);
    const [fromX, toX] = [box.minX, box.maxX].map((x) => Math.floor((x - minX) / CELL_M));
    const [fromY, toY] = [box.minY, box.maxY].map((y) => Math.floor((y - minY) / CELL_M));
    for (let row = Math.max(0, fromY!); row <= Math.min(rows - 1, toY!); row++)
      for (let column = Math.max(0, fromX!); column <= Math.min(columns - 1, toX!); column++) {
        const at: Point = [minX + (column + 0.5) * CELL_M, minY + (row + 0.5) * CELL_M];
        if (!insideRings(at, rings)) continue;
        const cell = row * columns + column;
        heights[cell] = Math.max(heights[cell]!, Math.min(TALLEST_M, Math.round(height)));
      }
  }
  return { grid: { minX, minY, cellM: CELL_M, columns }, heights };
}

export function encodePlaces(
  drafts: readonly PlaceDraft[],
  buildings: readonly Building[],
  bounds: Rect,
): Uint8Array {
  const writer = new BufferWriter();
  const places = drafts.map(({ at, door, ring, topM, ...rest }): PlaceRecord => {
    const isDrawn = ring !== null && rest.rank < 3;
    const outline = isDrawn ? Float32Array.from(simplifyRing(ring, SIMPLIFY_M).flat(), tidy) : null;
    return {
      ...rest,
      x: tidy(at[0]),
      y: tidy(at[1]),
      doorX: tidy(door[0]),
      doorY: tidy(door[1]),
      topM: tidy(topM),
      outline: outline && writer.add(outline),
    };
  });
  const { grid, heights } = roofGrid(buildings, bounds);
  const header: PlacesHeader = {
    version: PLACES_VERSION,
    places,
    roofs: { ...grid, heights: writer.add(heights) },
  };
  return writer.encode(header);
}
