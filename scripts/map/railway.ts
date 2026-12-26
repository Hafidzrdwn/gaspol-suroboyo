import { distance, inRect, oriented, simplifyRing } from './geometry';
import type { RoadIndex } from './junctions';
import { type OsmData, type OsmWay, toPoints } from './osm';
import type { Point, Rect } from './project';
import { beside, type Frame, frameAlong, offsetLine, type Station, stationsOf } from './roadLine';
import { type FlatArea, flatArea, isInAny } from './water';

/** Jalur layang satu-satunya di pusat kota. Jalur lain sejajar dengan tanah. */
const RAISED_LINE = 'Jalur Kereta Api Kalimas';
const STATION_M = 2;
/** Setengah lebar tanggul di permukaan tanah. */
export const MOUND_HALF_M = 2.4;
const ROAD_GAP_M = 0.7;
const MIN_MOUND_M = 6;
/** Setipis pilar aslinya di median Jalan Pahlawan. */
export const PIER = { everyM: 9, stepM: 0.25, aheadM: 0.6, halfM: 1.1, roadGapM: 0.05 } as const;

/** Potongan jalur: jembatan di atas jalan atau air, atau tanggul. */
export interface Span {
  stations: Station[];
  isOpen: boolean;
  /** Letak pilar, dalam meter di sepanjang jalur. */
  piers: number[];
}

export interface Railway {
  spans: Span[];
  /** Tapak tanggul dan pilar, tempat kendaraan dan benda lain tidak bisa lewat. */
  mounds: FlatArea[];
}

/** Ruas-ruas OSM disambung dari barat ke timur. */
function lineOf({ elements }: OsmData, zone: Rect): Point[] {
  const ways = elements
    .filter((e): e is OsmWay => e.type === 'way' && e.tags?.railway === 'rail')
    .filter(({ tags }) => tags?.name?.startsWith(RAISED_LINE))
    .map(({ geometry }) => toPoints(geometry))
    .map((line) => (line[0]![0] > line.at(-1)![0] ? line.reverse() : line))
    .sort((a, b) => a[0]![0] - b[0]![0]);
  const points = ways.flat().filter((p) => inRect(p, zone));
  return points.filter((p, i) => i === 0 || (p[0] > points[i - 1]![0] && distance(p, points[i - 1]!) > 0.2));
}

function splitSpans(stations: readonly Station[], isOver: (p: Point) => boolean): Span[] {
  const runs: Span[] = [];
  for (const [i, station] of stations.entries()) {
    const isOpen = isOver(station.at);
    const last = runs.at(-1);
    if (last?.isOpen === isOpen) last.stations.push(station);
    else runs.push({ stations: i > 0 ? [stations[i - 1]!, station] : [station], isOpen, piers: [] });
  }
  const lengthOf = ({ stations: s }: Span) => s.at(-1)!.along - s[0]!.along;
  return runs.reduce<Span[]>((spans, run) => {
    const last = spans.at(-1);
    const isOpen = run.isOpen || lengthOf(run) < MIN_MOUND_M;
    if (last?.isOpen === isOpen) last.stations.push(...run.stations.slice(1));
    else spans.push({ ...run, isOpen });
    return spans;
  }, []);
}

/** Letak dan arah di sepanjang satu potong jalur. */
export const frameOn = ({ stations }: Span, along: number): Frame =>
  frameAlong(
    stations.map(({ at }) => at),
    along - stations[0]!.along,
  );

/** Pilar hanya di tempat yang tidak dilewati kendaraan, misalnya median. */
function placePiers(span: Span, roads: RoadIndex, water: readonly FlatArea[]): FlatArea[] {
  const feet: FlatArea[] = [];
  const [first, end] = [span.stations[0]!.along, span.stations.at(-1)!.along];
  let last = first;
  for (let along = first; along < end - PIER.everyM; along += PIER.stepM) {
    if (along - last < PIER.everyM) continue;
    const frame = frameOn(span, along);
    const [ahead, aside] = [PIER.aheadM / 2, PIER.halfM];
    const foot = [
      beside(frame, -ahead, -aside),
      beside(frame, ahead, -aside),
      beside(frame, ahead, aside),
      beside(frame, -ahead, aside),
    ];
    if (!foot.every((p) => roads.clearance(p, 10) > PIER.roadGapM) || isInAny(frame.at, water)) continue;
    last = along;
    span.piers.push(along);
    feet.push(flatArea(foot));
  }
  return feet;
}

/** Jalur kereta layang yang melintasi Jalan Pahlawan dan Bubutan. Kosong di petak lain. */
export function readRailway(
  data: OsmData,
  zone: Rect,
  roads: RoadIndex,
  water: readonly FlatArea[],
): Railway {
  const line = lineOf(data, zone);
  if (line.length < 2) return { spans: [], mounds: [] };
  const isOver = (p: Point) => roads.clearance(p, 12) < MOUND_HALF_M + ROAD_GAP_M || isInAny(p, water);
  const spans = splitSpans(stationsOf(line, [], STATION_M), isOver);
  const mounds = spans.flatMap((span) => {
    if (span.isOpen) return placePiers(span, roads, water);
    const points = span.stations.map(({ at }) => at);
    const ring = [...offsetLine(points, -MOUND_HALF_M), ...offsetLine(points, MOUND_HALF_M).reverse()];
    return [flatArea(oriented(simplifyRing(ring, 0.05), true))];
  });
  return { spans, mounds };
}
