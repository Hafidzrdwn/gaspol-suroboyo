import { expect, test } from 'vitest';
import { signalCrossings } from './crossings';
import { RoadIndex } from './junctions';
import type { Point } from './project';
import type { RoadEdge, RoadGraph } from './roads';
import { isDoubled, placeSignals, polesOf } from './signals';

const NODES = new Map<number, Point>([
  [1, [0, 0]],
  [2, [0, 14]],
  [3, [-120, 0]],
  [4, [120, 0]],
  [5, [-120, 14]],
  [6, [120, 14]],
  [7, [0, -120]],
  [8, [0, 134]],
]);

function road(from: number, to: number, oneway: boolean, lanes: number): RoadEdge {
  const points = [NODES.get(from)!, NODES.get(to)!];
  const kind = { cls: 'primary', name: 'Jalan Uji', wayId: from * 10 + to } as const;
  return {
    ...kind,
    from,
    to,
    points,
    lanes,
    oneway,
    width: lanes * 3.2,
    surface: 'asphalt',
    bridge: false,
    covered: false,
  };
}

/** Jalan bermedian (dua jalur searah) memotong jalan dua arah: dua simpul, satu persimpangan. */
const GRAPH: RoadGraph = {
  nodes: NODES,
  edges: [
    road(4, 1, true, 3),
    road(1, 3, true, 3),
    road(5, 2, true, 3),
    road(2, 6, true, 3),
    road(7, 1, false, 2),
    road(1, 2, false, 2),
    road(2, 8, false, 2),
  ],
};
const site = { isFree: () => true, roads: new RoadIndex(GRAPH) };

test('persimpangan bermedian mendapat satu lampu untuk tiap arah datang', () => {
  const crossings = signalCrossings(GRAPH, null);
  expect(crossings).toHaveLength(1);
  const [signal] = placeSignals(crossings, site);
  expect(signal!.phases).toBe(2);
  expect(signal!.approaches).toHaveLength(4);
  const poles = polesOf([signal!]);
  expect(poles.filter(({ hasArm }) => hasArm)).toHaveLength(2);
  expect(poles.some((a, i) => poles.some((b, j) => j > i && isDoubled(a, b)))).toBe(false);
  const westbound = signal!.approaches.find(({ edge }) => edge.from === 4)!;
  expect(westbound.pole!.y).toBeLessThan(-westbound.edge.width / 2);
  // Setengah jalan melintang 3,2 m, lalu zebra dan celahnya.
  expect(westbound.stopAlongM).toBeCloseTo(120 - 3.5 - 5.2, 0);
  expect(westbound.turns).toEqual({ left: true, straight: true, right: true });
});

test('titik OSM memilih persimpangan, dan tiang tanpa tempat sah tidak dipasang', () => {
  expect(signalCrossings(GRAPH, [[500, 500]])).toHaveLength(0);
  const crossings = signalCrossings(GRAPH, [[4, 6]]);
  expect(crossings).toHaveLength(1);
  const [signal] = placeSignals(crossings, { ...site, isFree: () => false });
  expect(signal!.approaches).toHaveLength(4);
  expect(polesOf([signal!])).toHaveLength(0);
});
