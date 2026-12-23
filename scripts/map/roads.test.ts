import { expect, test } from 'vitest';
import { FIXTURE, FIXTURE_AREA } from './fixture';
import { mainGraphShare } from './junctions';
import { projectBounds } from './project';
import { buildRoadGraph } from './roads';

const zone = projectBounds(FIXTURE_AREA.bounds);

test('graf dipotong di persimpangan, bukan di titik lengkung', () => {
  const graph = buildRoadGraph(FIXTURE, zone);
  expect([...graph.nodes.keys()].sort()).toEqual([1, 2, 3, 4, 5, 7]);
  expect(graph.edges).toHaveLength(6);
  expect(mainGraphShare(graph)).toBe(1);
  const oneway = graph.edges.find(({ name }) => name === 'Jalan Searah');
  expect(oneway).toMatchObject({ from: 3, to: 5, oneway: true });
  expect(oneway?.points).toHaveLength(3);
  expect(graph.edges.filter(({ bridge }) => bridge)).toHaveLength(1);
});

test('jalan yang terpotong batas petak tersambung lewat ID yang sama', () => {
  const west = buildRoadGraph(FIXTURE, { ...zone, maxX: -50 });
  const east = buildRoadGraph(FIXTURE, { ...zone, minX: -50 });
  const cuts = [...west.nodes.keys()].filter((id) => id < 0);
  expect(cuts).toHaveLength(1);
  expect(east.nodes.get(cuts[0]!)).toEqual(west.nodes.get(cuts[0]!));
});

test('lebar satu lajur di jalan besar dihitung ulang dari jumlah lajur', () => {
  const widthsOf = (highway: string) => {
    const elements = FIXTURE.elements.map((element) =>
      element.type === 'way' && element.tags?.highway
        ? { ...element, tags: { ...element.tags, highway, width: '4', lanes: '4' } }
        : element,
    );
    return new Set(buildRoadGraph({ ...FIXTURE, elements }, zone).edges.map(({ width }) => width));
  };
  expect([...widthsOf('primary')]).toEqual([12.8]);
  expect([...widthsOf('living_street')]).toEqual([4]);
});
