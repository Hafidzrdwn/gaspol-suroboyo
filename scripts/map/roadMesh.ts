import type { RoadClass } from '../../src/world/mapFormat';
import type { ChunkMeshes } from './chunkMeshes';
import { distance, lerpPoint, triangulate } from './geometry';
import { edgeLength, type Junction, junctionsOf } from './junctions';
import { LEVEL_M, TINT } from './palette';
import type { Point } from './project';
import type { RoadEdge, RoadGraph } from './roads';

const SIDEWALK_M = 2;
const MAX_PIECE_M = 64;
const DISC_SEGMENTS = 14;
const MITER_LIMIT = 2;
const DASH_M = 3;
const DASH_GAP_M = 5;
const LINE_WIDTH_M = 0.14;
const JUNCTION_SETBACK_M = 10;
const MARKED: ReadonlySet<RoadClass> = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);

export const hasSidewalk = (edge: RoadEdge) => edge.cls !== 'service' && edge.cls !== 'living_street';

function splitLongPieces(points: readonly Point[]): Point[] {
  return points.flatMap((p, i) => {
    const previous = points[i - 1];
    if (!previous) return [p];
    const pieces = Math.ceil(distance(previous, p) / MAX_PIECE_M) || 1;
    return Array.from({ length: pieces }, (_, n) => lerpPoint(previous, p, (n + 1) / pieces));
  });
}

/** Arah samping kiri tiap titik, dipanjangkan di tikungan supaya lebar pita tetap. */
function sideVectors(points: readonly Point[]): Point[] {
  const normals = points.slice(1).map((b, i): Point => {
    const a = points[i]!;
    const length = distance(a, b) || 1;
    return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
  });
  return points.map((_, i) => {
    const before = normals[i - 1] ?? normals[i]!;
    const after = normals[i] ?? before;
    const sum: Point = [before[0] + after[0], before[1] + after[1]];
    const length = Math.hypot(...sum) || 1;
    const cosHalf = (sum[0] * after[0] + sum[1] * after[1]) / length;
    const stretch = Math.min(MITER_LIMIT, 1 / Math.max(cosHalf, 0.01)) / length;
    return [sum[0] * stretch, sum[1] * stretch];
  });
}

/** Garis sejajar sumbu jalan. Offset positif ada di kiri arah jalan. */
export function offsetLine(points: readonly Point[], offset: number): Point[] {
  const sides = sideVectors(points);
  return points.map(([x, y], i) => [x + sides[i]![0] * offset, y + sides[i]![1] * offset]);
}

function addRibbon(
  out: ChunkMeshes,
  layer: 'road' | 'sidewalk',
  source: readonly Point[],
  half: number,
): void {
  const points = splitLongPieces(source);
  const left = offsetLine(points, half);
  const right = offsetLine(points, -half);
  const tint = layer === 'road' ? TINT.asphalt : TINT.sidewalk;
  for (let i = 1; i < points.length; i++) {
    out.addFlatQuad(layer, [right[i - 1]!, right[i]!, left[i]!, left[i - 1]!], LEVEL_M[layer], tint);
  }
}

function addDisc(out: ChunkMeshes, layer: 'road' | 'sidewalk', [x, y]: Point, radius: number): void {
  const rim = Array.from({ length: DISC_SEGMENTS }, (_, i): Point => {
    const angle = (i / DISC_SEGMENTS) * 2 * Math.PI;
    return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
  });
  const tint = layer === 'road' ? TINT.asphalt : TINT.sidewalk;
  out.addFlat([x, y], layer, rim, triangulate([rim]), LEVEL_M[layer], tint);
}

function addJunction(out: ChunkMeshes, { at, edges }: Junction): void {
  addDisc(out, 'road', at, Math.max(...edges.map((edge) => edge.width / 2)));
  const walked = edges.filter(hasSidewalk);
  if (walked.length > 0) {
    addDisc(out, 'sidewalk', at, Math.max(...walked.map((edge) => edge.width / 2)) + SIDEWALK_M);
  }
}

/** Potongan garis dari jarak `from` sampai `to` di sepanjang jalan. */
function sliceLine(points: readonly Point[], from: number, to: number): Point[] {
  const out: Point[] = [];
  let walked = 0;
  points.slice(1).forEach((b, i) => {
    const a = points[i]!;
    const length = distance(a, b);
    const start = Math.max(from - walked, 0);
    const end = Math.min(to - walked, length);
    if (start < end) {
      if (out.length === 0) out.push(lerpPoint(a, b, start / length));
      out.push(lerpPoint(a, b, end / length));
    }
    walked += length;
  });
  return out;
}

function addMarkings(out: ChunkMeshes, edge: RoadEdge, junctions: Map<number, Junction>): void {
  if (!MARKED.has(edge.cls) || edge.lanes < 2) return;
  const setback = (id: number) => (junctions.get(id)!.edges.length > 2 ? JUNCTION_SETBACK_M : 0);
  const end = edgeLength(edge) - setback(edge.to);
  const lane = edge.width / edge.lanes;
  for (let n = 1; n < edge.lanes; n++) {
    const line = offsetLine(edge.points, n * lane - edge.width / 2);
    for (let at = setback(edge.from); at + DASH_M <= end; at += DASH_M + DASH_GAP_M) {
      const dash = sliceLine(line, at, at + DASH_M);
      if (dash.length < 2) continue;
      const left = offsetLine(dash, LINE_WIDTH_M / 2);
      const right = offsetLine(dash, -LINE_WIDTH_M / 2);
      for (let i = 1; i < dash.length; i++) {
        const corners = [right[i - 1]!, right[i]!, left[i]!, left[i - 1]!];
        out.addFlatQuad('marking', corners, LEVEL_M.marking, TINT.marking);
      }
    }
  }
}

export function addRoads(out: ChunkMeshes, graph: RoadGraph): void {
  const junctions = junctionsOf(graph);
  for (const edge of graph.edges) {
    addRibbon(out, 'road', edge.points, edge.width / 2);
    if (hasSidewalk(edge)) addRibbon(out, 'sidewalk', edge.points, edge.width / 2 + SIDEWALK_M);
    addMarkings(out, edge, junctions);
  }
  for (const junction of junctions.values()) addJunction(out, junction);
}
