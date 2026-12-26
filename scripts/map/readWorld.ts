import type { AreaBuild, AreaInput } from './assembleArea';
import { blocksRoad, parseBuildings, withoutIndoorService } from './buildings';
import { withGardenHeight } from './districtSearch';
import { rectOf } from './geometry';
import { RoadIndex } from './junctions';
import { isLandmarkFootprint, resolveLandmarks } from './landmarks';
import { growBounds, type Point, projectBounds, type Rect } from './project';
import { type Railway, readRailway } from './railway';
import { buildRoadGraph } from './roads';
import { trimToRoads } from './trimToRoads';
import { type FlatArea, isInAny, parseParks, parseWater } from './water';

const MARGIN_M = 60;

/** Petak ditambah selimut 60 m, kecuali di sisi yang bersambung dengan petak lain. */
function zoneOf({ area, neighbors }: AreaInput): Rect {
  const own = projectBounds(area.bounds);
  const wide = projectBounds(growBounds(area.bounds, MARGIN_M));
  return {
    minX: neighbors.west ? own.minX : wide.minX,
    minY: neighbors.south ? own.minY : wide.minY,
    maxX: neighbors.east ? own.maxX : wide.maxX,
    maxY: neighbors.north ? own.maxY : wide.maxY,
  };
}

const middleOf = (ring: readonly Point[]): Point => {
  const { minX, minY, maxX, maxY } = rectOf(ring);
  return [(minX + maxX) / 2, (minY + maxY) / 2];
};

export type World = Pick<AreaBuild, 'zone' | 'graph' | 'buildings' | 'blocked' | 'water' | 'parks'> & {
  roads: RoadIndex;
  spans: Railway['spans'];
  mounds: readonly FlatArea[];
  landmarks: ReturnType<typeof resolveLandmarks>;
};

export function readWorld(input: AreaInput): World {
  const { data } = input;
  const zone = zoneOf(input);
  const landmarks = resolveLandmarks(data, input.landmarks);
  const footprints = parseBuildings(data, zone);
  const graph = withoutIndoorService(buildRoadGraph(data, zone), footprints);
  const roads = new RoadIndex(graph);
  // Landmark yang belum punya model khusus sementara memakai rupa dari `data/buildings.json`.
  const ordinary = footprints.filter(
    (building) => building.look !== undefined || !isLandmarkFootprint(building, landmarks),
  );
  const water = parseWater(data, zone);
  const { spans, mounds } = readRailway(data, zone, roads, water);
  const blocked = ordinary.filter((building) => blocksRoad(building, roads));
  const buildings = ordinary
    .filter((building) => !blocked.includes(building))
    .flatMap((building) => trimToRoads(building, roads))
    .filter(({ rings }) => !isInAny(middleOf(rings[0]!), mounds))
    .map((building) => withGardenHeight(building, roads));
  const parks = parseParks(data, zone);
  return { spans, mounds, zone, graph, roads, landmarks, buildings, blocked, water, parks };
}
