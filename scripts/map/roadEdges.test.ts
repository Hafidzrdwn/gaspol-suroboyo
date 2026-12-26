import { expect, test } from 'vitest';
import type { MeshLayer } from '../../src/world/mapFormat';
import type { Building } from './buildings';
import { ChunkMeshes } from './chunkMeshes';
import { RoadIndex } from './junctions';
import { raisedEdges } from './kerbLine';
import { addLaneLines } from './laneLines';
import type { Point } from './project';
import { orderRoads } from './roadOrder';
import type { RoadEdge, RoadGraph } from './roads';
import { trimToRoads } from './trimToRoads';

function road(wayId: number, ends: [Point, Point], traits: Partial<RoadEdge>): RoadEdge {
  const place = { wayId, from: wayId * 10, to: wayId * 10 + 1, points: ends, name: `Jalan ${wayId}` };
  const kind = { cls: 'primary', surface: 'asphalt', bridge: false, covered: false } as const;
  const lanes = traits.lanes ?? 4;
  return { ...place, ...kind, lanes, oneway: true, width: lanes * 3.2, ...traits };
}

const graphOf = (...edges: RoadEdge[]): RoadGraph => ({
  edges,
  nodes: new Map(
    edges.flatMap(({ from, to, points }) => [[from, points[0]!] as const, [to, points[1]!] as const]),
  ),
});

/** Letak semua titik satu lapisan. Chunk yang dipakai berpusat di (128, 128). */
function pointsOf(out: ChunkMeshes, layer: MeshLayer): Point[] {
  return [...out.chunks.values()].flatMap(({ cx, cy, layers }) => {
    const { position = [] } = layers.get(layer) ?? {};
    return Array.from(
      { length: position.length / 3 },
      (_, i): Point => [position[i * 3]! + (cx + 0.5) * 256, position[i * 3 + 1]! + (cy + 0.5) * 256],
    );
  });
}

test('empat lajur searah punya tiga garis lajur, dan tidak ada yang melintasi simpang', () => {
  const main = road(
    1,
    [
      [10, 100],
      [240, 100],
    ],
    { lanes: 4 },
  );
  const cross = road(
    2,
    [
      [120, 20],
      [120, 200],
    ],
    { lanes: 4 },
  );
  const graph = graphOf(main, cross);
  const out = new ChunkMeshes();
  addLaneLines(out, graph, new RoadIndex(graph), new Map());
  const marks = pointsOf(out, 'marking');
  const inner = marks.filter(([x, y]) => x < 100 && Math.abs(y - 100) < 5);
  expect(new Set(inner.map(([, y]) => Math.round((y - 100) / 3.2)))).toEqual(new Set([-1, 0, 1]));
  expect(marks.filter(([x, y]) => Math.abs(x - 120) < 6 && Math.abs(y - 100) < 6)).toEqual([]);
});

test('kerb terputus di mulut jalan lain, dan dua jalan searah berbagi median', () => {
  const south = road(
    1,
    [
      [10, 100],
      [240, 100],
    ],
    {},
  );
  const north = road(
    2,
    [
      [240, 115.8],
      [10, 115.8],
    ],
    {},
  );
  const alley = road(
    3,
    [
      [120, 20],
      [120, 100],
    ],
    { cls: 'residential', lanes: 2, width: 6 },
  );
  const roads = new RoadIndex(graphOf(south, north, alley));
  const open = raisedEdges(south, -1, roads);
  expect(open).toHaveLength(2);
  expect(open.flat().some(({ base: [x] }) => Math.abs(x - 120) < 3)).toBe(false);
  const median = raisedEdges(south, 1, roads).flat();
  expect(median.every(({ isMedian, reach }) => isMedian && Math.abs(reach - 1.5) < 0.1)).toBe(true);
});

test('jalan setingkat yang bertumpuk punya urutan berbeda, dan jalan kecil selalu di bawah', () => {
  const main = road(
    1,
    [
      [10, 100],
      [240, 100],
    ],
    {},
  );
  const cross = road(
    2,
    [
      [120, 20],
      [120, 200],
    ],
    {},
  );
  const alley = road(
    3,
    [
      [60, 20],
      [60, 200],
    ],
    { cls: 'service', lanes: 1 },
  );
  const graph = graphOf(main, cross, alley);
  const orders = orderRoads(graph, new RoadIndex(graph));
  const [first, second, low] = [main, cross, alley].map((edge) => orders.get(edge)!.over) as [
    number,
    number,
    number,
  ];
  expect(first).not.toBe(second);
  expect(low).toBeLessThan(orders.get(main)!.under);
  expect(orders.get(main)!.under).toBeLessThan(Math.min(first, second));
});

test('dinding yang menjorok ke aspal dimundurkan, gedung lain tidak berubah', () => {
  const main = road(
    1,
    [
      [10, 100],
      [240, 100],
    ],
    {},
  );
  const roads = new RoadIndex(graphOf(main));
  const buildingAt = (south: number): Building => {
    const ring: Point[] = [
      [50, south],
      [70, south],
      [70, 130],
      [50, 130],
    ];
    return {
      id: 'way/1',
      seed: 1,
      name: '',
      rings: [ring],
      area: 20 * (130 - south),
      height: 6,
      isGuessed: false,
    };
  };
  const [trimmed] = trimToRoads(buildingAt(103), roads);
  expect(Math.min(...trimmed!.rings[0]!.map((p) => roads.clearance(p)))).toBeGreaterThan(0);
  expect(trimmed!.area).toBeLessThan(540);
  expect(trimToRoads(buildingAt(110), roads)).toEqual([buildingAt(110)]);
});
