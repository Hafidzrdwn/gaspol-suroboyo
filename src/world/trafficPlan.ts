import type { SignalPlan, TrafficRoad } from '../sim/traffic/clusters';
import type { RoadClass } from './mapFormat';
import type { SignalCrossing } from './mapLoader';
import type { Road } from './roadIndex';

/** Kecepatan wajar di jalan kota, dan seberapa utama jalannya. Jalan servis tidak dilewati. */
const CLASSES: Record<Exclude<RoadClass, 'service'>, { kmh: number; rank: number }> = {
  motorway: { kmh: 55, rank: 4 },
  trunk: { kmh: 48, rank: 4 },
  primary: { kmh: 46, rank: 4 },
  secondary: { kmh: 42, rank: 3 },
  tertiary: { kmh: 36, rank: 2 },
  unclassified: { kmh: 28, rank: 1 },
  residential: { kmh: 26, rank: 1 },
  living_street: { kmh: 16, rank: 0 },
};
const MS_PER_KMH = 1 / 3.6;

/** Jalan dan lampu merah dalam bentuk yang dibaca simulasi lalu lintas. */
export function trafficPlan(
  roads: readonly Road[],
  crossings: readonly SignalCrossing[],
): { roads: TrafficRoad[]; signals: SignalPlan[] } {
  const known = new Map<Road, TrafficRoad>();
  for (const road of roads) {
    if (road.cls === 'service') continue;
    const { kmh, rank } = CLASSES[road.cls];
    const { points, width, lanes, oneway, from, to } = road;
    known.set(road, { points, width, lanes, oneway, from, to, speedMs: kmh * MS_PER_KMH, rank });
  }
  return {
    roads: [...known.values()],
    signals: crossings.map(({ phases, approaches }) => ({
      phases,
      approaches: approaches.flatMap(({ road, ...rest }) => {
        const own = known.get(road);
        return own ? [{ ...rest, road: own }] : [];
      }),
    })),
  };
}
