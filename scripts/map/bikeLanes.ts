import type { ChunkMeshes } from './chunkMeshes';
import type { Reserved } from './crossMarks';
import type { RoadIndex } from './junctions';
import { leftSides } from './kerbside';
import { type Line, openRuns } from './laneLines';
import { paintLine, paintShape } from './marks';
import { TINT } from './palette';
import { beside, type Frame, frameAlong } from './roadLine';
import { addPaintedAsphalt } from './roadMesh';
import type { RoadGraph } from './roads';

const STREETS = new Set(['Jalan Pemuda', 'Jalan Yos Sudarso', 'Jalan Walikota Mustajab']);
const LANE_M = 1.3;
const EDGE_LINE_M = 0.3;
const LINE_M = 0.12;
const PATCH = { lengthM: 9, afterM: 2, everyM: 70, minRunM: 24, stopGapM: 12 } as const;
const WHEEL = { radiusM: 0.24, thickM: 0.05, apartM: 0.72, sides: 10 } as const;

/** Cat dilihat dari kursi pengendara, jadi gambarnya dibuat lebih panjang searah jalan. */
const STRETCH = 1.7;

function paintBar(
  out: ChunkMeshes,
  frame: Frame,
  [x0, y0]: readonly [number, number],
  [x1, y1]: readonly [number, number],
): void {
  const length = Math.hypot(x1 - x0, y1 - y0);
  const [dx, dy] = [(-(y1 - y0) / length) * 0.03, ((x1 - x0) / length) * 0.03];
  const corners = [
    [x0 + dx, y0 + dy],
    [x1 + dx, y1 + dy],
    [x1 - dx, y1 - dy],
    [x0 - dx, y0 - dy],
  ] as const;
  // Sumbu gambar: x ke kanan pengendara, y ke depan.
  paintShape(
    out,
    frame,
    corners.map(([x, y]) => [y * STRETCH, -x] as const),
  );
}

/** Lambang sepeda: dua roda, rangka, dan setang. */
function paintBicycle(out: ChunkMeshes, frame: Frame): void {
  const { radiusM, thickM, apartM, sides } = WHEEL;
  for (const center of [-apartM / 2, apartM / 2])
    for (let i = 0; i < sides; i++) {
      const [from, to] = [i, i + 1].map((n) => (n / sides) * 2 * Math.PI) as [number, number];
      const at = (angle: number) =>
        [
          center + Math.cos(angle) * (radiusM - thickM / 2),
          Math.sin(angle) * (radiusM - thickM / 2),
        ] as const;
      paintBar(out, frame, at(from), at(to));
    }
  const [rear, front, pedal, seat, head] = [
    [-0.36, 0],
    [0.36, 0],
    [-0.04, 0],
    [-0.14, 0.36],
    [0.24, 0.36],
  ] as const;
  for (const [from, to] of [
    [rear, pedal],
    [rear, seat],
    [pedal, seat],
    [pedal, head],
    [seat, head],
    [head, front],
    [head, [0.14, 0.5]],
    [
      [-0.24, 0.4],
      [-0.06, 0.4],
    ],
  ] as const)
    paintBar(out, frame, from, to);
}

/** Jalur sepeda di tepi kiri: garis putih menerus, petak hijau di dekat simpang, dan lambang sepeda. */
export function addBikeLanes(out: ChunkMeshes, { edges }: RoadGraph, roads: RoadIndex, reserved: Reserved) {
  for (const edge of edges.filter(({ name }) => STREETS.has(name)))
    for (const side of leftSides(edge)) {
      const half = edge.width / 2;
      const line: Line = { offset: side * (half - EDGE_LINE_M - LANE_M), isSolid: true, isEdge: true };
      for (const run of openRuns(edge, line, roads, reserved.get(edge) ?? [])) {
        paintLine(out, edge.points, line.offset, run, LINE_M);
        const last = run[1] - PATCH.stopGapM - PATCH.lengthM;
        if (run[1] - run[0] < PATCH.minRunM) continue;
        for (let from = run[0] + PATCH.afterM; from < last; from += PATCH.everyM) {
          const inner = side * (half - EDGE_LINE_M - LANE_M + LINE_M / 2);
          const outer = side * (half - EDGE_LINE_M - LINE_M / 2);
          const sides = [Math.min(inner, outer), Math.max(inner, outer)] as const;
          addPaintedAsphalt(out, edge, [from, from + PATCH.lengthM], sides, TINT.bikeLane);
          const { at, heading } = frameAlong(edge.points, from + PATCH.lengthM / 2);
          const facing = side === 1 ? heading : heading + Math.PI;
          paintBicycle(out, { at: beside({ at, heading }, 0, (inner + outer) / 2), heading: facing });
        }
      }
    }
}
