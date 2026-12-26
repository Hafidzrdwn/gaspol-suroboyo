import { ChunkReader } from '../render/city/chunkReader';
import { CityScene } from '../render/city/cityScene';
import type { ReadyChunk } from '../render/city/readyChunk';
import { raiseTrees } from '../render/trees/raiseTrees';
import type { SegmentGrid } from '../sim/collide';
import { clearShare } from '../sim/raycast';
import { RoughRoad } from '../sim/roughRoad';
import { SolidGrid } from '../sim/solidProps';
import { ChunkStreamer } from '../world/chunkStreamer';
import { type CityMap, loadCityMap } from '../world/mapLoader';
import { loadModels } from '../world/modelLoader';
import { isInSite, placeSites, type Site } from '../world/placeSites';
import type { RoadHit } from '../world/roadIndex';
import { hasSidewalk, KERB_HEIGHT_M, walkwayM, YARD_HEIGHT_M } from '../world/roadTraits';
import { openRoads, RoadNetwork } from '../world/routeFinder';
import type { DriveWorld, Pose } from './driveSession';
import { worldClock } from './worldClock';

const FIRST_VIEW_RADIUS = 1;
/** Sebagian besar unduhan awal adalah graf dan dinding. */
const MAP_SHARE = 0.7;
const CLEAR_OF_WALL_M = 1.1;

export interface City {
  map: CityMap;
  world: DriveWorld;
  scene: CityScene;
  streamer: ChunkStreamer<ReadyChunk>;
  network: RoadNetwork;
  /** SPBU dan bengkel yang sudah dapat tempat di tepi jalan. */
  sites: Site[];
  /** Titik mulai bawaan, selalu di jaringan jalan utama. */
  start: Pose;
}

function nearWall(grid: SegmentGrid, x: number, y: number): boolean {
  let blocked = false;
  grid.forEachNear(x, y, ({ ax, ay, bx, by }) => {
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(x - ax - dx * t, y - ay - dy * t) < CLEAR_OF_WALL_M) blocked = true;
  });
  return blocked;
}

/** Lajur kiri jalan terdekat, searah jalan satu arah atau mengikuti arah hadap terakhir. */
export function poseOnRoad({ road, x, y, yaw }: RoadHit, facing: number, grid: SegmentGrid): Pose {
  const turned = !road.oneway && Math.cos(facing - yaw) < 0;
  const heading = turned ? yaw + Math.PI : yaw;
  const laneOffset = road.oneway ? (road.width - road.width / road.lanes) / 2 : road.width / 4;
  const [left, up] = [x - Math.sin(heading) * laneOffset, y + Math.cos(heading) * laneOffset];
  // Beberapa tapak gedung menjorok ke jalan, jadi sumbu jalan dipakai sebagai cadangan.
  return nearWall(grid, left, up) ? { x, y, yaw: heading } : { x: left, y: up, yaw: heading };
}

function startOf({ manifests }: CityMap): Pose {
  const start = manifests.find((manifest) => manifest.start)?.start;
  if (!start) throw new Error('Titik mulai tidak ada di manifest peta');
  return start;
}

function driveWorld(
  { map, sites, scene, streamer }: Pick<City, 'map' | 'sites' | 'scene' | 'streamer'>,
  { solids, rough }: { solids: SolidGrid; rough: RoughRoad },
  start: Pose,
): DriveWorld {
  const heightAt = (x: number, y: number) => {
    const hit = map.roads.nearest(x, y);
    if ((hit && hit.clearance <= 0) || sites.some((site) => isInSite(site, x, y))) return 0;
    const isSidewalk = hit && hit.clearance <= walkwayM(hit.road.name) && hasSidewalk(hit.road.cls);
    return isSidewalk ? KERB_HEIGHT_M : YARD_HEIGHT_M;
  };
  solids.groundAt = heightAt;
  solids.clearShare = (ax, ay, bx, by) => clearShare(map.walls, ax, ay, bx, by);
  return {
    grid: map.walls,
    solids,
    rough,
    start,
    surfaceAt(x, y) {
      const surface = map.roads.surfaceAt(x, y);
      return surface === 'dirt' && sites.some((site) => isInSite(site, x, y)) ? 'paving' : surface;
    },
    heightAt,
    recover({ x, y, yaw }) {
      const hit = map.roads.nearest(x, y);
      return hit ? poseOnRoad(hit, yaw, map.walls) : start;
    },
    visit(x, y, seconds) {
      streamer.update(x, y);
      scene.setClock(seconds);
    },
    setReach(chunkRadius) {
      streamer.radius = chunkRadius;
    },
    isLoading: () => streamer.isBusy,
  };
}

/**
 * Dinding, jalan, dan pemandangan pertama siap sebelum fungsi ini selesai.
 * `last` adalah posisi terakhir pemain, digeser ke lajur jalan terdekat.
 */
export async function loadCity(onProgress: (share: number) => void, last: Pose | null): Promise<City> {
  // Pohon dibuat di worker selama peta diunduh.
  const nursery = raiseTrees();
  const [map, models] = await Promise.all([
    loadCityMap((share) => onProgress(share * MAP_SHARE)),
    loadModels(),
  ]);
  const solids = new SolidGrid();
  const rough = new RoughRoad();
  const scene = new CityScene(() => worldClock.hours(), map.signals, solids, rough, models);
  // Tanpa gambar pun papan tetap ada, hanya polos.
  scene.loadSigns().catch(() => undefined);
  const start = startOf(map);
  const open = openRoads(
    map.allRoads,
    map.manifests.map(({ bounds }) => bounds),
  );
  const network = new RoadNetwork(open, map.roads.nearest(start.x, start.y)?.road.from ?? 0);
  const sites = placeSites(map, network);
  const streamer = new ChunkStreamer(map.chunks, scene, new ChunkReader(sites), FIRST_VIEW_RADIUS);
  const hit = last && map.roads.nearest(last.x, last.y);
  const world = driveWorld(
    { map, sites, scene, streamer },
    { solids, rough },
    hit ? poseOnRoad(hit, last.yaw, map.walls) : start,
  );
  await streamer.fill(world.start.x, world.start.y, FIRST_VIEW_RADIUS);
  scene.growTrees(await nursery);
  onProgress(1);
  return { map, world, scene, streamer, network, sites, start };
}
