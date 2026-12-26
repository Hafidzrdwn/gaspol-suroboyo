import { districtOf } from './districts';
import { hash01 } from './geometry';
import { edgeLength, type RoadIndex } from './junctions';
import { type KerbSample, MIN_PLANTED_M, outward, raisedEdges } from './kerbLine';
import { BIG_ROADS, kerbSpot } from './kerbside';
import type { Point } from './project';
import type { PropPlacer } from './propPlacer';
import type { RoadEdge } from './roads';

const PIECE_M = 1.6;
const ROAD_GAP_M = 0.3;
const WALL_GAP_M = 0.3;
const POT_CHANCE = 0.3;
/** Pulau di antara jalan utama dan jalur sampingnya. */
const ISLAND = { gapM: 0.45, probeM: 5, clearM: 4, clearOfEndM: 6 } as const;

function stand(p: Point, yaw: number, placer: PropPlacer): void {
  if (!placer.canStand(p, ROAD_GAP_M, WALL_GAP_M, 'fence')) return;
  const form = hash01(Math.round(p[0] * 10), Math.round(p[1] * 10)) < POT_CHANCE ? 1 : 0;
  placer.stand('fence', form, p, yaw);
}

/** Pagar di tengah median yang terlalu sempit untuk ditanami. */
function alongMedian(a: KerbSample, b: KerbSample, placer: PropPlacer): void {
  if (!a.isMedian || Math.min(a.reach, b.reach) >= MIN_PLANTED_M) return;
  const [from, to] = [outward(a, a.reach), outward(b, b.reach)];
  const yaw = Math.atan2(to[1] - from[1], to[0] - from[0]);
  for (let n = Math.ceil(a.along / PIECE_M); n * PIECE_M < b.along; n++) {
    const share = (n * PIECE_M - a.along) / (b.along - a.along);
    stand([from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share], yaw, placer);
  }
}

/** Pagar besi merah pemisah jalan, seperti di percabangan Basuki Rahmat. */
export function addFences(edge: RoadEdge, roads: RoadIndex, placer: PropPlacer): void {
  if (!BIG_ROADS.has(edge.cls)) return;
  for (const run of ([1, -1] as const).flatMap((side) => raisedEdges(edge, side, roads)))
    for (let i = 1; i < run.length; i++) alongMedian(run[i - 1]!, run[i]!, placer);
  if (districtOf(edge.name) !== 'boulevard') return;
  const last = edgeLength(edge) - ISLAND.clearOfEndM;
  for (let along = ISLAND.clearOfEndM; along < last; along += PIECE_M) {
    const { p, heading } = kerbSpot(edge, along, -1, ISLAND.gapM);
    const beyond = kerbSpot(edge, along, -1, ISLAND.probeM).p;
    if (roads.clearance(beyond, ISLAND.probeM + 2) < ISLAND.clearM) stand(p, heading, placer);
  }
}
