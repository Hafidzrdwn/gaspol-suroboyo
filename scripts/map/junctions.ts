import { axisGap, distance, distanceToSegment, rectOf } from './geometry';
import type { Point } from './project';
import type { RoadEdge, RoadGraph } from './roads';
import { SpatialIndex } from './spatialIndex';

export interface Junction {
  at: Point;
  edges: RoadEdge[];
}

export function junctionsOf(graph: RoadGraph): Map<number, Junction> {
  const junctions = new Map([...graph.nodes].map(([id, at]) => [id, { at, edges: [] as RoadEdge[] }]));
  for (const edge of graph.edges) {
    junctions.get(edge.from)?.edges.push(edge);
    junctions.get(edge.to)?.edges.push(edge);
  }
  return junctions;
}

export const edgeLength = ({ points }: RoadEdge) =>
  points.slice(1).reduce((sum, p, i) => sum + distance(points[i]!, p), 0);

/** Bagian panjang jalan yang tersambung ke kelompok jalan terbesar. */
export function mainGraphShare(graph: RoadGraph): number {
  const junctions = junctionsOf(graph);
  const seen = new Set<number>();
  const groups: number[] = [];
  for (const start of junctions.keys()) {
    if (seen.has(start)) continue;
    seen.add(start);
    const queue = [start];
    let length = 0;
    for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
      for (const edge of junctions.get(id)!.edges) {
        length += edgeLength(edge) / 2;
        const next = edge.from === id ? edge.to : edge.from;
        if (!seen.has(next)) queue.push(next);
        seen.add(next);
      }
    }
    groups.push(length);
  }
  const total = groups.reduce((sum, length) => sum + length, 0);
  return total === 0 ? 0 : Math.max(...groups) / total;
}

/** Setengah lebar jalan terlebar. */
const CROSS_SEARCH_M = 12;
/** Di bawah sudut ini dua jalan dianggap menyatu, bukan melintang. */
const CROSSING_RAD = (25 * Math.PI) / 180;

export interface RoadSegment {
  a: Point;
  b: Point;
  edge: RoadEdge;
}

export class RoadIndex {
  private readonly index = new SpatialIndex<RoadSegment>();

  constructor({ edges }: RoadGraph) {
    for (const edge of edges) {
      edge.points.slice(1).forEach((b, i) => {
        const a = edge.points[i]!;
        this.index.add(rectOf([a, b]), { a, b, edge });
      });
    }
  }

  near(points: readonly Point[], margin = 0): Set<RoadSegment> {
    return this.index.near(rectOf(points, margin));
  }

  /** Jarak ke tepi aspal terdekat dalam radius cari. Negatif berarti di atas aspal. */
  clearance(p: Point, radius = 20): number {
    let best = Infinity;
    for (const { a, b, edge } of this.near([p], radius)) {
      best = Math.min(best, distanceToSegment(p, a, b) - edge.width / 2);
    }
    return best;
  }

  /** Benar kalau titik berada di aspal jalan lain yang melintang dan diterima `accept`. */
  crosses(
    p: Point,
    heading: number,
    own: RoadEdge,
    accept: (edge: RoadEdge) => boolean = () => true,
  ): boolean {
    for (const { a, b, edge } of this.near([p], CROSS_SEARCH_M)) {
      if (edge === own || distanceToSegment(p, a, b) > edge.width / 2 || !accept(edge)) continue;
      if (axisGap(Math.atan2(b[1] - a[1], b[0] - a[0]), heading) > CROSSING_RAD) return true;
    }
    return false;
  }

  /** Benar kalau titik lebih dari `margin` meter di dalam aspal, tanpa menghitung lengkung di ujung ruas. */
  isInside(p: Point, margin: number, accept: (edge: RoadEdge) => boolean): boolean {
    for (const { a, b, edge } of this.near([p], CROSS_SEARCH_M)) {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const length = Math.hypot(dx, dy) || 1;
      const ahead = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length;
      const aside = Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / length;
      if (ahead > 0 && ahead < length && aside < edge.width / 2 - margin && accept(edge)) return true;
    }
    return false;
  }

  nearest(p: Point, radius: number, accept: (edge: RoadEdge) => boolean = () => true): RoadSegment | null {
    let best: RoadSegment | null = null;
    let bestDistance = radius;
    for (const segment of this.near([p], radius)) {
      const d = distanceToSegment(p, segment.a, segment.b);
      if (d < bestDistance && accept(segment.edge)) [best, bestDistance] = [segment, d];
    }
    return best;
  }
}
