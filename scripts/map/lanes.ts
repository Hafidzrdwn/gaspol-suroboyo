import type { RoadClass } from '../../src/world/mapFormat';
import type { OsmData, OsmWay } from './osm';
import type { RoadEdge } from './roads';

const MIN_LANE_M = 2.5;
/** Jumlah lajur untuk jalan tanpa tag `lanes`. */
const USUAL_LANES: Record<RoadClass, { oneway: number; twoway: number }> = {
  motorway: { oneway: 3, twoway: 4 },
  trunk: { oneway: 3, twoway: 4 },
  primary: { oneway: 3, twoway: 4 },
  secondary: { oneway: 3, twoway: 2 },
  tertiary: { oneway: 2, twoway: 2 },
  unclassified: { oneway: 1, twoway: 2 },
  residential: { oneway: 1, twoway: 2 },
  living_street: { oneway: 1, twoway: 1 },
  service: { oneway: 1, twoway: 1 },
};

type Tags = Record<string, string>;

export const isOneway = (tags: Tags) =>
  ['yes', '-1', '1', 'true'].includes(tags.oneway ?? '') || tags.junction === 'roundabout';

const streetKey = (tags: Tags) => `${tags.highway}|${isOneway(tags)}|${tags.name}`;

/** Jumlah lajur yang paling sering dipakai tiap jalan bernama, untuk ruasnya yang tidak bertag. */
export function laneBookOf({ elements }: OsmData): (tags: Tags) => number {
  const votes = new Map<string, Map<number, number>>();
  for (const { type, tags, nodes } of elements as OsmWay[]) {
    const lanes = Number.parseInt(tags?.lanes ?? '', 10);
    if (type !== 'way' || !tags?.name || !lanes) continue;
    const count = votes.get(streetKey(tags)) ?? new Map<number, number>();
    votes.set(streetKey(tags), count.set(lanes, (count.get(lanes) ?? 0) + nodes.length));
  }
  return (tags) => {
    const count = votes.get(streetKey(tags));
    return count ? [...count].reduce((best, vote) => (vote[1] > best[1] ? vote : best))[0] : 0;
  };
}

export function usualLanes(cls: RoadClass, tags: Tags, width: number): number {
  if (tags.highway?.endsWith('_link')) return 1;
  const usual = USUAL_LANES[cls][isOneway(tags) ? 'oneway' : 'twoway'];
  return Math.max(1, Math.min(usual, Math.floor(width / MIN_LANE_M)));
}

/** Lajur untuk arah `from` ke `to`, selalu di sisi kiri. Lajur ganjil diberikan ke arah ini. */
export const forwardLanes = ({ oneway, lanes }: Pick<RoadEdge, 'oneway' | 'lanes'>) =>
  oneway ? lanes : Math.ceil(lanes / 2);

export const laneWidth = ({ width, lanes }: Pick<RoadEdge, 'width' | 'lanes'>) => width / lanes;

/** Jumlah lajur yang datang lewat ujung akhir (`atEnd`) atau ujung awal jalan. */
export const lanesInto = (edge: RoadEdge, atEnd: boolean) =>
  atEnd ? forwardLanes(edge) : edge.lanes - forwardLanes(edge);
