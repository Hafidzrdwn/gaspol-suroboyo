import { hasSidewalk, walkwayM } from '../../src/world/roadTraits';
import { axisGap, distance, lerpPoint } from './geometry';
import type { RoadIndex } from './junctions';
import type { Point } from './project';
import { offsetLine } from './roadLine';
import type { RoadEdge } from './roads';

const SAMPLE_M = 2;
/** Kerb melewati ujung ruas sedikit, supaya sudut antar ruas tertutup. */
const OVERLAP_M = 0.5;
const MAX_MEDIAN_M = 4.25;
/** Dua belahan median saling menindih sedikit, supaya celahnya tidak terlihat. */
/** Setengah lebar median yang cukup untuk ditanami. */
export const MIN_PLANTED_M = 0.7;
const MEDIAN_OVERLAP_M = 0.03;
const PROBE_M = 0.25;
const ROAD_GAP_M = 0.05;
const MIN_REACH_M = 0.35;
const SMOOTH_M = 0.06;
const MAX_PIECE_M = 48;
const PARALLEL_RAD = (25 * Math.PI) / 180;
const SEARCH_M = 14;

export interface KerbSample {
  base: Point;
  /** Arah menjauhi aspal. Sedikit lebih panjang dari 1 di tikungan. */
  out: Point;
  along: number;
  /** Lebar bagian yang ditinggikan. 0 berarti rata dengan jalan. */
  reach: number;
  isMedian: boolean;
  isCorner: boolean;
}

/** Titik `r` meter dari tepi aspal, menjauhi jalan. */
export const outward = ({ base, out }: Pick<KerbSample, 'base' | 'out'>, r: number): Point => [
  base[0] + out[0] * r,
  base[1] + out[1] * r,
];

function extended(points: readonly Point[]): Point[] {
  const push = (a: Point, b: Point): Point => lerpPoint(a, b, 1 + OVERLAP_M / (distance(a, b) || 1));
  return [push(points[1]!, points[0]!), ...points.slice(1, -1), push(points.at(-2)!, points.at(-1)!)];
}

/** Lebar yang tersedia sampai aspal berikutnya. Jalan kembar searah berbagi median di tengahnya. */
function reachAt(at: Pick<KerbSample, 'base' | 'out'>, edge: RoadEdge, heading: number, roads: RoadIndex) {
  const wide = walkwayM(edge.name);
  if (roads.clearance(outward(at, wide), SEARCH_M) >= wide - ROAD_GAP_M) {
    const isOpen = roads.clearance(outward(at, 3 * PROBE_M), SEARCH_M) >= 0;
    if (isOpen) return { reach: wide, isMedian: false };
  }
  let gap = 0;
  for (let r = PROBE_M; r <= MAX_MEDIAN_M; r += PROBE_M) {
    const clear = roads.clearance(outward(at, r), SEARCH_M);
    if (clear < 0) break;
    gap = r + clear;
  }
  const across = roads.nearest(outward(at, gap), 0.5 + SEARCH_M / 2, (other) => other !== edge);
  const isTwin =
    gap < MAX_MEDIAN_M &&
    across !== null &&
    edge.oneway &&
    across.edge.oneway &&
    hasSidewalk(across.edge.cls) &&
    axisGap(Math.atan2(across.b[1] - across.a[1], across.b[0] - across.a[0]), heading) < PARALLEL_RAD;
  const reach = isTwin ? gap / 2 + MEDIAN_OVERLAP_M : Math.min(wide, gap - ROAD_GAP_M);
  return { reach: reach < MIN_REACH_M ? 0 : reach, isMedian: isTwin };
}

function samplesOf(edge: RoadEdge, side: 1 | -1, roads: RoadIndex): KerbSample[] {
  const wide = walkwayM(edge.name);
  const line = extended(edge.points);
  const inner = offsetLine(line, (side * edge.width) / 2);
  const outer = offsetLine(line, side * (edge.width / 2 + wide));
  let along = 0;
  return inner.slice(1).flatMap((b, i) => {
    const a = inner[i]!;
    const [length, start] = [distance(a, b), along];
    const heading = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const pieces = Math.max(1, Math.ceil(length / SAMPLE_M));
    along += length;
    return Array.from({ length: pieces + (i === 0 ? 1 : 0) }, (_, n) => {
      const share = (n + (i === 0 ? 0 : 1)) / pieces;
      const base = lerpPoint(a, b, share);
      const far = lerpPoint(outer[i]!, outer[i + 1]!, share);
      const out: Point = [(far[0] - base[0]) / wide, (far[1] - base[1]) / wide];
      const isCorner = share === 0 || share === 1;
      return {
        base,
        out,
        along: start + share * length,
        isCorner,
        ...reachAt({ base, out }, edge, heading, roads),
      };
    });
  });
}

/** Deretan contoh yang ditinggikan, tanpa titik yang tidak mengubah bentuknya. */
function raisedRuns(samples: readonly KerbSample[]): KerbSample[][] {
  const runs: KerbSample[][] = [];
  let run: KerbSample[] = [];
  const close = () => {
    if (run.length > 1) runs.push(run);
    run = [];
  };
  samples.forEach((sample, i) => {
    const last = run.at(-1);
    const next = samples[i + 1];
    if (last && last.isMedian !== sample.isMedian) {
      close();
      // Titik terakhir dipakai lagi, supaya trotoar dan median tersambung.
      run = [{ ...last, isMedian: sample.isMedian }];
    }
    if (sample.reach === 0) {
      close();
      return;
    }
    const share = last && next ? (sample.along - last.along) / (next.along - last.along || 1) : 0;
    const isPlain =
      run.length > 0 &&
      next &&
      next.isMedian === sample.isMedian &&
      next.reach > 0 &&
      !sample.isCorner &&
      sample.along - last!.along < MAX_PIECE_M &&
      Math.abs(last!.reach + (next.reach - last!.reach) * share - sample.reach) < SMOOTH_M;
    if (!isPlain) run.push(sample);
  });
  close();
  return runs;
}

/** Bagian tepi kiri (`side` 1) atau kanan jalan yang ditinggikan, sudah dipotong di mulut jalan lain. */
export const raisedEdges = (edge: RoadEdge, side: 1 | -1, roads: RoadIndex): KerbSample[][] =>
  raisedRuns(samplesOf(edge, side, roads));
