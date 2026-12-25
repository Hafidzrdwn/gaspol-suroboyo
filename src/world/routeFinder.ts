import { type Road, type RoadHit, RoadIndex } from './roadIndex';

export interface RouteEnd {
  road: Road;
  /** Jarak dari awal jalan, dalam meter. */
  along: number;
}

export interface Route {
  /** x, y berselang-seling dari awal sampai tujuan. */
  points: number[];
  lengthM: number;
}

interface Step {
  road: Road;
  to: number;
  fromAlong: number;
  toAlong: number;
  cost: number;
}

interface Visit {
  cost: number;
  step: Step;
  /** `null` berarti langkah pertama dari titik awal. */
  previous: number | null;
}

/** Gang dan jalan servis dihindari kalau ada jalan besar yang tidak jauh memutar. */
const DETOUR: Partial<Record<Road['cls'], number>> = { service: 1.8, living_street: 1.6, residential: 1.2 };

function lengthOf({ points }: Road): number {
  let length = 0;
  for (let i = 2; i < points.length; i += 2)
    length += Math.hypot(points[i]! - points[i - 2]!, points[i + 1]! - points[i - 1]!);
  return length;
}

function stepOn(road: Road, to: number, fromAlong: number, toAlong: number): Step {
  return { road, to, fromAlong, toAlong, cost: Math.abs(toAlong - fromAlong) * (DETOUR[road.cls] ?? 1) };
}

/** Potongan garis jalan di antara dua jarak, mengikuti arah tempuh. */
function trace({ road: { points }, fromAlong, toAlong }: Step): number[] {
  const [low, high] = [Math.min(fromAlong, toAlong), Math.max(fromAlong, toAlong)];
  const cut: Array<[number, number]> = [];
  let start = 0;
  for (let i = 2; i < points.length; i += 2) {
    const [ax, ay, bx, by] = [points[i - 2]!, points[i - 1]!, points[i]!, points[i + 1]!];
    const length = Math.hypot(bx - ax, by - ay);
    const at = (along: number): [number, number] => {
      const t = length > 0 ? (along - start) / length : 0;
      return [ax + (bx - ax) * t, ay + (by - ay) * t];
    };
    if (start + length >= low && start <= high) {
      if (cut.length === 0) cut.push(at(Math.max(low, start)));
      cut.push(at(Math.min(high, start + length)));
    }
    start += length;
  }
  return (fromAlong > toAlong ? cut.reverse() : cut).flat();
}

export interface MapBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const BORDER_SLACK_M = 1;

/** Jalan yang seluruhnya di dalam batas peta. Sisanya terpotong pagar, jadi buntu. */
export const openRoads = (roads: readonly Road[], areas: readonly MapBounds[]): Road[] =>
  roads.filter(({ points }) => {
    const isInside = (x: number, y: number) =>
      areas.some(
        ({ minX, minY, maxX, maxY }) => Math.min(x - minX, maxX - x, y - minY, maxY - y) > -BORDER_SLACK_M,
      );
    for (let i = 0; i < points.length; i += 2) if (!isInside(points[i]!, points[i + 1]!)) return false;
    return true;
  });

type Links = Map<number, Step[]>;

function link(links: Links, node: number, step: Step): void {
  const steps = links.get(node);
  if (steps) steps.push(step);
  else links.set(node, [step]);
}

function reach(links: Links, seed: number): Set<number> {
  const seen = new Set([seed]);
  for (const node of seen) for (const { to } of links.get(node) ?? []) seen.add(to);
  return seen;
}

/** Jaringan jalan yang bisa dirutekan, menghormati satu arah. */
export class RoadNetwork {
  private readonly links: Links = new Map();
  private readonly index: RoadIndex;

  /** Hanya jalan yang bisa dicapai dari `seed` dan bisa kembali ke sana, jadi rute selalu ada. */
  constructor(roads: readonly Road[], seed: number) {
    const back: Links = new Map();
    for (const road of roads) {
      const length = lengthOf(road);
      link(this.links, road.from, stepOn(road, road.to, 0, length));
      link(back, road.to, stepOn(road, road.from, length, 0));
      if (road.oneway) continue;
      link(this.links, road.to, stepOn(road, road.from, length, 0));
      link(back, road.from, stepOn(road, road.to, 0, length));
    }
    const [ahead, behind] = [reach(this.links, seed), reach(back, seed)];
    const isLinked = (node: number) => ahead.has(node) && behind.has(node);
    this.index = new RoadIndex(roads.filter(({ from, to }) => isLinked(from) && isLinked(to)));
  }

  /** Jalan terdekat yang tersambung ke jaringan. */
  hitNear(x: number, y: number): RoadHit | null {
    return this.index.nearest(x, y);
  }

  nearest(x: number, y: number): RouteEnd | null {
    const hit = this.hitNear(x, y);
    return hit && { road: hit.road, along: hit.along };
  }

  /** A* dari satu titik di jalan ke titik lain. */
  route(from: RouteEnd, to: RouteEnd): Route | null {
    const isSameRoad = from.road === to.road;
    if (isSameRoad && (!from.road.oneway || to.along >= from.along))
      return join([stepOn(from.road, 0, from.along, to.along)]);
    const arrivals = new Map([[to.road.from, stepOn(to.road, 0, 0, to.along)]]);
    if (!to.road.oneway) arrivals.set(to.road.to, stepOn(to.road, 0, lengthOf(to.road), to.along));
    const visits = new Map<number, Visit>();
    const last = this.search(from, to, arrivals, visits);
    if (last === null) return null;
    const steps = [arrivals.get(last)!];
    for (let node: number | null = last; node !== null; ) {
      const visit: Visit = visits.get(node)!;
      steps.unshift(visit.step);
      node = visit.previous;
    }
    return join(steps);
  }

  /** Mengembalikan simpul terakhir sebelum jalan tujuan. */
  private search(
    from: RouteEnd,
    to: RouteEnd,
    arrivals: ReadonlyMap<number, Step>,
    visits: Map<number, Visit>,
  ): number | null {
    const [goalX, goalY] = trace(stepOn(to.road, 0, to.along, to.along)) as [number, number];
    const open = new Map<number, number>();
    const offer = (step: Step, previous: number | null, before: number) => {
      const cost = before + step.cost;
      if (cost >= (visits.get(step.to)?.cost ?? Number.POSITIVE_INFINITY)) return;
      visits.set(step.to, { cost, step, previous });
      const { points } = step.road;
      const end = step.toAlong > step.fromAlong ? points.length - 2 : 0;
      open.set(step.to, cost + Math.hypot(points[end]! - goalX, points[end + 1]! - goalY));
    };
    offer(stepOn(from.road, from.road.to, from.along, lengthOf(from.road)), null, 0);
    if (!from.road.oneway) offer(stepOn(from.road, from.road.from, from.along, 0), null, 0);
    let best: number | null = null;
    let bestCost = Number.POSITIVE_INFINITY;
    while (open.size > 0) {
      const [node, estimate] = [...open].reduce((a, b) => (b[1] < a[1] ? b : a));
      if (estimate >= bestCost) break;
      open.delete(node);
      const { cost } = visits.get(node)!;
      const total = cost + (arrivals.get(node)?.cost ?? Number.POSITIVE_INFINITY);
      if (total < bestCost) [best, bestCost] = [node, total];
      for (const step of this.links.get(node) ?? []) offer(step, node, cost);
    }
    return best;
  }
}

const join = (steps: readonly Step[]): Route => ({
  points: steps.flatMap(trace),
  lengthM: steps.reduce((sum, { fromAlong, toAlong }) => sum + Math.abs(toAlong - fromAlong), 0),
});
