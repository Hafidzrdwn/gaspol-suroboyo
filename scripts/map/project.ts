import type { GeoBounds } from './areas';

const ORIGIN_LAT = -7.259;
const ORIGIN_LON = 112.742;
const M_PER_DEG_LAT = 110592;
const M_PER_DEG_LON = Math.cos((ORIGIN_LAT * Math.PI) / 180) * 111320;

export type Point = readonly [x: number, y: number];

export interface Rect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const project = (lat: number, lon: number): Point => [
  (lon - ORIGIN_LON) * M_PER_DEG_LON,
  (lat - ORIGIN_LAT) * M_PER_DEG_LAT,
];

export function projectBounds(bounds: GeoBounds): Rect {
  const [minX, minY] = project(bounds.south, bounds.west);
  const [maxX, maxY] = project(bounds.north, bounds.east);
  return { minX, minY, maxX, maxY };
}

export function growBounds(bounds: GeoBounds, metres: number): GeoBounds {
  const lat = metres / M_PER_DEG_LAT;
  const lon = metres / M_PER_DEG_LON;
  return {
    south: bounds.south - lat,
    west: bounds.west - lon,
    north: bounds.north + lat,
    east: bounds.east + lon,
  };
}
