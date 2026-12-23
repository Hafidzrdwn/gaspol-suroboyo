import type { MapLandmark, MapManifest, MapPlace } from '../../src/world/mapFormat';
import type { Building } from './buildings';
import { distance, inRect, insideRings, lerpPoint, oriented, rectOf } from './geometry';
import type { RoadIndex } from './junctions';
import { centerOf, elementId, type OsmData, type OsmElement, ringsOf } from './osm';
import { type Point, project, type Rect } from './project';

export interface LandmarkEntry {
  id: string;
  name: string;
  area: string;
  /** Pola nama di OSM, tidak peka huruf besar. */
  match: string;
  /** Diisi pengguna untuk mengoreksi titik hasil pencarian. */
  lat?: number;
  lon?: number;
}

export interface PlaceEntry {
  id: string;
  kind: 'fuel' | 'repair';
  name: string;
  lat: number;
  lon: number;
  source: 'osm' | 'manual';
}

export interface StartEntry {
  road: string;
  lat: number;
  lon: number;
}

const START_SEARCH_M = 80;

function findElement(data: OsmData, entry: LandmarkEntry): OsmElement | undefined {
  const pattern = new RegExp(entry.match, 'i');
  const found = data.elements.filter((e) => !e.tags?.highway && pattern.test(e.tags?.name ?? ''));
  return found.find((e) => e.tags?.building) ?? found.find((e) => e.type !== 'node') ?? found[0];
}

export function resolveLandmarks(data: OsmData, entries: readonly LandmarkEntry[]) {
  const found: MapLandmark[] = [];
  const missing: string[] = [];
  const elementIds = new Set<string>();
  for (const entry of entries) {
    const element = findElement(data, entry);
    const fixed = entry.lat !== undefined && entry.lon !== undefined ? project(entry.lat, entry.lon) : null;
    const at = fixed ?? (element && centerOf(element));
    if (!at) {
      missing.push(entry.id);
      continue;
    }
    if (element) elementIds.add(elementId(element));
    const outlines = element ? ringsOf(element).outer.map((ring) => oriented(ring, true)) : [];
    found.push({
      id: entry.id,
      name: entry.name,
      x: at[0],
      y: at[1],
      outlines: outlines.map((ring) => ring.map(([x, y]) => [x, y])),
    });
  }
  return { found, missing, elementIds };
}

/** Tapak landmark dikosongkan karena diisi model khusus. */
export function isLandmarkFootprint(
  building: Building,
  { found, elementIds }: ReturnType<typeof resolveLandmarks>,
): boolean {
  if (elementIds.has(building.id)) return true;
  const { minX, minY, maxX, maxY } = rectOf(building.rings[0]!);
  const center: Point = [(minX + maxX) / 2, (minY + maxY) / 2];
  return found.some(({ outlines }) => outlines.some((ring) => insideRings(center, [ring])));
}

export const resolvePlaces = (entries: readonly PlaceEntry[], bounds: Rect): MapPlace[] =>
  entries.flatMap(({ id, kind, name, lat, lon }) => {
    const [x, y] = project(lat, lon);
    return inRect([x, y], bounds) ? [{ id, kind, name, x, y }] : [];
  });

/** Titik mulai di lajur kiri, menghadap arah jalan. */
export function resolveStart(entry: StartEntry, roads: RoadIndex, bounds: Rect): MapManifest['start'] {
  const wanted = project(entry.lat, entry.lon);
  if (!inRect(wanted, bounds)) return null;
  const segment = roads.nearest(wanted, START_SEARCH_M, (edge) => edge.name === entry.road);
  if (!segment) return null;
  const { a, b, edge } = segment;
  const length = distance(a, b);
  const along = ((wanted[0] - a[0]) * (b[0] - a[0]) + (wanted[1] - a[1]) * (b[1] - a[1])) / length ** 2;
  const [x, y] = lerpPoint(a, b, Math.min(1, Math.max(0, along)));
  const yaw = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const left = edge.width / 4;
  return { x: x - Math.sin(yaw) * left, y: y + Math.cos(yaw) * left, yaw };
}
