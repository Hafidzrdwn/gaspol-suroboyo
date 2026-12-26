import { expect, test } from 'vitest';
import { insideRings } from './geometry';
import { fillEmptyLots } from './infill';
import { RoadIndex } from './junctions';
import type { Point } from './project';
import type { RoadEdge } from './roads';
import { flatArea } from './water';

const ZONE = { minX: -100, minY: -100, maxX: 100, maxY: 100 };
const lane: RoadEdge = {
  wayId: 5,
  from: 1,
  to: 2,
  points: [
    [-60, 0],
    [60, 0],
  ],
  name: 'Gang Uji',
  cls: 'living_street',
  surface: 'paving',
  bridge: false,
  covered: false,
  lanes: 1,
  oneway: false,
  width: 2,
};
const square = (x: number, y: number, size: number): Point[] => [
  [x, y],
  [x + size, y],
  [x + size, y + size],
  [x, y + size],
];
const fill = (edge: RoadEdge, open: Point[][] = []) => {
  const graph = { edges: [edge], nodes: new Map() };
  const built = [{ rings: [square(-10, 2, 12)] }];
  return fillEmptyLots({ zone: ZONE, graph, roads: new RoadIndex(graph), built, open: open.map(flatArea) });
};

test('rumah pengisi berderet di kedua sisi gang tanpa menyentuh jalan, gedung, atau tetangganya', () => {
  const homes = fill(lane);
  const corners = homes.flatMap(({ rings }) => rings[0]!);
  expect(homes.length).toBeGreaterThan(25);
  expect(corners.some(([, y]) => y > 0) && corners.some(([, y]) => y < 0)).toBe(true);
  expect(corners.every(([, y]) => Math.abs(y) > 1.5)).toBe(true);
  expect(corners.some((p) => insideRings(p, [square(-10, 2, 12)]))).toBe(false);
  for (const home of homes)
    for (const other of homes)
      if (home !== other) expect(home.rings[0]!.some((p) => insideRings(p, other.rings))).toBe(false);
});

test('lapangan dan jalan besar tidak ditutupi rumah pengisi', () => {
  const field = square(-60, 1, 120);
  expect(fill(lane, [field]).every(({ rings }) => rings[0]!.every(([, y]) => y < 0))).toBe(true);
  expect(fill({ ...lane, cls: 'secondary' })).toEqual([]);
});

test('Jalan Kayoon berderet kios bunga di kedua sisi, di belakang trotoarnya', () => {
  const kiosks = fill({ ...lane, cls: 'secondary', name: 'Jalan Kayoon', width: 6.4 });
  expect(kiosks.length).toBeGreaterThan(25);
  expect(kiosks.every(({ look }) => look?.kind === 'flowerKiosk')).toBe(true);
  expect(kiosks.every(({ rings }) => rings[0]!.every(([, y]) => Math.abs(y) > 6.2))).toBe(true);
});
