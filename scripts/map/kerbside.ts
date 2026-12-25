import type { RoadClass } from '../../src/world/mapFormat';
import type { Point } from './project';
import { beside, frameAlong } from './roadLine';
import type { RoadEdge } from './roads';

export const BIG_ROADS: ReadonlySet<RoadClass> = new Set(['trunk', 'primary', 'secondary']);

/** Titik di tepi kiri pengendara. `heading` arah lajunya di sisi itu. */
export interface KerbSpot {
  p: Point;
  heading: number;
}

/** Jalan searah hanya punya satu tepi kiri. Sisi satunya biasanya median. */
export const leftSides = ({ oneway }: RoadEdge): ReadonlyArray<1 | -1> => (oneway ? [1] : [1, -1]);

/** `gap` jarak dari tepi aspal. */
export function kerbSpot(edge: RoadEdge, along: number, side: 1 | -1, gap: number): KerbSpot {
  const frame = frameAlong(edge.points, along);
  return {
    p: beside(frame, 0, side * (edge.width / 2 + gap)),
    heading: side === 1 ? frame.heading : frame.heading + Math.PI,
  };
}
