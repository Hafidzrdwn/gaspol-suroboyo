import { CityScene } from '../render/city/cityScene';
import type { SegmentGrid } from '../sim/collide';
import { ChunkStreamer } from '../world/chunkStreamer';
import { type CityMap, loadCityMap } from '../world/mapLoader';
import type { RoadHit } from '../world/roadIndex';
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
  streamer: ChunkStreamer;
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

function driveWorld(map: CityMap, streamer: ChunkStreamer): DriveWorld {
  const start = map.manifests.find((manifest) => manifest.start)?.start;
  if (!start) throw new Error('Titik mulai tidak ada di manifest peta');
  return {
    grid: map.walls,
    start,
    surfaceAt: (x, y) => map.roads.surfaceAt(x, y),
    recover({ x, y, yaw }) {
      const hit = map.roads.nearest(x, y);
      return hit ? poseOnRoad(hit, yaw, map.walls) : start;
    },
    visit: (x, y) => streamer.update(x, y),
    setReach(chunkRadius) {
      streamer.radius = chunkRadius;
    },
  };
}

/** Dinding, jalan, dan pemandangan pertama siap sebelum fungsi ini selesai. */
export async function loadCity(onProgress: (share: number) => void): Promise<City> {
  const map = await loadCityMap((share) => onProgress(share * MAP_SHARE));
  const scene = new CityScene(() => worldClock.hours());
  const streamer = new ChunkStreamer(map.chunks, scene, FIRST_VIEW_RADIUS);
  const world = driveWorld(map, streamer);
  await streamer.fill(world.start.x, world.start.y, FIRST_VIEW_RADIUS);
  onProgress(1);
  return { map, world, scene, streamer };
}
