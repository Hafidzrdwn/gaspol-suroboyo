export interface GeoBounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

export interface Area {
  id: string;
  bounds: GeoBounds;
}

export const AREAS: readonly Area[] = [
  { id: 'pusat-a', bounds: { south: -7.2665, west: 112.7335, north: -7.2545, east: 112.7525 } },
  { id: 'pusat-b', bounds: { south: -7.2545, west: 112.7335, north: -7.244, east: 112.7525 } },
  { id: 'pusat-c', bounds: { south: -7.2725, west: 112.7335, north: -7.2665, east: 112.7525 } },
];
