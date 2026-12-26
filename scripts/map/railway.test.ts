import { expect, test } from 'vitest';
import { insideRings } from './geometry';
import { RoadIndex } from './junctions';
import type { OsmData } from './osm';
import type { Point } from './project';
import { readRailway } from './railway';
import type { RoadEdge } from './roads';

const ZONE = { minX: -300, minY: -300, maxX: 300, maxY: 300 };
const ORIGIN = { lat: -7.259, lon: 112.742 };
const M_PER_DEG = 110_500;

const railTo = (name: string): OsmData => ({
  elements: [
    {
      type: 'way',
      id: 1,
      nodes: [1, 2],
      geometry: [-100, 100].map((x) => ({ lat: ORIGIN.lat, lon: ORIGIN.lon + x / M_PER_DEG })),
      tags: { railway: 'rail', name },
    },
  ],
});

const street: RoadEdge = {
  wayId: 7,
  from: 1,
  to: 2,
  points: [
    [0, -80],
    [0, 80],
  ],
  name: 'Jalan Pahlawan',
  cls: 'primary',
  surface: 'asphalt',
  bridge: false,
  covered: false,
  lanes: 4,
  oneway: true,
  width: 12,
};
const roads = new RoadIndex({ edges: [street], nodes: new Map() });

test('viaduk terbuka di atas jalan dan bertanggul padat di kedua sisinya', () => {
  const { spans, mounds } = readRailway(railTo('Jalur Kereta Api Kalimas - Sidotopo'), ZONE, roads, []);
  expect(spans.map(({ isOpen }) => isOpen)).toEqual([false, true, false]);
  const isSolid = (p: Point) => mounds.some(({ rings }) => insideRings(p, rings));
  expect([-5.9, 0, 5.9].map((x) => isSolid([x, 0]))).toEqual([false, false, false]);
  expect([-50, 50].map((x) => isSolid([x, 0]))).toEqual([true, true]);
});

test('rel lain yang sejajar tanah tidak menjadi tanggul', () => {
  expect(readRailway(railTo('Jalur Utama'), ZONE, roads, [])).toEqual({ spans: [], mounds: [] });
});
