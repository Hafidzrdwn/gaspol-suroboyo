import type { Turns } from '../../src/sim/traffic/laneRules';
import type { SignalPole } from '../../src/world/mapFormat';
import { type Approach, type Crossing, type Exit, headingBefore, pointBefore } from './crossings';
import { ZEBRA_GAP_M, ZEBRA_M } from './crossMarks';
import type { FreeSpot } from './freeSpot';
import { edgeLength, type RoadIndex } from './junctions';
import { beside } from './roadLine';
import type { RoadEdge } from './roads';

const POLE_OFFSET_M = 0.7;
const POLE_WALL_GAP_M = 0.25;
const POLE_ROAD_GAP_M = 0.5;
const POLE_SPACING_M = 8;
/** Dua lampu searah yang berdekatan terbaca sebagai lampu dobel. */
const SAME_WAY_SPACING_M = 20;
const SAME_WAY_COS = Math.cos(Math.PI / 4);
const CLEAR_STEP_M = 0.5;
const MAX_CLEAR_M = 28;
/** Titik yang diperiksa dari tepi kanan sampai tepi kiri jalan. */
const ACROSS = [-0.95, -0.5, 0, 0.5, 0.95] as const;
const MAX_SHIFT_M = 12;
const SHIFT_STEP_M = 1;
const MIN_ROAD_LEFT_M = 4;
const ARM_FROM_LANES = 3;

export interface SignalSite {
  isFree: FreeSpot;
  roads: RoadIndex;
}

export interface PlacedApproach {
  edge: RoadEdge;
  atEnd: boolean;
  phase: number;
  turns: Turns;
  hasZebra: boolean;
  /** Jarak garis henti dari awal jalan. */
  stopAlongM: number;
  /** `null` kalau tidak ada tempat yang sah. Arah datang ini tetap diatur lampu. */
  pole: SignalPole | null;
}

export interface PlacedSignal {
  phases: number;
  inner: RoadEdge[];
  exits: Exit[];
  approaches: PlacedApproach[];
}

export function isDoubled(a: SignalPole, b: SignalPole): boolean {
  const gap = Math.cos(a.yaw - b.yaw) > SAME_WAY_COS ? SAME_WAY_SPACING_M : POLE_SPACING_M;
  return Math.hypot(a.x - b.x, a.y - b.y) < gap;
}

/** Letak tiang di tepi jalan. `side` 1 berarti kiri arah laju. */
function poleAt(approach: Approach, back: number, side: 1 | -1): SignalPole {
  const { edge } = approach;
  const heading = headingBefore(approach, back);
  const [x, y] = pointBefore(approach, back);
  const reach = side * (edge.width / 2 + POLE_OFFSET_M);
  return {
    x: x - Math.sin(heading) * reach,
    y: y + Math.cos(heading) * reach,
    yaw: heading + Math.PI,
    hasArm: side === 1 && edge.lanes >= ARM_FROM_LANES,
  };
}

/** Jarak dari simpul sampai seluruh lebar jalan bebas dari aspal jalan yang melintang. */
function clearBack(approach: Approach, roads: RoadIndex, farthest: number): number {
  const half = approach.edge.width / 2;
  for (let back = 0; back < farthest; back += CLEAR_STEP_M) {
    const isClear = [0, 1].every((more) => {
      const frame = { at: pointBefore(approach, back + more), heading: headingBefore(approach, back + more) };
      return ACROSS.every(
        (share) => !roads.crosses(beside(frame, 0, half * share), frame.heading, approach.edge),
      );
    });
    if (isClear) return back;
  }
  return farthest;
}

function findPole(
  approach: Approach,
  stopBack: number,
  isFree: FreeSpot,
  taken: SignalPole[],
): SignalPole | null {
  const farthest = Math.min(stopBack + MAX_SHIFT_M, edgeLength(approach.edge) - MIN_ROAD_LEFT_M);
  for (const side of approach.edge.oneway ? ([1, -1] as const) : ([1] as const)) {
    for (let back = stopBack; back <= farthest; back += SHIFT_STEP_M) {
      const pole = poleAt(approach, back, side);
      if (!isFree([pole.x, pole.y], POLE_WALL_GAP_M, POLE_ROAD_GAP_M)) continue;
      if (taken.some((other) => isDoubled(other, pole))) continue;
      taken.push(pole);
      return pole;
    }
  }
  return null;
}

function placeApproach(
  approach: Approach,
  { isFree, roads }: SignalSite,
  taken: SignalPole[],
): PlacedApproach {
  const { edge, atEnd, phase, turns } = approach;
  const length = edgeLength(edge);
  const clear = clearBack(approach, roads, Math.max(0, Math.min(MAX_CLEAR_M, length - MIN_ROAD_LEFT_M)));
  const zebraBack = clear + ZEBRA_M + 2 * ZEBRA_GAP_M;
  const hasZebra = zebraBack + MIN_ROAD_LEFT_M < length;
  const stopBack = hasZebra ? zebraBack : Math.min(clear + ZEBRA_GAP_M, length);
  return {
    edge,
    atEnd,
    phase,
    turns,
    hasZebra,
    stopAlongM: atEnd ? length - stopBack : stopBack,
    pole: findPole(approach, stopBack, isFree, taken),
  };
}

export const polesOf = (signals: readonly PlacedSignal[]): SignalPole[] =>
  signals.flatMap(({ approaches }) => approaches.flatMap(({ pole }) => pole ?? []));

export function placeSignals(crossings: readonly Crossing[], site: SignalSite): PlacedSignal[] {
  const taken: SignalPole[] = [];
  return crossings.map(({ approaches, phases, inner, exits }) => ({
    phases,
    inner,
    exits,
    approaches: approaches.map((approach) => placeApproach(approach, site, taken)),
  }));
}
