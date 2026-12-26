import type { PlaceKind } from '../sim/services';
import { fromSite, SITE_SETBACK_M, type Site } from '../world/placeSites';
import { type Pose, poseOnRoad } from '../world/roadPose';
import { SITE_LAYOUTS } from '../world/siteLayout';
import { applySettings } from './applySettings';
import type { City } from './city';
import { Drive } from './drive';
import { Guide } from './guide';
import { Hints } from './hints';
import { watchBorder } from './mapBorder';
import { RoadHelp } from './roadHelp';
import { RoadSignWatcher } from './roadSign';
import { changeSettings, lastDrive, rememberCamera, savedVehicle, settings, startAutosave } from './saveGame';
import { VEHICLES, type VehicleEntry } from './vehicles';

export interface Spot {
  id: string;
  name: string;
  kind: 'landmark' | PlaceKind;
  x: number;
  y: number;
}

/** Derek tetap berangkat walau pemandangan di bengkel belum selesai dimuat. */
const TOW_WAIT_MS = 3000;
/** Di depan pintu bengkel, masih di dalam petaknya. */
const TOWED_AHEAD_M = 2;

export interface CityGame {
  city: City;
  drive: Drive;
  guide: Guide;
  hints: Hints;
  help: RoadHelp;
  spots: Spot[];
  /** Memindahkan pemain ke jalan terdekat dari tujuan. `false` kalau petanya gagal dimuat. */
  travel(to: { x: number; y: number }): Promise<boolean>;
  /** Mengganti kendaraan di jalan terdekat, dengan bensin dan kondisi terakhirnya. */
  changeVehicle(entry: VehicleEntry): void;
  close(): void;
}

/** Tujuan rute adalah jalan masuknya, bukan tengah petak. */
function entrance(site: Site): Spot {
  const [x, y] = fromSite(site, SITE_LAYOUTS[site.form].depth / 2 + SITE_SETBACK_M, 0);
  return { id: site.id, name: site.name, kind: site.kind, x, y };
}

const spotsOf = ({ map, sites }: City): Spot[] => [
  ...map.manifests.flatMap(({ landmarks }) =>
    landmarks.map(({ id, name, x, y }) => ({ id, name, x, y, kind: 'landmark' as const })),
  ),
  ...sites.map(entrance),
];

function useVehicle(drive: Drive, entry: VehicleEntry): void {
  if (entry !== drive.vehicle) drive.chooseVehicle(entry);
  const record = savedVehicle(entry.spec.id);
  if (!record) return;
  const { energy, condition } = record;
  Object.assign(drive.session.state, { energy, condition: { ...condition } });
}

function changeVehicle(drive: Drive, entry: VehicleEntry): void {
  useVehicle(drive, entry);
  drive.recover();
  drive.onPause();
  // Memicu ulang pengaturan yang berbeda per kelas kendaraan, misalnya gigi manual.
  changeSettings({});
}

function restoreVehicle(drive: Drive): void {
  const last = lastDrive();
  const entry = VEHICLES.find(({ spec }) => spec.id === last?.vehicleId);
  if (entry) useVehicle(drive, entry);
}

const isReachable = ({ streamer }: City, { x, y }: Pose): Promise<boolean> =>
  streamer.fill(x, y, 1).then(
    () => true,
    () => false,
  );

async function towedTo(city: City, workshop: Site): Promise<Pose> {
  const [x, y] = fromSite(workshop, TOWED_AHEAD_M, 0);
  const pose = { x, y, yaw: workshop.yaw };
  await Promise.race([isReachable(city, pose), new Promise((done) => setTimeout(done, TOW_WAIT_MS))]);
  return pose;
}

/** Semua yang mengikuti pemain tiap frame selama berkendara. */
function keepUpdated(
  drive: Drive,
  sign: RoadSignWatcher,
  warnAtBorder: ReturnType<typeof watchBorder>,
  { guide, hints, help }: Pick<CityGame, 'guide' | 'hints' | 'help'>,
): void {
  drive.onTick = (dt) => {
    const { visual } = drive.session;
    sign.update(visual, dt);
    warnAtBorder(visual);
    guide.update(visual, dt);
    hints.update(drive.input.control, dt);
    help.update(drive.session, drive.input.isActing, dt);
  };
  drive.onCamera = (mode) => {
    rememberCamera(drive.session.spec.cls, mode);
    hints.used('camera');
  };
}

/** Menyatukan kota dengan penunjuk arah, papan jalan, petunjuk, dan simpanan. */
export function openCityGame(canvas: HTMLCanvasElement, city: City): CityGame {
  const { map, streamer, network, sites, world } = city;
  const drive = new Drive(canvas, city.scene, world);
  restoreVehicle(drive);
  const guide = new Guide(network);
  const sign = new RoadSignWatcher((x, y) => map.roads.nearest(x, y)?.road.name ?? '');
  sign.reset(world.start);
  const hints = new Hints(settings.peek().hintsDone, () => changeSettings({ hintsDone: true }));
  let isClosed = false;
  const help = new RoadHelp(sites, async (workshop) => {
    const pose = await towedTo(city, workshop);
    if (isClosed) return;
    drive.moveTo(pose);
    sign.reset(pose);
  });
  keepUpdated(drive, sign, watchBorder(map), { guide, hints, help });
  const stops = [applySettings(drive), startAutosave(drive)];
  return {
    city,
    drive,
    guide,
    hints,
    help,
    spots: spotsOf(city),
    async travel(to) {
      const hit = network.hitNear(to.x, to.y);
      const pose = hit && poseOnRoad(hit, drive.session.visual.yaw, map.walls);
      if (!pose || !(await isReachable(city, pose)) || isClosed) return false;
      drive.moveTo(pose);
      sign.reset(pose);
      return true;
    },
    changeVehicle: (entry) => changeVehicle(drive, entry),
    close() {
      isClosed = true;
      for (const stop of stops) stop();
      guide.clear();
      help.clear();
      streamer.close();
      drive.dispose();
    },
  };
}
