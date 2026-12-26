import type { RoadClass } from '../../src/world/mapFormat';
import type { ChunkMeshes } from './chunkMeshes';
import type { Turns } from './crossings';
import { distance } from './geometry';
import { edgeLength, type RoadIndex } from './junctions';
import { lanesInto, laneWidth } from './lanes';
import { type Interval, paintBox, paintShape } from './marks';
import { centerOf, type OsmData } from './osm';
import type { Point } from './project';
import { type Frame, frameAlong } from './roadLine';
import { addPaintedAsphalt } from './roadMesh';
import type { RoadEdge } from './roads';
import type { PlacedApproach, PlacedSignal } from './signals';

const STOP_LINE_M = 0.35;
const STRIPE_M = 0.5;
const EDGE_GAP_M = 0.3;
export const ZEBRA_M = 3.2;
/** Dari garis henti sampai tepi zebra terdekat. */
export const ZEBRA_GAP_M = 1;
const RED_BOX_M = 8;
const RED_BOX_LANES = 3;
const ARROW_BACK_M = [15, 42] as const;
const ARROW_M = 5;
const MIDBLOCK_SNAP_M = 4;
const MIDBLOCK_SPACING_M = 30;
const CROSSABLE: ReadonlySet<RoadClass> = new Set([
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'residential',
]);

/** Bagian jalan yang tidak boleh diberi garis lajur. */
export type Reserved = Map<RoadEdge, Interval[]>;

const reserve = (reserved: Reserved, edge: RoadEdge, part: Interval) =>
  reserved.set(edge, [...(reserved.get(edge) ?? []), part]);

/** Garis putih memanjang searah jalan, berjajar selebar jalan. */
function paintZebra(out: ChunkMeshes, frame: Frame, width: number): void {
  const stripes = Math.max(2, Math.floor((width - 2 * EDGE_GAP_M + STRIPE_M) / (2 * STRIPE_M)));
  const first = -((2 * stripes - 1) * STRIPE_M) / 2;
  for (let n = 0; n < stripes; n++) {
    const right = first + 2 * n * STRIPE_M;
    paintBox(out, frame, [-ZEBRA_M / 2, ZEBRA_M / 2], [right, right + STRIPE_M]);
  }
}

/** Titik di jalan dilihat dari kendaraan yang datang, `back` meter sebelum garis henti. */
function frameBefore({ edge, atEnd, stopAlongM }: PlacedApproach, back: number): Frame {
  const { at, heading } = frameAlong(edge.points, stopAlongM + (atEnd ? -back : back));
  return { at, heading: atEnd ? heading : heading + Math.PI };
}

/** Lajur yang datang selalu menempel di tepi kiri. */
const incomingSpan = ({ edge, atEnd }: PlacedApproach): Interval => {
  const half = edge.width / 2;
  return [half - lanesInto(edge, atEnd) * laneWidth(edge), half];
};

function paintArrow(out: ChunkMeshes, frame: Frame, center: number, turns: Turns): void {
  const shape = (points: ReadonlyArray<readonly [number, number]>) =>
    paintShape(
      out,
      frame,
      points.map(([ahead, left]) => [ahead, center + left]),
    );
  const box = (back: number, front: number) =>
    paintBox(out, frame, [back, front], [center - 0.09, center + 0.09]);
  if (turns.straight) {
    box(0, 3.5);
    shape([
      [3.5, -0.38],
      [ARROW_M, 0],
      [3.5, 0.38],
    ]);
  } else box(0, 2.5);
  for (const side of [turns.left ? 1 : 0, turns.right ? -1 : 0]) {
    if (side === 0) continue;
    shape([
      [1.9, 0],
      [2.25, 0],
      [2.95, 0.62 * side],
      [2.6, 0.62 * side],
    ]);
    shape([
      [2.2, 0.6 * side],
      [3.35, 0.6 * side],
      [2.78, 1.3 * side],
    ]);
  }
}

/** Lajur tepi boleh berbelok, lajur tengah lurus. Tanpa arah lurus, lajur dibagi dua. */
function turnsOfLane(lane: number, lanes: number, all: Turns): Turns {
  if (lanes === 1) return all;
  const [isLeft, isRight] = [lane === 0, lane === lanes - 1];
  if (all.straight) return { left: all.left && isLeft, straight: true, right: all.right && isRight };
  if (!all.left || !all.right) return all;
  return { left: lane < lanes / 2, straight: false, right: lane >= lanes / 2 };
}

function paintApproach(out: ChunkMeshes, approach: PlacedApproach, reserved: Reserved): void {
  const { edge, atEnd, stopAlongM, hasZebra, turns } = approach;
  const [right, left] = incomingSpan(approach);
  const lanes = lanesInto(edge, atEnd);
  const length = edgeLength(edge);
  const room = atEnd ? stopAlongM : length - stopAlongM;
  reserve(reserved, edge, atEnd ? [stopAlongM, length] : [0, stopAlongM]);
  paintBox(out, frameBefore(approach, 0), [-STOP_LINE_M, 0], [right + 0.1, left - 0.1]);
  if (hasZebra) paintZebra(out, frameBefore(approach, -ZEBRA_GAP_M - ZEBRA_M / 2), edge.width);
  if (lanes >= RED_BOX_LANES && room > RED_BOX_M + ARROW_M) {
    const [near, far] = [STOP_LINE_M, STOP_LINE_M + RED_BOX_M];
    const part = atEnd
      ? ([stopAlongM - far, stopAlongM - near] as const)
      : ([stopAlongM + near, stopAlongM + far] as const);
    addPaintedAsphalt(out, edge, part, atEnd ? [right, left] : [-left, -right]);
  }
  for (const back of ARROW_BACK_M) {
    if (lanes < 2 || room < back + 2) continue;
    for (let lane = 0; lane < lanes; lane++) {
      const center = left - (lane + 0.5) * laneWidth(edge);
      paintArrow(out, frameBefore(approach, back), center, turnsOfLane(lane, lanes, turns));
    }
  }
}

/** Zebra di tengah ruas, dari titik penyeberangan OSM yang bermarka. */
function paintMidblock(out: ChunkMeshes, at: Point, roads: RoadIndex, reserved: Reserved): void {
  const hit = roads.nearest(at, MIDBLOCK_SNAP_M, ({ cls }) => CROSSABLE.has(cls));
  if (!hit) return;
  const { edge } = hit;
  let along = 0;
  for (const [i, b] of edge.points.slice(1).entries()) {
    const a = edge.points[i]!;
    if (a === hit.a) along += distance(a, at);
    if (a === hit.a) break;
    along += distance(a, b);
  }
  const reach = ZEBRA_M / 2 + ZEBRA_GAP_M + STOP_LINE_M;
  const frame = frameAlong(edge.points, along);
  const isBlocked = [-reach, 0, reach].some((ahead) => {
    const near = frameAlong(edge.points, along + ahead);
    return roads.crosses(near.at, near.heading, edge);
  });
  if (isBlocked || along < reach || along > edgeLength(edge) - reach) return;
  paintZebra(out, frame, edge.width);
  reserve(reserved, edge, [along - reach, along + reach]);
  const half = edge.width / 2;
  for (const atEnd of [true, false]) {
    const lanes = lanesInto(edge, atEnd);
    if (lanes === 0) continue;
    const approach = { at: frame.at, heading: atEnd ? frame.heading : frame.heading + Math.PI };
    paintBox(
      out,
      approach,
      [-reach, STOP_LINE_M - reach],
      [half - lanes * laneWidth(edge) + 0.1, half - 0.1],
    );
  }
}

/** Garis henti, zebra, kotak merah, dan panah. Hasilnya bagian jalan yang sudah terpakai. */
export function addCrossMarks(
  out: ChunkMeshes,
  signals: readonly PlacedSignal[],
  signalData: OsmData | null,
  roads: RoadIndex,
): Reserved {
  const reserved: Reserved = new Map();
  const taken: Point[] = [];
  for (const { approaches, inner } of signals) {
    for (const edge of inner) reserve(reserved, edge, [0, edgeLength(edge)]);
    for (const approach of approaches) {
      paintApproach(out, approach, reserved);
      if (approach.hasZebra) taken.push(frameBefore(approach, 0).at);
    }
  }
  for (const element of signalData?.elements ?? []) {
    const { highway, crossing } = element.tags ?? {};
    const at = centerOf(element);
    if (highway !== 'crossing' || crossing === 'unmarked') continue;
    if (taken.some((other) => distance(other, at) < MIDBLOCK_SPACING_M)) continue;
    taken.push(at);
    paintMidblock(out, at, roads, reserved);
  }
  return reserved;
}
