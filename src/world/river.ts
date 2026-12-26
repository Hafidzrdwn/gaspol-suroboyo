import type { Basin } from '../sim/basin';
import { type Segment, SegmentGrid } from '../sim/collide';

/** x dan y berselang-seling. */
type Ring = ArrayLike<number>;

const ROW_M = 8;
/** Dua petak yang bersambung sama-sama berhenti di garis batasnya. Di sana airnya terus. */
const ACROSS_M = 0.3;

const edgesOf = (ring: Ring): Segment[] =>
  Array.from({ length: ring.length / 2 }, (_, i) => {
    const next = ((i + 1) % (ring.length / 2)) * 2;
    return { ax: ring[i * 2]!, ay: ring[i * 2 + 1]!, bx: ring[next]!, by: ring[next + 1]! };
  });

/** Menjawab apakah satu titik ada di dalam kumpulan cincin, termasuk yang berlubang. */
class RingArea {
  /** Ruas yang melintasi tiap baris setinggi `ROW_M`. */
  private readonly rows = new Map<number, Segment[]>();

  constructor(edges: readonly Segment[]) {
    for (const edge of edges) {
      const last = Math.floor(Math.max(edge.ay, edge.by) / ROW_M);
      for (let row = Math.floor(Math.min(edge.ay, edge.by) / ROW_M); row <= last; row++) {
        const list = this.rows.get(row);
        if (list) list.push(edge);
        else this.rows.set(row, [edge]);
      }
    }
  }

  has(x: number, y: number): boolean {
    let isInside = false;
    for (const { ax, ay, bx, by } of this.rows.get(Math.floor(y / ROW_M)) ?? [])
      if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) isInside = !isInside;
    return isInside;
  }
}

/** Kalimas dari cincin tepinya dan lantai jembatannya. */
export function readRiver(water: readonly Ring[], decks: readonly Ring[]): Basin {
  const edges = water.flatMap(edgesOf);
  const area = new RingArea(edges);
  const covers = decks.map((ring) => new RingArea(edgesOf(ring)));
  const isBank = ({ ax, ay, bx, by }: Segment) => {
    const across = ACROSS_M / (Math.hypot(bx - ax, by - ay) || 1);
    return !area.has((ax + bx) / 2 + (by - ay) * across, (ay + by) / 2 - (bx - ax) * across);
  };
  return {
    holds: (x, y) => area.has(x, y),
    hasDeck: (x, y) => covers.some((cover) => cover.has(x, y)),
    banks: new SegmentGrid(edges.filter(isBank)),
  };
}
