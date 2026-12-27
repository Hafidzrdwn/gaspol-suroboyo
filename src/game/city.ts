import { ChunkReader } from '../render/city/chunkReader';
import { CityScene } from '../render/city/cityScene';
import type { ReadyChunk } from '../render/city/readyChunk';
import { BotBoxes } from '../render/traffic/botBoxes';
import { raiseTrees } from '../render/trees/raiseTrees';
import { isVoid, WATER_LEVEL_M } from '../sim/basin';
import { clearShare } from '../sim/raycast';
import { RoughRoad } from '../sim/roughRoad';
import { SolidGrid } from '../sim/solidProps';
import { ChunkStreamer } from '../world/chunkStreamer';
import { type CityMap, loadCityMap } from '../world/mapLoader';
import { loadModels } from '../world/modelLoader';
import { isInSite, placeSites, type Site } from '../world/placeSites';
import type { Zone } from '../world/roadIndex';
import { type Pose, poseOnRoad, poseOnShore } from '../world/roadPose';
import { KERB_HEIGHT_M, YARD_HEIGHT_M } from '../world/roadTraits';
import { openRoads, RoadNetwork } from '../world/routeFinder';
import { CityTraffic } from './cityTraffic';
import type { DriveWorld } from './driveWorld';
import { worldClock } from './worldClock';

const FIRST_VIEW_RADIUS = 1;
const MAX_SEED = 2 ** 31;
/** Sebagian besar unduhan awal adalah graf dan dinding. */
const MAP_SHARE = 0.7;
/** Benda yang jatuh ke Kalimas hilang di bawah permukaannya. */
const SUNKEN_M = WATER_LEVEL_M - 0.8;
const ZONE_HEIGHT_M: Record<Zone, number> = { road: 0, walk: KERB_HEIGHT_M, yard: YARD_HEIGHT_M };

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

function startOf({ manifests }: CityMap): Pose {
  const start = manifests.find((manifest) => manifest.start)?.start;
  if (!start) throw new Error('Titik mulai tidak ada di manifest peta');
  return start;
}

function driveWorld(
  { map, sites, scene, streamer }: Pick<City, 'map' | 'sites' | 'scene' | 'streamer'>,
  { solids, rough, traffic }: { solids: SolidGrid; rough: RoughRoad; traffic: CityTraffic },
  start: Pose,
): DriveWorld {
  const heightAt = (x: number, y: number) =>
    sites.some((site) => isInSite(site, x, y)) ? 0 : ZONE_HEIGHT_M[map.roads.zoneAt(x, y)];
  solids.groundAt = (x, y) => (isVoid(map.river, x, y, 0) ? SUNKEN_M : heightAt(x, y));
  solids.clearShare = (ax, ay, bx, by) => clearShare(map.walls, ax, ay, bx, by);
  const boxes = new BotBoxes(scene.scene);
  return {
    grid: map.walls,
    solids,
    rough,
    river: map.river,
    traffic,
    start,
    surfaceAt(x, y) {
      const surface = map.roads.surfaceAt(x, y);
      return surface === 'dirt' && sites.some((site) => isInSite(site, x, y)) ? 'paving' : surface;
    },
    heightAt,
    dustAt: (x, y) => map.roads.dustAt(x, y),
    recover({ x, y, yaw }) {
      const hit = map.roads.nearest(x, y);
      return hit ? poseOnRoad(hit, yaw, map.walls) : start;
    },
    rescue: (from) => poseOnShore(map, from) ?? start,
    visit(x, y, seconds) {
      streamer.update(x, y);
      scene.setClock(seconds);
      boxes.show(traffic.bots, traffic.blendAt(seconds));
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
  const scene = new CityScene(
    () => worldClock.hours(),
    () => worldClock.temperatureC(),
    map.signals,
    solids,
    rough,
    models,
  );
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
  const from = hit ? poseOnRoad(hit, last.yaw, map.walls) : start;
  const firstView = streamer.fill(from.x, from.y, FIRST_VIEW_RADIUS);
  // Jalur lalu lintas disusun selagi pemandangan pertama diunduh.
  const traffic = new CityTraffic(open, map, Math.floor(Math.random() * MAX_SEED));
  const world = driveWorld({ map, sites, scene, streamer }, { solids, rough, traffic }, from);
  await firstView;
  scene.growTrees(await nursery);
  onProgress(1);
  return { map, world, scene, streamer, network, sites, start };
}
