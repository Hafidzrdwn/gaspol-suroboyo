import { hasSidewalk, RED_BOX_ORDER, SIDEWALK_M, walkwayM } from '../../src/world/roadTraits';
import { distanceToSegment, segmentsCross } from './geometry';
import type { RoadIndex, RoadSegment } from './junctions';
import { rankOf } from './roadSurface';
import type { RoadEdge, RoadGraph } from './roads';

const reachOf = ({ width, cls, name }: RoadEdge) => width / 2 + (hasSidewalk(cls) ? walkwayM(name) : 0);

function isOverlapping(s: RoadSegment, t: RoadSegment): boolean {
  const reach = reachOf(s.edge) + reachOf(t.edge);
  return (
    segmentsCross(s.a, s.b, t.a, t.b) ||
    [distanceToSegment(s.a, t.a, t.b), distanceToSegment(s.b, t.a, t.b)].some((gap) => gap < reach) ||
    [distanceToSegment(t.a, s.a, s.b), distanceToSegment(t.b, s.a, s.b)].some((gap) => gap < reach)
  );
}

/** Jalan setingkat yang permukaan atau trotoarnya bertumpuk dengan `edge`. */
function rivalsOf(edge: RoadEdge, roads: RoadIndex): Set<RoadEdge> {
  const rivals = new Set<RoadEdge>();
  edge.points.slice(1).forEach((b, i) => {
    const own = { a: edge.points[i]!, b, edge };
    for (const other of roads.near([own.a, b], 2 * reachOf(edge) + SIDEWALK_M)) {
      const isRival = other.edge !== edge && rankOf(other.edge) === rankOf(edge);
      if (isRival && !rivals.has(other.edge) && isOverlapping(own, other)) rivals.add(other.edge);
    }
  });
  return rivals;
}

export interface RoadOrder {
  /** Urutan di antara jalan setingkat, mulai dari 1. Dua jalan yang bertumpuk tidak pernah sama. */
  among: number;
  /** Tepat di bawah semua jalan setingkat, untuk cakram persimpangan. */
  under: number;
  /** Urutan di antara semua jalan. Yang lebih besar digambar di atas. */
  over: number;
}

/** Tanpa urutan yang pasti, dua permukaan setinggi akan berebut piksel dan berkedip. */
export function orderRoads({ edges }: RoadGraph, roads: RoadIndex): Map<RoadEdge, RoadOrder> {
  const orders = new Map<RoadEdge, RoadOrder>();
  let base = 1;
  for (const rank of [...new Set(edges.map(rankOf))].sort((a, b) => a - b)) {
    const among = new Map<RoadEdge, number>();
    for (const edge of edges.filter((road) => rankOf(road) === rank)) {
      const taken = new Set([...rivalsOf(edge, roads)].map((rival) => among.get(rival)));
      let free = 1;
      while (taken.has(free)) free++;
      among.set(edge, free);
      orders.set(edge, { among: free, under: base, over: base + free });
    }
    base += Math.max(...among.values()) + 1;
  }
  if (base > RED_BOX_ORDER) throw new Error(`Urutan jalan ${base} melewati batas ${RED_BOX_ORDER}`);
  return orders;
}
