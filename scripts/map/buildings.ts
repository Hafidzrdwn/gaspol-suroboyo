import { FLOOR_M } from '../../src/world/facades';
import {
  clipRing,
  hash01,
  inRect,
  insideRings,
  oriented,
  rectOf,
  segmentsCross,
  signedArea,
  simplifyRing,
} from './geometry';
import { RoadIndex, type RoadSegment } from './junctions';
import { KNOWN_BUILDINGS, type KnownLook } from './knownBuildings';
import { elementId, type OsmData, type OsmElement, ringsOf } from './osm';
import type { Point, Rect } from './project';
import type { RoadEdge, RoadGraph } from './roads';

export interface Building {
  id: string;
  /** Angka untuk variasi yang selalu sama. */
  seed: number;
  name: string;
  /** Cincin pertama tepi luar (berlawanan jarum jam), sisanya lubang. */
  rings: Point[][];
  area: number;
  height: number;
  /** Tingginya ditaksir dari luas, karena OSM tidak mencatatnya. */
  isGuessed: boolean;
  /** Hanya untuk gedung di `data/buildings.json`. */
  look?: KnownLook;
}

const SIMPLIFY_M = 0.3;
const MIN_AREA_M2 = 12;
const LARGE_AREA_M2 = 600;

function estimateFloors(area: number, random: number): number {
  if (area < 150) return 1 + Math.round(random);
  if (area < 600) return 2 + Math.round(random);
  return 3 + Math.floor(random * 4);
}

function readHeight(tags: Record<string, string>, area: number, seed: number): number {
  const height = Number.parseFloat(tags.height ?? '');
  const floors = Number.parseFloat(tags['building:levels'] ?? '');
  if (height > 0) return height;
  return FLOOR_M * (floors > 0 ? floors : estimateFloors(area, hash01(seed, 1)));
}

function toBuildings(element: OsmElement): Building[] {
  const { outer, inner } = ringsOf(element);
  return outer.flatMap((raw, i) => {
    const ring = oriented(simplifyRing(raw, SIMPLIFY_M), true);
    const area = Math.abs(signedArea(ring));
    if (ring.length < 3 || area < MIN_AREA_M2) return [];
    const holes = inner
      .filter((hole) => insideRings(hole[0]!, [raw]))
      .map((hole) => oriented(simplifyRing(hole, SIMPLIFY_M), false))
      .filter((hole) => hole.length > 2);
    const tags = element.tags ?? {};
    const seed = element.id + i;
    const known = KNOWN_BUILDINGS.get(elementId(element));
    const height = known ? known.floors * FLOOR_M : readHeight(tags, area, seed);
    const isGuessed = !known && !tags.height && !tags['building:levels'];
    const building = { id: elementId(element), seed, name: tags.name ?? '', rings: [ring, ...holes] };
    return [{ ...building, isGuessed, area, height, ...(known && { look: known.look }) }];
  });
}

export function parseBuildings(data: OsmData, zone: Rect): Building[] {
  const tagged = data.elements.filter((e) => e.tags?.building && e.tags.building !== 'roof');
  const parts = new Set(
    tagged.flatMap((e) => (e.type === 'relation' ? e.members.map((m) => `${m.type}/${m.ref}`) : [])),
  );
  return tagged
    .filter((element) => !parts.has(elementId(element)))
    .flatMap(toBuildings)
    .flatMap((building) => {
      const at = KNOWN_BUILDINGS.get(building.id)?.at;
      if (at) return inRect(at, zone) ? [{ ...building, rings: [clipRing(building.rings[0]!, zone)] }] : [];
      const { minX, minY, maxX, maxY } = rectOf(building.rings[0]!);
      return inRect([(minX + maxX) / 2, (minY + maxY) / 2], zone) ? [building] : [];
    });
}

/** Jalan terbuka yang garis tengahnya melewati tapak gedung. */
function crossingEdges({ rings }: Building, roads: RoadIndex): RoadEdge[] {
  const crosses = ({ a, b, edge }: RoadSegment) =>
    !edge.covered &&
    (insideRings(a, rings) ||
      insideRings(b, rings) ||
      rings.some((ring) => ring.some((p, i) => segmentsCross(a, b, p, ring[(i + 1) % ring.length]!))));
  return [...roads.near(rings[0]!)].filter(crosses).map(({ edge }) => edge);
}

/** Membuang jalan servis yang menembus gedung besar, misalnya akses parkir dan drop-off. */
export function withoutIndoorService(graph: RoadGraph, buildings: readonly Building[]): RoadGraph {
  const roads = new RoadIndex(graph);
  const indoor = new Set(
    buildings
      .filter(({ area }) => area > LARGE_AREA_M2)
      .flatMap((building) => crossingEdges(building, roads))
      .filter(({ cls }) => cls === 'service'),
  );
  const edges = graph.edges.filter((edge) => !indoor.has(edge));
  const used = new Set(edges.flatMap(({ from, to }) => [from, to]));
  return { edges, nodes: new Map([...graph.nodes].filter(([id]) => used.has(id))) };
}

export const blocksRoad = (building: Building, roads: RoadIndex) => crossingEdges(building, roads).length > 0;
