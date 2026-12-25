import { hasSidewalk, LATERAL_ZERO, packTraits, SIDEWALK_M } from '../../src/world/roadTraits';
import type { ChunkMeshes } from './chunkMeshes';
import { triangulate } from './geometry';
import { edgeLength, type Junction, junctionsOf } from './junctions';
import { LEVEL_M, TINT } from './palette';
import type { Point } from './project';
import { offsetLine, type Station, stationsOf } from './roadLine';
import { fadesAt, RED_BOX_RANK, rankOf, SURFACE_TINT, toneOf } from './roadSurface';
import type { RoadEdge, RoadGraph } from './roads';

const MAX_PIECE_M = 64;
const DISC_SEGMENTS = 14;
/** Panjang peralihan ciri jalan sebelum persimpangan setara. */
const FADE_M = 10;
/** Jarak sepanjang jalan diulang dari nol, supaya sentimeternya muat di Uint16. */
const ALONG_WRAP_M = 480;
const CM_PER_M = 100;

/** `lateral` dan `along` dalam meter. */
export const wayAt = (lateral: number, along: number, traits: number, rank: number) => [
  LATERAL_ZERO + Math.round(lateral * CM_PER_M),
  Math.round(along * CM_PER_M),
  traits,
  Math.round(rank * 2),
];
export const wrapStart = (along: number) => Math.floor(Math.max(0, along) / ALONG_WRAP_M) * ALONG_WRAP_M;

interface Ribbon {
  layer: 'road' | 'sidewalk';
  tint: number;
  z: number;
  /** Tepi kanan dan kiri dari sumbu, dalam meter. */
  sides: readonly [right: number, left: number];
  rank: number;
  traitsAt(along: number): number;
}

function addRibbon(out: ChunkMeshes, stations: readonly Station[], ribbon: Ribbon): void {
  const { layer, tint, z, sides, rank, traitsAt } = ribbon;
  const [right, left] = sides.map((side) =>
    offsetLine(
      stations.map(({ at }) => at),
      side,
    ),
  ) as [Point[], Point[]];
  for (let i = 1; i < stations.length; i++) {
    const [a, b] = [stations[i - 1]!, stations[i]!];
    const start = wrapStart(a.along);
    const way = [a, b, b, a].flatMap(({ along }, corner) =>
      wayAt(sides[corner < 2 ? 0 : 1], along - start, traitsAt(along), rank),
    );
    out.addFlatQuad(layer, [right[i - 1]!, right[i]!, left[i]!, left[i - 1]!], z, tint, way);
  }
}

function addRoad(out: ChunkMeshes, edge: RoadEdge, junctions: Map<number, Junction>): void {
  const length = edgeLength(edge);
  const [fadeFrom, fadeTo] = [edge.from, edge.to].map((id) => fadesAt(edge, id, junctions.get(id)!));
  const hold = (along: number) =>
    Math.min(1, fadeFrom ? along / FADE_M : 1, fadeTo ? (length - along) / FADE_M : 1);
  const stations = stationsOf(edge.points, [FADE_M, length - FADE_M], MAX_PIECE_M);
  const half = edge.width / 2;
  const tone = toneOf(edge);
  addRibbon(out, stations, {
    layer: 'road',
    tint: SURFACE_TINT[edge.surface],
    z: LEVEL_M.road,
    sides: [-half, half],
    rank: rankOf(edge),
    traitsAt: (along) =>
      packTraits({ widthM: edge.width, lanes: edge.lanes, tone, hold: Math.max(0, hold(along)) }),
  });
  if (!hasSidewalk(edge.cls)) return;
  addRibbon(out, stations, {
    layer: 'sidewalk',
    tint: TINT.sidewalk,
    z: LEVEL_M.sidewalk,
    sides: [-half - SIDEWALK_M, half + SIDEWALK_M],
    rank: 0,
    traitsAt: () => 0,
  });
}

/** Kotak tunggu motor berwarna merah di belakang garis henti. */
export function addRedBox(
  out: ChunkMeshes,
  edge: RoadEdge,
  [from, to]: readonly [from: number, to: number],
  sides: readonly [right: number, left: number],
): void {
  const stations = stationsOf(edge.points, [from, to], MAX_PIECE_M).filter(
    ({ along }) => along >= from && along <= to,
  );
  const traits = packTraits({ widthM: edge.width, lanes: edge.lanes, tone: 0, hold: 1 });
  const base = { layer: 'road', tint: TINT.redAsphalt, z: LEVEL_M.redBox, rank: RED_BOX_RANK } as const;
  addRibbon(out, stations, { ...base, sides, traitsAt: () => traits });
}

function addDisc(
  out: ChunkMeshes,
  layer: 'road' | 'sidewalk',
  at: Point,
  radius: number,
  tint: number,
): void {
  const offsets = Array.from({ length: DISC_SEGMENTS }, (_, i): Point => {
    const angle = (i / DISC_SEGMENTS) * 2 * Math.PI;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  });
  const rim = offsets.map(([x, y]): Point => [at[0] + x, at[1] + y]);
  const way = offsets.flatMap(([x, y]) => wayAt(x, y + radius, 0, 0));
  out.addFlat(at, layer, rim, triangulate([rim]), LEVEL_M[layer], tint, way);
}

function addJunction(out: ChunkMeshes, { at, edges }: Junction): void {
  const top = edges.reduce((best, edge) => (rankOf(edge) > rankOf(best) ? edge : best));
  addDisc(out, 'road', at, Math.max(...edges.map((edge) => edge.width / 2)), SURFACE_TINT[top.surface]);
  const walked = edges.filter(({ cls }) => hasSidewalk(cls));
  if (walked.length === 0) return;
  const radius = Math.max(...walked.map((edge) => edge.width / 2)) + SIDEWALK_M;
  addDisc(out, 'sidewalk', at, radius, TINT.sidewalk);
}

export function addRoads(out: ChunkMeshes, graph: RoadGraph): void {
  const junctions = junctionsOf(graph);
  for (const edge of graph.edges) addRoad(out, edge, junctions);
  for (const junction of junctions.values()) addJunction(out, junction);
}
