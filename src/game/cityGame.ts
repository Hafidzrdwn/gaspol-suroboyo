import { RoadNetwork } from '../world/routeFinder';
import { applySettings } from './applySettings';
import { type City, poseOnRoad } from './city';
import { Drive } from './drive';
import type { Pose } from './driveSession';
import { Guide } from './guide';
import { Hints } from './hints';
import { RoadSignWatcher } from './roadSign';
import { changeSettings, lastDrive, rememberCamera, settings, startAutosave } from './saveGame';
import { VEHICLES } from './vehicles';

export interface Spot {
  id: string;
  name: string;
  kind: 'landmark' | 'fuel' | 'repair';
  x: number;
  y: number;
}

export interface CityGame {
  city: City;
  drive: Drive;
  guide: Guide;
  hints: Hints;
  spots: Spot[];
  /** Memindahkan pemain ke jalan terdekat dari tujuan. `false` kalau petanya gagal dimuat. */
  travel(to: { x: number; y: number }): Promise<boolean>;
  close(): void;
}

const spotsOf = ({ map }: City): Spot[] => [
  ...map.manifests.flatMap(({ landmarks }) =>
    landmarks.map(({ id, name, x, y }) => ({ id, name, x, y, kind: 'landmark' as const })),
  ),
  ...map.manifests.flatMap(({ places }) =>
    places.map(({ id, name, x, y, kind }) => ({ id, name, x, y, kind })),
  ),
];

function restoreVehicle(drive: Drive): void {
  const last = lastDrive();
  const entry = VEHICLES.find(({ spec }) => spec.id === last?.vehicleId);
  if (!last || !entry) return;
  if (entry !== drive.vehicle) drive.chooseVehicle(entry);
  const { energy, condition } = last.record;
  Object.assign(drive.session.state, { energy, condition: { ...condition } });
}

const isReachable = ({ streamer }: City, { x, y }: Pose): Promise<boolean> =>
  streamer.fill(x, y, 1).then(
    () => true,
    () => false,
  );

/** Menyatukan kota dengan penunjuk arah, papan jalan, petunjuk, dan simpanan. */
export function openCityGame(canvas: HTMLCanvasElement, city: City): CityGame {
  const { map, streamer, start, world } = city;
  const network = new RoadNetwork(map.allRoads, map.roads.nearest(start.x, start.y)?.road.from ?? 0);
  const drive = new Drive(canvas, city.scene, world);
  restoreVehicle(drive);
  const guide = new Guide(network);
  const sign = new RoadSignWatcher((x, y) => map.roads.nearest(x, y)?.road.name ?? '');
  sign.reset(world.start);
  const hints = new Hints(settings.peek().hintsDone, () => changeSettings({ hintsDone: true }));
  drive.onTick = (dt) => {
    const { visual } = drive.session;
    sign.update(visual, dt);
    guide.update(visual, dt);
    hints.update(drive.input.control, dt);
  };
  drive.onCamera = (mode) => {
    rememberCamera(drive.session.spec.cls, mode);
    hints.used('camera');
  };
  const stops = [applySettings(drive), startAutosave(drive)];
  let isClosed = false;
  return {
    city,
    drive,
    guide,
    hints,
    spots: spotsOf(city),
    async travel(to) {
      const hit = network.hitNear(to.x, to.y);
      const pose = hit && poseOnRoad(hit, drive.session.visual.yaw, map.walls);
      if (!pose || !(await isReachable(city, pose)) || isClosed) return false;
      drive.moveTo(pose);
      sign.reset(pose);
      return true;
    },
    close() {
      isClosed = true;
      for (const stop of stops) stop();
      guide.clear();
      streamer.close();
      drive.dispose();
    },
  };
}
