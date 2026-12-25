import type { SignalPole } from '../../src/world/mapFormat';
import { type Approach, type Crossing, headingBefore, pointBefore } from './crossings';
import type { FreeSpot } from './freeSpot';
import { edgeLength } from './junctions';
import type { RoadEdge } from './roads';

const POLE_OFFSET_M = 0.7;
const POLE_WALL_GAP_M = 0.25;
const POLE_ROAD_GAP_M = 0.5;
const POLE_SPACING_M = 8;
/** Dua lampu searah yang berdekatan terbaca sebagai lampu dobel. */
const SAME_WAY_SPACING_M = 20;
const SAME_WAY_COS = Math.cos(Math.PI / 4);
const FIRST_BACK_M = 1.5;
const MAX_SHIFT_M = 12;
const SHIFT_STEP_M = 1;
const MIN_ROAD_LEFT_M = 4;
const ARM_FROM_LANES = 3;

export interface PlacedApproach {
  edge: RoadEdge;
  atEnd: boolean;
  phase: number;
  /** Jarak garis henti dari awal jalan. */
  stopAlongM: number;
  /** `null` kalau tidak ada tempat yang sah. Arah datang ini tetap diatur lampu. */
  pole: SignalPole | null;
}

export interface PlacedSignal {
  phases: number;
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

function placeApproach(approach: Approach, isFree: FreeSpot, taken: SignalPole[]): PlacedApproach {
  const { edge, atEnd, phase } = approach;
  const length = edgeLength(edge);
  const farthest = Math.min(MAX_SHIFT_M + FIRST_BACK_M, Math.max(0, length - MIN_ROAD_LEFT_M));
  const stop = (back: number) => (atEnd ? length - back : back);
  const sides = edge.oneway ? ([1, -1] as const) : ([1] as const);
  for (const side of sides) {
    for (let back = FIRST_BACK_M; back <= farthest; back += SHIFT_STEP_M) {
      const pole = poleAt(approach, back, side);
      if (!isFree([pole.x, pole.y], POLE_WALL_GAP_M, POLE_ROAD_GAP_M)) continue;
      if (taken.some((other) => isDoubled(other, pole))) continue;
      taken.push(pole);
      return { edge, atEnd, phase, stopAlongM: stop(back), pole };
    }
  }
  return { edge, atEnd, phase, stopAlongM: stop(Math.min(FIRST_BACK_M, length)), pole: null };
}

export const polesOf = (signals: readonly PlacedSignal[]): SignalPole[] =>
  signals.flatMap(({ approaches }) => approaches.flatMap(({ pole }) => pole ?? []));

export function placeSignals(crossings: readonly Crossing[], isFree: FreeSpot): PlacedSignal[] {
  const taken: SignalPole[] = [];
  return crossings.map(({ approaches, phases }) => ({
    phases,
    approaches: approaches.map((approach) => placeApproach(approach, isFree, taken)),
  }));
}
