import type { ChainKind } from '../../src/world/facades';
import { chunkFile, MAP_FORMAT_VERSION, type MapManifest } from '../../src/world/mapFormat';
import type { Area } from './areas';
import { addBambooMonument } from './bambooMonument';
import { addBarrier, addParapet } from './barriers';
import { addBikeLanes } from './bikeLanes';
import { addBuilding } from './buildingMesh';
import { BuildingStyles } from './buildingStyles';
import type { Building } from './buildings';
import { chainBuildings } from './chainShops';
import { ChunkMeshes } from './chunkMeshes';
import {
  bridgeRails,
  buildingWalls,
  fenceWalls,
  type Rail,
  type Side,
  shoreWalls,
  type Wall,
} from './colliders';
import { signalCrossings } from './crossings';
import { addCrossMarks } from './crossMarks';
import { encodeChunk } from './encodeChunk';
import { encodeColliders, encodeGraph } from './encodeNetwork';
import { freeSpotCheck } from './freeSpot';
import type { RoadIndex } from './junctions';
import { addKerbs } from './kerbs';
import {
  type LandmarkEntry,
  type PlaceEntry,
  resolvePlaces,
  resolveStart,
  type StartEntry,
} from './landmarks';
import { addLaneLines } from './laneLines';
import { centerOf, type OsmData } from './osm';
import { LEVEL_M, TINT } from './palette';
import { projectBounds, type Rect } from './project';
import type { Planted } from './propPlacer';
import { addProps } from './props';
import { readWorld, type World } from './readWorld';
import { addRoads } from './roadMesh';
import { orderRoads } from './roadOrder';
import type { RoadGraph } from './roads';
import { addRoughRoad } from './roughRoad';
import { addMurals, addShopSigns, chainFronts, officeFronts } from './shopSigns';
import { tradesByBuilding } from './shopTrades';
import { type PlacedSignal, placeSignals } from './signals';
import type { StreetNames } from './streetNames';
import { addTowers } from './towers';
import { addViaduct } from './viaduct';
import { addFlatArea, addGround, type FlatArea } from './water';

const SIDES: readonly Side[] = ['south', 'west', 'north', 'east'];

export interface AreaInput {
  area: Area;
  neighbors: Partial<Record<Side, string>>;
  data: OsmData;
  /** Titik lampu merah dari OSM, `null` kalau belum pernah diunduh. */
  signalData: OsmData | null;
  /** Tempat usaha dari OSM, `null` kalau belum pernah diunduh. */
  shopData: OsmData | null;
  /** Dipakai bersama semua petak. */
  names: StreetNames;
  landmarks: readonly LandmarkEntry[];
  places: readonly PlaceEntry[];
  start: StartEntry | null;
  /** Pohon di petak yang sudah dibangun. */
  across: readonly Planted[];
}

export interface AreaBuild {
  manifest: MapManifest;
  files: Map<string, Uint8Array>;
  zone: Rect;
  graph: RoadGraph;
  buildings: Building[];
  /** Gedung yang dibuang karena dilewati jalan. */
  blocked: Building[];
  water: FlatArea[];
  parks: FlatArea[];
  mounds: readonly FlatArea[];
  walls: Wall[];
  signals: PlacedSignal[];
  planted: Planted[];
  chains: ReadonlyMap<Building, ChainKind>;
  missingLandmarks: string[];
}

function collectWalls(
  input: AreaInput,
  world: Pick<AreaBuild, 'graph' | 'buildings' | 'water' | 'mounds'>,
  roads: RoadIndex,
) {
  const bounds = projectBounds(input.area.bounds);
  const rails = bridgeRails(world.graph, world.water, roads);
  const fences = SIDES.filter((side) => !input.neighbors[side]).flatMap((side) => fenceWalls(bounds, side));
  const seams = new Map(
    SIDES.flatMap((side) => {
      const neighbor = input.neighbors[side];
      return neighbor ? [[neighbor, fenceWalls(bounds, side)] as const] : [];
    }),
  );
  const shores = shoreWalls(world.water, roads);
  const railWalls = rails.map(({ wall }) => wall);
  const solids = [...world.buildings, ...world.mounds];
  const walls = [...buildingWalls(solids), ...shores, ...railWalls, ...fences];
  return { walls, seams, edges: { rails, fences, shores } };
}

/** Dinding rendah di tepi jembatan, di batas peta, dan di tepi air. */
interface EdgeWalls {
  rails: readonly Rail[];
  fences: readonly Wall[];
  shores: readonly Wall[];
}

function buildMeshes(
  { data, signalData, shopData, names, across }: AreaInput,
  world: World,
  edges: EdgeWalls,
  signals: readonly PlacedSignal[],
): { out: ChunkMeshes; planted: Planted[]; chains: AreaBuild['chains'] } {
  const out = new ChunkMeshes();
  addGround(out, world.zone, LEVEL_M.ground, TINT.grass);
  for (const park of world.parks) addFlatArea(out, 'ground', park, LEVEL_M.park, TINT.park);
  for (const pool of world.water) addFlatArea(out, 'water', pool, LEVEL_M.water, TINT.water);
  const orders = orderRoads(world.graph, world.roads);
  addRoads(out, world.graph, orders);
  addKerbs(out, world.graph, world.roads, orders);
  const reserved = addCrossMarks(out, signals, signalData, world.roads);
  addLaneLines(out, world.graph, world.roads, reserved);
  addBikeLanes(out, world.graph, world.roads, reserved);
  addRoughRoad(out, world.graph, world.roads);
  const trades = tradesByBuilding(world.buildings, shopData);
  const chains = chainBuildings(trades, world.roads);
  const styles = new BuildingStyles(world.buildings, world.roads, chains);
  addMurals(out, world.buildings, styles, world.roads);
  for (const building of world.buildings) addBuilding(out, building, styles.of(building));
  addShopSigns(out, world.buildings, styles, trades);
  for (const fence of edges.fences) addBarrier(out, fence);
  for (const rail of edges.rails) addParapet(out, rail);
  for (const span of world.spans) addViaduct(out, span);
  addTowers(out, world.zone);
  addBambooMonument(out, world.zone);
  const shops = chainFronts(world.buildings, styles);
  const offices = officeFronts(world.buildings, styles);
  const { shores } = edges;
  const planted = addProps(out, { data, signals, names, across, shops, offices, shores, ...world });
  return { out, planted, chains };
}

function findSignals({ signalData }: AreaInput, world: World): PlacedSignal[] {
  const mapped = signalData?.elements.filter(({ tags }) => tags?.highway === 'traffic_signals').map(centerOf);
  const site = { isFree: freeSpotCheck(world), roads: world.roads };
  return placeSignals(signalCrossings(world.graph, mapped ?? null), site);
}

export function assembleArea(input: AreaInput): AreaBuild {
  const world = readWorld(input);
  const { roads, landmarks, spans: _, ...shown } = world;
  const bounds = projectBounds(input.area.bounds);
  const { walls, seams, edges } = collectWalls(input, world, roads);
  const signals = findSignals(input, world);
  const { out, planted, chains } = buildMeshes(input, world, edges, signals);
  const chunks = [...out.chunks.values()];
  const files = new Map(chunks.map((chunk) => [chunkFile(chunk.cx, chunk.cy), encodeChunk(chunk)]));
  files.set('graph.gspl', encodeGraph(world.graph, signals));
  files.set('colliders.gspl', encodeColliders(walls, seams));
  const manifest: MapManifest = {
    version: MAP_FORMAT_VERSION,
    id: input.area.id,
    bounds,
    chunks: chunks.map(({ cx, cy }) => [cx, cy]),
    landmarks: landmarks.found,
    places: resolvePlaces(input.places, bounds),
    streets: input.names.list,
    start: input.start && resolveStart(input.start, roads, bounds),
  };
  return { ...shown, manifest, files, walls, signals, planted, chains, missingLandmarks: landmarks.missing };
}
