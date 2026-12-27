import { forwardLanes } from '../../src/sim/traffic/laneRules';
import type { RoadClass } from '../../src/world/mapFormat';
import type { ChunkMeshes } from './chunkMeshes';
import type { Reserved } from './crossMarks';
import { edgeLength, type RoadIndex } from './junctions';
import { laneWidth } from './lanes';
import { type Interval, paintLine } from './marks';
import { beside, frameAlong } from './roadLine';
import { goesOnInto, rankOf } from './roadSurface';
import type { RoadEdge, RoadGraph } from './roads';

const LINED: ReadonlySet<RoadClass> = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);
const EDGED: ReadonlySet<RoadClass> = new Set(['motorway', 'trunk', 'primary', 'secondary']);
const LINE_M = 0.13;
const DASH_M = 3.5;
const DASH_EVERY_M = 9;
const EDGE_INSET_M = 0.3;
const TWIN_GAP_M = 0.14;
/** Garis tidak boleh dilewati menjelang garis henti. */
const SOLID_BEFORE_STOP_M = 18;
const STEP_M = 1;
const MIN_RUN_M = 1.5;

export interface Line {
  offset: number;
  isSolid: boolean;
  /** Garis tepi putus di setiap mulut gang, garis lajur hanya di jalan setara. */
  isEdge: boolean;
}

function linesOf(edge: RoadEdge): Line[] {
  const { lanes, width, oneway } = edge;
  const [half, lane] = [width / 2, laneWidth(edge)];
  const center = oneway ? 0 : forwardLanes(edge);
  const lines: Line[] = [];
  for (let n = 1; n < lanes; n++) {
    const offset = half - n * lane;
    if (n !== center) lines.push({ offset, isSolid: false, isEdge: false });
    else if (lanes < 4) lines.push({ offset, isSolid: lanes >= 3, isEdge: false });
    else
      for (const side of [1, -1])
        lines.push({ offset: offset + side * TWIN_GAP_M, isSolid: true, isEdge: false });
  }
  if (!EDGED.has(edge.cls)) return lines;
  return [
    ...lines,
    ...[1, -1].map((side) => ({ offset: side * (half - EDGE_INSET_M), isSolid: true, isEdge: true })),
  ];
}

/** Dua jalan yang menyatu hampir sejajar saling menindih. Hanya satu yang memberi garis lajur. */
function isPaintedOver(edge: RoadEdge, other: RoadEdge, { isEdge }: Line): boolean {
  if (other === edge || !LINED.has(other.cls)) return false;
  const shared = [edge.from, edge.to].find((id) => id === other.from || id === other.to);
  if (shared !== undefined && goesOnInto(edge, other, shared)) return false;
  if (isEdge) return true;
  if (other.lanes !== edge.lanes) return other.lanes > edge.lanes;
  return other.wayId === edge.wayId ? other.from > edge.from : other.wayId > edge.wayId;
}

/** Bagian garis yang tidak terpotong jalan lain atau area yang sudah terpakai. */
export function openRuns(
  edge: RoadEdge,
  line: Line,
  roads: RoadIndex,
  reserved: readonly Interval[],
): Interval[] {
  const length = edgeLength(edge);
  const accept = (other: RoadEdge) => line.isEdge || rankOf(other) >= rankOf(edge);
  const margin = line.isEdge ? 2 * EDGE_INSET_M : 0;
  const isOpen = (along: number) => {
    if (reserved.some(([from, to]) => along >= from && along <= to)) return false;
    const frame = frameAlong(edge.points, along);
    const at = beside(frame, 0, line.offset);
    if (roads.crosses(at, frame.heading, edge, accept)) return false;
    return !roads.isInside(at, margin, (other) => isPaintedOver(edge, other, line));
  };
  const runs: Interval[] = [];
  let start: number | null = null;
  const steps = Math.ceil(length / STEP_M);
  for (let i = 0; i <= steps; i++) {
    const along = Math.min(length, i * STEP_M);
    const open = isOpen(along);
    if (open && start === null) start = along;
    if (start === null || (open && i < steps)) continue;
    if (along - start > MIN_RUN_M) runs.push([start, open ? along : along - STEP_M]);
    start = null;
  }
  return runs;
}

/** Menjelang garis henti, garis putus-putus menjadi menerus. */
function solidParts(edge: RoadEdge, reserved: readonly Interval[]): Interval[] {
  const length = edgeLength(edge);
  return reserved.flatMap(([from, to]): Interval[] => {
    if (to >= length && from > 0) return [[from - SOLID_BEFORE_STOP_M, from]];
    return from <= 0 && to < length ? [[to, to + SOLID_BEFORE_STOP_M]] : [];
  });
}

function paintDashes(
  out: ChunkMeshes,
  edge: RoadEdge,
  { offset }: Line,
  run: Interval,
  solid: readonly Interval[],
) {
  const [from, to] = run;
  for (let at = Math.ceil(from / DASH_EVERY_M) * DASH_EVERY_M; at + DASH_M <= to; at += DASH_EVERY_M) {
    if (solid.some((part) => at + DASH_M > part[0] && at < part[1])) continue;
    paintLine(out, edge.points, offset, [at, at + DASH_M], LINE_M);
  }
  for (const part of solid) {
    const [start, end] = [Math.max(from, part[0]), Math.min(to, part[1])];
    if (end > start) paintLine(out, edge.points, offset, [start, end], LINE_M);
  }
}

export function addLaneLines(out: ChunkMeshes, graph: RoadGraph, roads: RoadIndex, reserved: Reserved): void {
  for (const edge of graph.edges) {
    if (!LINED.has(edge.cls) || edge.surface === 'paving') continue;
    const taken = reserved.get(edge) ?? [];
    const solid = solidParts(edge, taken);
    for (const line of linesOf(edge)) {
      for (const run of openRuns(edge, line, roads, taken)) {
        if (line.isSolid) paintLine(out, edge.points, line.offset, run, LINE_M);
        else paintDashes(out, edge, line, run, solid);
      }
    }
  }
}
