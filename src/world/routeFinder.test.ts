import { expect, test } from 'vitest';
import type { Road } from './roadIndex';
import { openRoads, RoadNetwork } from './routeFinder';

const CORNERS = [
  [0, 0],
  [100, 0],
  [100, 100],
  [0, 100],
] as const;

const road = (from: number, to: number, oneway: boolean): Road => ({
  name: `Jalan ${from}${to}`,
  cls: 'secondary',
  width: 8,
  lanes: 2,
  oneway,
  bridge: false,
  from,
  to,
  points: [...CORNERS[from]!, ...CORNERS[to]!],
});

test('rute memutar kalau jalan langsungnya satu arah dari arah sebaliknya', () => {
  const loop = [road(0, 1, true), road(1, 2, false), road(2, 3, false), road(3, 0, false)];
  const network = new RoadNetwork(loop, 0);
  const west = network.nearest(20, 0)!;
  const east = network.nearest(80, 0)!;
  expect(network.route(west, east)?.lengthM).toBeCloseTo(60);
  const back = network.route(east, west)!;
  expect(back.lengthM).toBeCloseTo(340);
  expect(back.points.slice(0, 4)).toEqual([80, 0, 100, 0]);
  expect(back.points.slice(-2)).toEqual([20, 0]);
});

test('rute tidak menembus pagar batas peta', () => {
  const beyond = { ...road(0, 1, false), points: [0, 0, 50, -40, 100, 0] };
  const roads = [beyond, road(1, 2, false), road(2, 3, false), road(3, 0, false)];
  const area = { minX: 0, minY: 0, maxX: 100, maxY: 100 };
  const network = new RoadNetwork(openRoads(roads, [area]), 0);
  const route = network.route(network.nearest(0, 20)!, network.nearest(100, 20)!)!;
  expect(route.lengthM).toBeCloseTo(260);
  expect(Math.min(...route.points)).toBeGreaterThanOrEqual(0);
});
