import type { ChainKind } from '../../src/world/facades';
import { hasSidewalk } from '../../src/world/roadTraits';
import { AdvertPlacer } from './adverts';
import { addBambooPark, isAtBambooPark, isBambooPark } from './bambooPark';
import { parkInFront } from './chainShops';
import type { ChunkMeshes } from './chunkMeshes';
import type { Wall } from './colliders';
import { type District, districtOf } from './districts';
import { addFences } from './fences';
import { addMarketBoard } from './flowerStreet';
import { addFootbridges } from './footbridges';
import { freeSpotCheck, type OpenLand } from './freeSpot';
import { FurniturePlacer } from './furniture';
import { addGangFences } from './gangFences';
import { distance, hash01, lerpPoint } from './geometry';
import { addGraveyard, isGraveyard } from './graveyard';
import { KampungPlacer } from './kampung';
import { addMemorialPark, isAtMemorial, isMemorial } from './memorialPark';
import { addOfficeYard } from './officeYards';
import type { OsmData } from './osm';
import type { Point } from './project';
import { type Planted, PropPlacer } from './propPlacer';
import type { Deck } from './river';
import { addRiverRails } from './riverRails';
import type { RoadEdge, RoadGraph } from './roads';
import { type PlacedSignal, polesOf } from './signals';
import type { Front } from './signHanger';
import type { StreetNames } from './streetNames';
import { TrafficSignPlacer } from './trafficSigns';
import { addMedianPlants, addParkTrees, addStreetTrees, addTaggedTrees, addYardTrees } from './trees';
import { Variety } from './variety';
import type { FlatArea } from './water';
import { addYardWalls } from './yardWalls';

const LAMP_EVERY_M = 34;
/** Lampu berlengan ganda dipasang lebih rapat, di kedua sisi. */
const TWIN_LAMP_EVERY_M = 21;
const LAMP_OFFSET_M = 0.7;
/** 1 tiang oranye Basuki Rahmat, 2 tiang perak berlengan ganda di Pemuda sampai Balai Kota, 3 tiang hitam di Pahlawan. */
const LAMP_FORMS: Partial<Record<District, number>> = { boulevard: 1, civic: 2, garden: 2, memorial: 3 };
/** Kerucut parkir berjajar tiga di tepi trotoar. */
const CONES_EVERY_M = 60;
const CONES_CHANCE = 0.3;
const CONE_OFFSET_M = 0.5;
const CONE_ROW_M = 1.4;
const OLD_HOUSE_NEAR_M = 14;
const BUSY = new Set(['trunk', 'primary', 'secondary', 'tertiary']);

export interface PropWorld extends OpenLand {
  data: OsmData;
  graph: RoadGraph;
  parks: readonly FlatArea[];
  /** Tiang lampu merah dipasang lebih dulu. */
  signals: readonly PlacedSignal[];
  names: StreetNames;
  /** Dinding depan minimarket, restoran, dan kafe. */
  shops: ReadonlyArray<{ front: Front; kind: ChainKind }>;
  /** Muka gedung kantor di koridor yang berhalaman. */
  offices: readonly Front[];
  banks: { shores: readonly Wall[]; decks: readonly Deck[] };
  /** Pohon di petak yang sudah dibangun. */
  across: readonly Planted[];
}

/** Mengunjungi titik di tepi jalan pada jarak tetap, bergantian kiri dan kanan. */
function alongRoad(
  edge: RoadEdge,
  every: number,
  offset: number,
  visit: (p: Point, yaw: number, n: number) => void,
) {
  let walked = 0;
  let n = 0;
  edge.points.slice(1).forEach((b, i) => {
    const a = edge.points[i]!;
    const length = distance(a, b);
    const yaw = Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (; (n + 0.5) * every < walked + length; n++) {
      const [x, y] = lerpPoint(a, b, ((n + 0.5) * every - walked) / length);
      const side = n % 2 === 0 ? 1 : -1;
      const reach = side * (edge.width / 2 + offset);
      visit([x - Math.sin(yaw) * reach, y + Math.cos(yaw) * reach], yaw - (side * Math.PI) / 2, n);
    }
    walked += length;
  });
}

function addCones(edge: RoadEdge, placer: PropPlacer): void {
  alongRoad(edge, CONES_EVERY_M, CONE_OFFSET_M, (p, yaw, n) => {
    if (hash01(edge.wayId, n + 499) > CONES_CHANCE) return;
    for (const along of [-CONE_ROW_M, 0, CONE_ROW_M])
      placer.cone([p[0] - Math.sin(yaw) * along, p[1] + Math.cos(yaw) * along], CONE_OFFSET_M - 0.2);
  });
}

/** Deret rumah lama menempel ke trotoar, tanpa halaman berpagar. */
const isBesideOldHouse = (p: Point, buildings: PropWorld['buildings']) =>
  buildings.some(
    ({ look, rings }) =>
      look?.kind === 'oldHouse' && rings[0]!.some((corner) => distance(corner, p) < OLD_HOUSE_NEAR_M),
  );

/** Rambu dan papan lebih dulu, lalu iklan. Lampu jalan dan pohon mengisi sisanya. */
function addSigns(
  out: ChunkMeshes,
  { graph, signals, names }: PropWorld,
  placer: PropPlacer,
  kampung: KampungPlacer,
): void {
  const traffic = new TrafficSignPlacer(out, placer, names);
  const adverts = new AdvertPlacer(out, placer);
  for (const signal of signals) traffic.crossing(signal);
  for (const signal of signals) traffic.namePlates(signal);
  for (const edge of graph.edges) if (BUSY.has(edge.cls)) traffic.line(edge);
  for (const edge of graph.edges) kampung.line(edge);
  for (const edge of graph.edges) adverts.line(edge);
}

export function addProps(out: ChunkMeshes, world: PropWorld): Planted[] {
  const { graph, roads, parks, signals } = world;
  const poles = polesOf(signals).map(({ x, y }): Point => [x, y]);
  const isFree = freeSpotCheck(world);
  const placer = new PropPlacer(out, isFree, poles, world.across);
  addRiverRails(world.banks, roads, placer);
  addTaggedTrees(world.data, placer);
  const walkable = graph.edges.filter(({ cls }) => hasSidewalk(cls));
  const kampung = new KampungPlacer(out, placer, isFree, graph);
  addFootbridges(out, world, placer, isFree);
  addMarketBoard(out, placer);
  addSigns(out, world, placer, kampung);
  const tenants = new Variety();
  for (const front of world.offices) addOfficeYard(out, front, placer, tenants);
  for (const { front, kind } of world.shops) parkInFront(front, kind, placer);
  for (const edge of walkable) {
    const district = districtOf(edge);
    const lamp = (district && LAMP_FORMS[district]) ?? 0;
    const everyM = lamp >= 2 ? TWIN_LAMP_EVERY_M : LAMP_EVERY_M;
    alongRoad(edge, everyM, LAMP_OFFSET_M, (p, yaw) => placer.lamp(p, yaw, LAMP_OFFSET_M - 0.2, lamp));
    addFences(edge, roads, placer);
    addMedianPlants(edge, roads, placer);
    addStreetTrees(edge, placer);
    if (BUSY.has(edge.cls)) addCones(edge, placer);
  }
  const isWalled = (p: Point) =>
    isAtMemorial(p, parks) || isAtBambooPark(p, parks) || isBesideOldHouse(p, world.buildings);
  for (const park of parks) if (isGraveyard(park)) addGraveyard(park, placer);
  parks.forEach((park, i) => {
    if (isMemorial(park)) addMemorialPark(park, placer);
    else if (isBambooPark(park)) addBambooPark(park, roads, placer);
    else addParkTrees(park, i, placer);
  });
  for (const edge of walkable) {
    addYardWalls(edge, roads, placer, isWalled);
    addYardTrees(edge, placer);
  }
  for (const edge of graph.edges) addGangFences(edge, placer);
  // Perabot mengisi ruang yang tersisa di antara tiang dan pohon.
  const furniture = new FurniturePlacer(out, placer, roads);
  for (const edge of graph.edges) furniture.line(edge);
  for (const park of parks) if (!isGraveyard(park) && !isBambooPark(park)) furniture.park(park);
  return placer.planted;
}
