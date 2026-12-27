import { type LaneLayout, turnAngle } from './laneRules';

export interface TrafficRoad extends LaneLayout {
  /** x dan y berselang-seling dalam meter. */
  points: ArrayLike<number>;
  width: number;
  /** Nomor simpul di kedua ujung. Nomor yang sama berarti tersambung. */
  from: number;
  to: number;
  speedMs: number;
  /** 0 untuk gang sampai 4 untuk jalan utama. */
  rank: number;
}

export interface SignalPlan {
  phases: number;
  approaches: Array<{ road: TrafficRoad; atEnd: boolean; phase: number; stopAlongM: number }>;
}

/** Satu ujung jalan di sebuah simpul. `heading` menjauhi simpulnya. */
interface RoadEnd {
  road: TrafficRoad;
  heading: number;
}

const HEADING_OVER_M = 8;
/** Lebih lurus dari ini berarti jalan yang sama berlanjut, bukan memotong. */
const GOES_ON_RAD = (150 * Math.PI) / 180;
const LEAST_SIN = 0.3;
const MOST_CLEAR_M = 14;
/** Ruang tambahan supaya mobil bisa berbelok, dan jarak pendek di sambungan lurus. */
const TURN_ROOM_M = 3;
const JOINT_M = 1;
/** Ruas yang sisanya lebih pendek dari ini tidak muat satu kendaraan, jadi termasuk persimpangan. */
const LEAST_LANE_M = 4;
const WIDEST_CLUSTER_M = 60;
/** Sama dengan aturan gugus lampu merah di pembuat peta. */
const SIGNAL_INNER_M = 25;
const MAIN_RANK = 2;

export function lengthOf({ points }: Pick<TrafficRoad, 'points'>): number {
  let length = 0;
  for (let i = 2; i < points.length; i += 2)
    length += Math.hypot(points[i]! - points[i - 2]!, points[i + 1]! - points[i - 1]!);
  return length;
}

function headingFrom({ points }: TrafficRoad, atEnd: boolean): number {
  const step = atEnd ? -2 : 2;
  const first = atEnd ? points.length - 2 : 0;
  const [x, y] = [points[first]!, points[first + 1]!];
  let i = first + step;
  while (i + step >= 0 && i + step < points.length) {
    if (Math.hypot(points[i]! - x, points[i + 1]! - y) >= HEADING_OVER_M) break;
    i += step;
  }
  return Math.atan2(points[i + 1]! - y, points[i]! - x);
}

interface Group {
  nodes: number[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Simpul yang berdekatan digabung, karena satu persimpangan nyata sering terdiri dari beberapa simpul. */
export class Clusters {
  private readonly ends = new Map<number, RoadEnd[]>();
  private readonly groups = new Map<number, Group>();
  private readonly approaches: ReadonlySet<TrafficRoad>;

  constructor(roads: readonly TrafficRoad[], signals: readonly SignalPlan[]) {
    this.approaches = new Set(signals.flatMap(({ approaches }) => approaches.map(({ road }) => road)));
    for (const road of roads) {
      this.addEnd(road, false);
      this.addEnd(road, true);
    }
    for (const { approaches } of signals) this.joinSignal(approaches);
    const inner = roads.filter((road) => !this.approaches.has(road));
    this.growSignals(inner, signals);
    const short = inner
      .map((road) => ({ road, length: lengthOf(road) }))
      .filter(({ length }) => length < WIDEST_CLUSTER_M)
      .sort((a, b) => a.length - b.length);
    for (const { road, length } of short)
      if (length - this.clearOf(road, false) - this.clearOf(road, true) < LEAST_LANE_M)
        this.join(road.from, road.to);
  }

  /** Nomor persimpangan tempat simpul ini berada. */
  idOf(node: number): number {
    return this.groups.get(node)?.nodes[0] ?? node;
  }

  /** Ruas pendek di dalam persimpangan, bukan tempat kendaraan mengantre. */
  isInner(road: TrafficRoad): boolean {
    if (this.approaches.has(road) || this.idOf(road.from) !== this.idOf(road.to)) return false;
    return lengthOf(road) < WIDEST_CLUSTER_M;
  }

  /** Jarak dari simpul sampai jalan ini bebas dari aspal jalan yang memotongnya. */
  clearOf(road: TrafficRoad, atEnd: boolean): number {
    const ends = this.ends.get(atEnd ? road.to : road.from)!;
    const own = headingFrom(road, atEnd);
    let clear = 0;
    for (const { road: other, heading } of ends) {
      const angle = Math.abs(turnAngle(own, heading));
      if (other === road || angle > GOES_ON_RAD) continue;
      const across = other.width / 2 + (road.width / 2) * Math.max(0, Math.cos(angle));
      clear = Math.max(clear, across / Math.max(Math.sin(angle), LEAST_SIN));
    }
    return clear > 0 ? Math.min(MOST_CLEAR_M, clear) + TURN_ROOM_M : JOINT_M;
  }

  private addEnd(road: TrafficRoad, atEnd: boolean): void {
    const node = atEnd ? road.to : road.from;
    const at = atEnd ? road.points.length - 2 : 0;
    const [x, y] = [road.points[at]!, road.points[at + 1]!];
    this.ends.set(node, [...(this.ends.get(node) ?? []), { road, heading: headingFrom(road, atEnd) }]);
    this.groups.set(node, { nodes: [node], minX: x, maxX: x, minY: y, maxY: y });
  }

  private joinSignal(approaches: SignalPlan['approaches']): void {
    const nodes = approaches.map(({ road, atEnd }) => (atEnd ? road.to : road.from));
    for (const node of nodes) if (this.groups.has(node)) this.join(nodes[0]!, node, Number.POSITIVE_INFINITY);
  }

  /** Jalan pendek yang menempel ke simpang berlampu ikut menjadi bagian dalamnya. */
  private growSignals(inner: readonly TrafficRoad[], signals: readonly SignalPlan[]): void {
    const lit = new Set<Group | undefined>();
    for (const { approaches } of signals)
      for (const { road, atEnd } of approaches) lit.add(this.groups.get(atEnd ? road.to : road.from));
    for (const road of inner) {
      if (road.rank < MAIN_RANK || lengthOf(road) >= SIGNAL_INNER_M) continue;
      if (![road.from, road.to].some((node) => lit.has(this.groups.get(node)))) continue;
      this.join(road.from, road.to);
      lit.add(this.groups.get(road.from));
    }
  }

  private join(a: number, b: number, widestM = WIDEST_CLUSTER_M): void {
    const [one, two] = [this.groups.get(a), this.groups.get(b)];
    if (!one || !two || one === two) return;
    const merged: Group = {
      nodes: [...one.nodes, ...two.nodes],
      minX: Math.min(one.minX, two.minX),
      minY: Math.min(one.minY, two.minY),
      maxX: Math.max(one.maxX, two.maxX),
      maxY: Math.max(one.maxY, two.maxY),
    };
    if (Math.hypot(merged.maxX - merged.minX, merged.maxY - merged.minY) > widestM) return;
    for (const node of merged.nodes) this.groups.set(node, merged);
  }
}
