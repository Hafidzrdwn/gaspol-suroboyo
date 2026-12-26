import { CHUNK_SIZE_M, chunkCenter, chunkCoord, type MeshLayer } from '../../src/world/mapFormat';
import type { ChunkMeshes } from './chunkMeshes';
import { clipRing, inRect, insideRings, oriented, rectOf, signedArea, triangulate } from './geometry';
import { type OsmData, type OsmElement, ringsOf } from './osm';
import type { Point, Rect } from './project';

/** Bidang datar seperti sungai atau taman. */
export interface FlatArea {
  /** Cincin luar lalu lubangnya. */
  rings: Point[][];
  rect: Rect;
  /** Hanya untuk taman yang bernama di OSM. */
  name?: string;
}

const MIN_AREA_M2 = 4;
export const flatArea = (ring: Point[]): FlatArea => ({ rings: [ring], rect: rectOf(ring) });

function toFlatAreas(element: OsmElement, zone: Rect): FlatArea[] {
  const { outer, inner } = ringsOf(element);
  return outer.flatMap((ring) => {
    const clipped = clipRing(ring, zone);
    if (clipped.length < 3 || Math.abs(signedArea(clipped)) < MIN_AREA_M2) return [];
    const holes = inner.filter((hole) => insideRings(hole[0]!, [ring])).map((hole) => clipRing(hole, zone));
    const rings = [oriented(clipped, true), ...holes.filter((hole) => hole.length > 2)];
    const name = element.tags?.name;
    return [{ rings, rect: rectOf(clipped), ...(name && { name }) }];
  });
}

export const parseWater = (data: OsmData, zone: Rect): FlatArea[] =>
  data.elements.filter((e) => e.tags?.natural === 'water').flatMap((e) => toFlatAreas(e, zone));

export const parseParks = (data: OsmData, zone: Rect): FlatArea[] =>
  data.elements
    .filter(({ tags }) => {
      const isPark = tags?.leisure === 'park' || tags?.leisure === 'garden';
      return isPark || ['grass', 'cemetery', 'recreation_ground'].includes(tags?.landuse ?? '');
    })
    .flatMap((e) => toFlatAreas(e, zone));

/** Lapangan olahraga tidak digambar, tapi tidak boleh ditutupi rumah. */
export const parsePitches = (data: OsmData, zone: Rect): FlatArea[] =>
  data.elements.filter((e) => e.tags?.leisure === 'pitch').flatMap((e) => toFlatAreas(e, zone));

export const isInAny = (p: Point, areas: readonly FlatArea[]) =>
  areas.some(({ rings, rect }) => inRect(p, rect) && insideRings(p, rings));

function chunkRect(cx: number, cy: number): Rect {
  const half = CHUNK_SIZE_M / 2;
  const [x, y] = [chunkCenter(cx), chunkCenter(cy)];
  return { minX: x - half, minY: y - half, maxX: x + half, maxY: y + half };
}

function forEachChunk(rect: Rect, visit: (center: Point, cell: Rect) => void): void {
  for (let cx = chunkCoord(rect.minX); cx <= chunkCoord(rect.maxX); cx++) {
    for (let cy = chunkCoord(rect.minY); cy <= chunkCoord(rect.maxY); cy++) {
      visit([chunkCenter(cx), chunkCenter(cy)], chunkRect(cx, cy));
    }
  }
}

export function addFlatArea(
  out: ChunkMeshes,
  layer: MeshLayer,
  area: FlatArea,
  z: number,
  tint: number,
): void {
  forEachChunk(area.rect, (center, cell) => {
    const [outer, ...holes] = area.rings.map((ring) => clipRing(ring, cell));
    if (!outer || outer.length < 3 || Math.abs(signedArea(outer)) < 0.01) return;
    const rings = [outer, ...holes.filter((hole) => hole.length > 2)];
    out.addFlat(center, layer, rings.flat(), triangulate(rings), z, tint);
  });
}

export function addGround(out: ChunkMeshes, zone: Rect, z: number, tint: number): void {
  forEachChunk(zone, (_, { minX, minY, maxX, maxY }) => {
    const corners: Point[] = [
      [minX, minY],
      [maxX, minY],
      [maxX, maxY],
      [minX, maxY],
    ];
    out.addFlatQuad('ground', corners, z, tint);
  });
}
