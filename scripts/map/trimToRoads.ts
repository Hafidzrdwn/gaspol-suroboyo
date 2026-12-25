import type { Building } from './buildings';
import { distance, distanceToSegment, lerpPoint, signedArea, simplifyRing } from './geometry';
import type { RoadIndex, RoadSegment } from './junctions';
import type { Point } from './project';

/** Celah antara dinding dan aspal. */
const WALL_GAP_M = 0.15;
const SAMPLE_M = 1;
const SEARCH_M = 12;
const SMOOTH_M = 0.2;
/** Mundur dari satu jalan bisa masuk ke jalan lain di sudut persimpangan. */
const MAX_PUSHES = 4;
const MIN_AREA_M2 = 12;

/** Jalan yang aspalnya paling dalam diduduki titik ini. */
function deepestRoad(p: Point, roads: RoadIndex): { segment: RoadSegment; depth: number } | null {
  let found: { segment: RoadSegment; depth: number } | null = null;
  for (const segment of roads.near([p], SEARCH_M)) {
    if (segment.edge.covered) continue;
    const depth = segment.edge.width / 2 + WALL_GAP_M - distanceToSegment(p, segment.a, segment.b);
    if (depth > (found?.depth ?? 0.01)) found = { segment, depth };
  }
  return found;
}

function pushedOut(start: Point, roads: RoadIndex): Point {
  let p = start;
  for (let n = 0; n < MAX_PUSHES; n++) {
    const hit = deepestRoad(p, roads);
    if (!hit) return p;
    const { a, b } = hit.segment;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const share = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1);
    const center = lerpPoint(a, b, Math.min(1, Math.max(0, share)));
    const reach = distance(center, p);
    if (reach < 0.01) return p;
    p = lerpPoint(center, p, (reach + hit.depth) / reach);
  }
  return p;
}

function trimRing(ring: readonly Point[], roads: RoadIndex): Point[] {
  let isMoved = false;
  const points = ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const steps = Math.max(1, Math.ceil(distance(a, b) / SAMPLE_M));
    return Array.from({ length: steps }, (_, n) => {
      const p = lerpPoint(a, b, n / steps);
      const moved = pushedOut(p, roads);
      if (moved !== p) isMoved = true;
      return moved;
    });
  });
  return isMoved ? simplifyRing(points, SMOOTH_M) : [...ring];
}

/** Memundurkan dinding yang menjorok ke aspal. Garis tapak OSM sering meleset beberapa meter. */
export function trimToRoads(building: Building, roads: RoadIndex): Building[] {
  const [outer, ...holes] = building.rings;
  const trimmed = trimRing(outer!, roads);
  const area = Math.abs(signedArea(trimmed));
  if (trimmed.length < 3 || area < MIN_AREA_M2) return [];
  return [{ ...building, area, rings: [trimmed, ...holes] }];
}
