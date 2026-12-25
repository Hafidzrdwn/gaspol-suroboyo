import type { RoadClass } from '../../src/world/mapFormat';
import { axisGap, distance, lerpPoint } from './geometry';
import { edgeLength } from './junctions';
import type { Point } from './project';
import type { RoadEdge, RoadGraph } from './roads';

const APPROACH_CLASSES: ReadonlySet<RoadClass> = new Set(['trunk', 'primary', 'secondary', 'tertiary']);
const BIG_CLASSES: ReadonlySet<RoadClass> = new Set(['trunk', 'primary', 'secondary']);
const INNER_EDGE_M = 25;
const MAX_CLUSTER_M = 55;
const MAPPED_SIGNAL_REACH_M = 30;
const MIN_BIG_ROADS = 3;
const SAME_AXIS_RAD = (35 * Math.PI) / 180;
const HEADING_OVER_M = 8;
const STRAIGHT_RAD = (40 * Math.PI) / 180;
const U_TURN_RAD = (150 * Math.PI) / 180;

/** Satu jalan yang masuk ke persimpangan. `heading` adalah arah laju saat masuk. */
export interface Approach {
  edge: RoadEdge;
  atEnd: boolean;
  heading: number;
  phase: number;
  turns: Turns;
}

export interface Turns {
  left: boolean;
  straight: boolean;
  right: boolean;
}

export interface Crossing {
  nodes: Point[];
  approaches: Approach[];
  phases: number;
  /** Jalan pendek di dalam persimpangan. */
  inner: RoadEdge[];
  exits: Exit[];
}

/** Jalan keluar dari persimpangan. `heading` arah laju saat menjauh. */
export interface Exit {
  name: string;
  heading: number;
}

/** Titik di sumbu jalan, `back` meter sebelum ujung yang masuk ke persimpangan. */
export function pointBefore({ edge, atEnd }: Pick<Approach, 'edge' | 'atEnd'>, back: number): Point {
  const points = atEnd ? edge.points.toReversed() : edge.points;
  let left = back;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const length = distance(a, b);
    if (left <= length) return lerpPoint(a, b, left / (length || 1));
    left -= length;
  }
  return points.at(-1)!;
}

export function headingBefore(at: Pick<Approach, 'edge' | 'atEnd'>, back: number): number {
  const [near, far] = [pointBefore(at, back), pointBefore(at, back + HEADING_OVER_M)];
  const [end, start] = distance(near, far) > 0.5 ? [near, far] : [pointBefore(at, 0), near];
  return Math.atan2(end[1] - start[1], end[0] - start[0]);
}

const spread = (points: readonly Point[]) =>
  Math.max(...points.flatMap((a) => points.map((b) => distance(a, b))));

/** Simpul yang dihubungkan jalan pendek adalah satu persimpangan, misalnya jalan bermedian. */
function clusterNodes({ nodes, edges }: RoadGraph): Array<Set<number>> {
  const main = edges.filter(({ cls }) => APPROACH_CLASSES.has(cls));
  const clusterOf = new Map(main.flatMap(({ from, to }) => [from, to]).map((id) => [id, new Set([id])]));
  const inner = main
    .map((edge) => ({ edge, length: edgeLength(edge) }))
    .filter(({ length }) => length < INNER_EDGE_M)
    .sort((a, b) => a.length - b.length);
  for (const { edge } of inner) {
    const [a, b] = [clusterOf.get(edge.from)!, clusterOf.get(edge.to)!];
    if (a === b) continue;
    const merged = new Set([...a, ...b]);
    if (spread([...merged].map((id) => nodes.get(id)!)) > MAX_CLUSTER_M) continue;
    for (const id of merged) clusterOf.set(id, merged);
  }
  return [...new Set(clusterOf.values())];
}

/** Arah yang sejajar atau berlawanan menyala bersama. */
function assignPhases(approaches: Array<Omit<Approach, 'phase'>>): Pick<Crossing, 'approaches' | 'phases'> {
  const axes: number[] = [];
  const phased = approaches.map((approach) => {
    let phase = axes.findIndex((axis) => axisGap(axis, approach.heading) < SAME_AXIS_RAD);
    if (phase < 0) phase = axes.push(approach.heading) - 1;
    return { ...approach, phase };
  });
  return { approaches: phased, phases: axes.length };
}

/** Belokan untuk pindah dari `heading` ke `exit`. Putar balik menghasilkan `null`. */
export function turnTo(heading: number, exit: number): keyof Turns | null {
  const turn = Math.atan2(Math.sin(exit - heading), Math.cos(exit - heading));
  if (Math.abs(turn) <= STRAIGHT_RAD) return 'straight';
  if (Math.abs(turn) >= U_TURN_RAD) return null;
  return turn > 0 ? 'left' : 'right';
}

/** Arah yang tersedia, dilihat dari kendaraan yang datang. */
function turnsFrom(heading: number, exits: readonly Exit[]): Turns {
  const turns = new Set(exits.map((exit) => turnTo(heading, exit.heading)));
  return { left: turns.has('left'), straight: turns.has('straight'), right: turns.has('right') };
}

function readCrossing(
  ids: ReadonlySet<number>,
  { nodes, edges }: RoadGraph,
): Crossing & { bigRoads: number } {
  const outer = edges.filter(
    ({ cls, from, to }) => APPROACH_CLASSES.has(cls) && ids.has(from) !== ids.has(to),
  );
  const ends = outer.map((edge) => ({ edge, atEnd: ids.has(edge.to) }));
  const exits = ends
    .filter(({ edge, atEnd }) => !atEnd || !edge.oneway)
    .map((at) => ({ name: at.edge.name, heading: headingBefore(at, 0) + Math.PI }));
  const incoming = ends
    .filter(({ edge, atEnd }) => atEnd || !edge.oneway)
    .map((at) => ({ ...at, heading: headingBefore(at, 0) }))
    .map((at) => ({ ...at, turns: turnsFrom(at.heading, exits) }));
  return {
    nodes: [...ids].map((id) => nodes.get(id)!),
    exits,
    inner: edges.filter(({ from, to }) => ids.has(from) && ids.has(to)),
    bigRoads: outer.filter(({ cls }) => BIG_CLASSES.has(cls)).length,
    ...assignPhases(incoming),
  };
}

/**
 * Persimpangan yang memakai lampu merah. `mapped` adalah titik lampu dari OSM.
 * Tanpa data itu, dipakai persimpangan tempat tiga jalan besar bertemu.
 */
export function signalCrossings(graph: RoadGraph, mapped: readonly Point[] | null): Crossing[] {
  const crossings = clusterNodes(graph)
    .map((ids) => readCrossing(ids, graph))
    .filter(({ phases }) => phases > 1);
  if (!mapped) return crossings.filter(({ bigRoads }) => bigRoads >= MIN_BIG_ROADS);
  const chosen = new Set<Crossing>();
  for (const signal of mapped) {
    let best: Crossing | null = null;
    let bestM = MAPPED_SIGNAL_REACH_M;
    for (const crossing of crossings) {
      const reach = Math.min(...crossing.nodes.map((node) => distance(node, signal)));
      if (reach < bestM) [best, bestM] = [crossing, reach];
    }
    if (best) chosen.add(best);
  }
  return [...chosen];
}
