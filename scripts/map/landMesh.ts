import type { ChunkMeshes } from './chunkMeshes';
import type { Side } from './colliders';
import { contour } from './contour';
import { clipRing, inRect, signedArea, triangulate } from './geometry';
import { LEVEL_M, TINT } from './palette';
import type { Point, Rect } from './project';
import type { River } from './river';
import { forEachChunk } from './water';

const MIN_AREA_M2 = 0.01;

const overlaps = (a: Rect, b: Rect) =>
  a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;

function addPieces(
  out: ChunkMeshes,
  layer: 'ground' | 'water',
  center: Point,
  pieces: Point[][][],
  own: Rect,
): void {
  for (const piece of pieces) {
    const rings = piece.map((ring) => clipRing(ring, own)).filter((ring) => ring.length > 2);
    if (!rings[0] || signedArea(rings[0]) < MIN_AREA_M2) continue;
    const [z, tint] = layer === 'ground' ? [LEVEL_M.ground, TINT.grass] : [LEVEL_M.water, TINT.water];
    out.addFlat(center, layer, rings.flat(), triangulate(rings), z, tint);
  }
}

/** Tanah yang berlubang di tempat sungai, dan permukaan airnya. Di sisi yang bersambung keduanya diteruskan petak sebelah. */
export function addLand(
  out: ChunkMeshes,
  { field }: River,
  zone: Rect,
  shared: Partial<Record<Side, unknown>>,
): void {
  const own: Rect = {
    minX: shared.west ? zone.minX : Number.NEGATIVE_INFINITY,
    minY: shared.south ? zone.minY : Number.NEGATIVE_INFINITY,
    maxX: shared.east ? zone.maxX : Number.POSITIVE_INFINITY,
    maxY: shared.north ? zone.maxY : Number.POSITIVE_INFINITY,
  };
  forEachChunk(zone, (center, cell) => {
    const { minX, minY, maxX, maxY } = cell;
    if (!field || !overlaps(cell, field.rect)) {
      const whole: Point[] = [
        [minX, minY],
        [maxX, minY],
        [maxX, maxY],
        [minX, maxY],
      ];
      addPieces(out, 'ground', center, [[whole]], own);
      return;
    }
    const depthAt = (x: number, y: number) =>
      inRect([x, y], zone) || !inRect([x, y], own) ? field.at(x, y) : -1;
    addPieces(
      out,
      'ground',
      center,
      contour(cell, (x, y) => -depthAt(x, y)),
      own,
    );
    addPieces(out, 'water', center, contour(cell, depthAt), own);
  });
}
