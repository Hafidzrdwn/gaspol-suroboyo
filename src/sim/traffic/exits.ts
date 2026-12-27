import { type Arc, type Exit, laneLeft } from './arc';
import { bendOf, createAxis, cutAxis, reversed } from './axis';
import type { Clusters, TrafficRoad } from './clusters';
import { type Side, type Turns, turnAngle, turnsOfLane, turnTo } from './laneRules';

/** Ruas di dalam persimpangan, searah laju. */
interface Hop {
  to: number;
  points: ArrayLike<number>;
}

type Way = ReadonlyArray<ArrayLike<number>>;

/** Simpul yang bisa dicapai lewat ruas di dalam persimpangan tanpa melawan arah. */
function reachInside(start: number, hops: ReadonlyMap<number, Hop[]>): Map<number, Way> {
  const ways = new Map<number, Way>([[start, []]]);
  for (const [node, way] of ways)
    for (const { to, points } of hops.get(node) ?? []) if (!ways.has(to)) ways.set(to, [...way, points]);
  return ways;
}

function hopsIn(roads: readonly TrafficRoad[], clusters: Clusters): Map<number, Hop[]> {
  const hops = new Map<number, Hop[]>();
  const add = (from: number, hop: Hop) => hops.set(from, [...(hops.get(from) ?? []), hop]);
  for (const road of roads) {
    if (!clusters.isInner(road)) continue;
    add(road.from, { to: road.to, points: road.points });
    if (!road.oneway) add(road.to, { to: road.from, points: reversed(road.points) });
  }
  return hops;
}

/** Berbelok dua kali di dalam simpang berarti memutar lewat median. Tidak ada yang melakukannya. */
const MOST_BEND_RAD = (165 * Math.PI) / 180;

const isDetour = (arc: Arc, to: Arc, via: Way) =>
  via.length > 0 && bendOf(axisAcross(arc, to, via)) > MOST_BEND_RAD;

/** Sumbu jalan dari garis henti sampai keluar dari persimpangan. */
export const axisAcross = (from: Arc, to: Arc, via: Way) =>
  createAxis([
    ...cutAxis(from.axis, from.end, from.axis.length),
    ...via.flatMap((points) => Array.from(points)),
    ...cutAxis(to.axis, 0, to.start),
  ]);

/** Hanya satu jalan yang disebut lurus: yang terbesar, lalu yang paling searah. Sisanya cabang. */
function sideOf(arc: Arc, to: Arc, straight: Arc | null): Side | null {
  const side = turnTo(arc.endYaw, to.startYaw);
  if (side !== 'straight' || !straight || straight === to) return side;
  return turnAngle(straight.startYaw, to.startYaw) > 0 ? 'left' : 'right';
}

function straightest(arc: Arc, options: readonly Arc[]): Arc | null {
  const bend = (to: Arc) => Math.abs(turnAngle(arc.endYaw, to.startYaw));
  const ahead = options.filter((to) => turnTo(arc.endYaw, to.startYaw) === 'straight');
  return ahead.toSorted((a, b) => b.road.rank - a.road.rank || bend(a) - bend(b))[0] ?? null;
}

/** Lajur asal yang menyambung lurus ke lajur tujuan, dengan pergeseran sekecil mungkin. */
function lanesAhead(arc: Arc, to: Arc): Pick<Exit, 'first' | 'last' | 'shift'> {
  const [more, fewer] = arc.lanes >= to.lanes ? [arc, to] : [to, arc];
  let [best, bestM] = [0, Number.POSITIVE_INFINITY];
  for (let skip = 0; skip <= more.lanes - fewer.lanes; skip++) {
    const ends = [0, fewer.lanes - 1].map((n) => Math.abs(laneLeft(more, n + skip) - laneLeft(fewer, n)));
    const offM = ends[0]! + ends[1]!;
    if (offM < bestM - 0.01) [best, bestM] = [skip, offM];
  }
  return arc.lanes >= to.lanes
    ? { first: best, last: best + to.lanes - 1, shift: -best }
    : { first: 0, last: arc.lanes - 1, shift: best };
}

function lanesTurning(arc: Arc, to: Arc, side: Side, all: Turns): Pick<Exit, 'first' | 'last' | 'shift'> {
  const allowed = Array.from({ length: arc.lanes }, (_, lane) => lane).filter(
    (lane) => turnsOfLane(lane, arc.lanes, all)[side],
  );
  const count = Math.max(1, Math.min(allowed.length, to.lanes));
  if (side === 'left') return { first: 0, last: count - 1, shift: 0 };
  return { first: arc.lanes - count, last: arc.lanes - 1, shift: to.lanes - arc.lanes };
}

/** Lajur tujuan untuk `lane`. Dari lajur yang salah, lajur terdekat yang boleh. */
export const laneAfter = ({ first, last, shift }: Exit, lane: number) =>
  Math.min(last, Math.max(first, lane)) + shift;

/** Mengisi `exits` tiap jalan dengan belokan yang sah menurut arah jalan. */
export function linkExits(arcs: readonly Arc[], roads: readonly TrafficRoad[], clusters: Clusters): void {
  const hops = hopsIn(roads, clusters);
  const leaving = new Map<number, Arc[]>();
  for (const arc of arcs) {
    leaving.set(arc.from, [...(leaving.get(arc.from) ?? []), arc]);
  }
  const arriving = new Set<Arc['junction']>();
  for (const arc of arcs) {
    arc.junction.isShared = arriving.has(arc.junction);
    arriving.add(arc.junction);
    const found: Array<{ to: Arc; via: Way }> = [];
    for (const [node, via] of reachInside(arc.to, hops))
      for (const to of leaving.get(node) ?? [])
        if (to.road !== arc.road && !isDetour(arc, to, via)) found.push({ to, via });
    const straight = straightest(
      arc,
      found.map(({ to }) => to),
    );
    const sided = found.flatMap(({ to, via }) => {
      const side = sideOf(arc, to, straight);
      return side ? [{ to, via, side }] : [];
    });
    const has = (side: Side) => sided.some((exit) => exit.side === side);
    const all: Turns = { left: has('left'), straight: has('straight'), right: has('right') };
    arc.exits = sided.map(({ to, via, side }) => ({
      to,
      via,
      side,
      ...(side === 'straight' ? lanesAhead(arc, to) : lanesTurning(arc, to, side, all)),
      curves: [],
    }));
  }
}
