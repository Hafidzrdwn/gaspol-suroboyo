import type { Area } from './areas';
import { type AreaBuild, assembleArea } from './assembleArea';
import type { OsmData, OsmElement } from './osm';
import { project } from './project';
import { StreetNames } from './streetNames';

type Metres = readonly [x: number, y: number];

const [zeroX, zeroY] = project(0, 0);
const [unitX, unitY] = project(1, 1);
const toLatLon = ([x, y]: Metres) => ({
  lat: (y - zeroY) / (unitY - zeroY),
  lon: (x - zeroX) / (unitX - zeroX),
});

const NODES: Record<number, Metres> = {
  1: [-150, 0],
  2: [0, 0],
  3: [150, 0],
  4: [0, -150],
  5: [0, 150],
  6: [150, 100],
  7: [0, -60],
};

const road = (id: number, nodes: number[], tags: Record<string, string>): OsmElement => ({
  type: 'way',
  id,
  nodes,
  geometry: nodes.map((node) => toLatLon(NODES[node]!)),
  tags,
});

function box(
  id: number,
  [x, y]: Metres,
  width: number,
  depth: number,
  tags: Record<string, string>,
): OsmElement {
  const corners: Metres[] = [
    [x, y],
    [x + width, y],
    [x + width, y + depth],
    [x, y + depth],
    [x, y],
  ];
  return {
    type: 'way',
    id,
    nodes: corners.map((_, i) => id * 10 + i),
    geometry: corners.map(toLatLon),
    tags,
  };
}

export const FIXTURE_AREA: Area = {
  id: 'fixture',
  bounds: {
    south: toLatLon([0, -200]).lat,
    west: toLatLon([-200, 0]).lon,
    north: toLatLon([0, 200]).lat,
    east: toLatLon([200, 0]).lon,
  },
};

/** Dua jalan bersilang, satu jalan satu arah, satu jembatan, dan tiga gedung. */
export const FIXTURE: OsmData = {
  elements: [
    road(1, [1, 2, 3], { highway: 'primary', name: 'Jalan Timur', lanes: '4' }),
    road(2, [7, 2, 5], { highway: 'residential', name: 'Jalan Utara' }),
    road(3, [5, 6, 3], { highway: 'secondary', name: 'Jalan Searah', oneway: '-1' }),
    road(4, [4, 7], { highway: 'residential', name: 'Jalan Utara', bridge: 'yes' }),
    box(10, [30, 30], 10, 10, { building: 'yes' }),
    box(11, [-40, 25], 12, 20, { building: 'yes', 'building:levels': '3' }),
    box(12, [60, -5], 10, 10, { building: 'yes', name: 'Di Tengah Jalan' }),
    box(20, [-180, -120], 360, 30, { natural: 'water' }),
  ],
};

export const buildFixture = (): AreaBuild =>
  assembleArea({
    area: FIXTURE_AREA,
    neighbors: {},
    data: FIXTURE,
    signalData: null,
    shopData: null,
    names: new StreetNames(),
    landmarks: [],
    across: [],
    places: [],
    start: { road: 'Jalan Timur', ...toLatLon(NODES[2]!) },
  });
