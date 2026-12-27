import { expect, test } from 'vitest';
import { WATER_LEVEL_M } from '../sim/basin';
import { SegmentGrid } from '../sim/collide';
import type { PlungePhase } from '../sim/plunge';
import { type Solid, SolidGrid } from '../sim/solidProps';
import { sedulur15 } from '../sim/specs/sedulur15';
import { semanggi110 } from '../sim/specs/semanggi110';
import type { ControlInput, VehicleSpec } from '../sim/types';
import { readRiver } from '../world/river';
import { type Road, RoadIndex } from '../world/roadIndex';
import { poseOnShore } from '../world/roadPose';
import { DriveSession } from './driveSession';
import type { DriveWorld } from './driveWorld';
import { STEP_S } from './loop';

const COAST: ControlInput = { steer: 0, throttle: 0, brake: 0, handbrake: false, clutch: 0, shift: 0 };
const RAIL_X = 19.8;
const road = (bridge: boolean, points: number[]): Road => ({
  name: 'Jalan Uji',
  cls: 'secondary',
  width: 8,
  lanes: 2,
  oneway: false,
  bridge,
  from: 1,
  to: 2,
  points,
});

const rail = (index: number): Solid => ({
  key: 'pagar',
  index,
  kind: 'railing',
  form: 0,
  x: RAIL_X,
  y: (index - 20) * 1.6,
  yaw: Math.PI / 2,
  scale: 1,
  knock: null,
  bend: null,
});

/** Sungai dari x = 20 sampai 60, dengan pagar di tepinya dan jembatan di y = 100. */
function riverside(): DriveWorld {
  const walls = new SegmentGrid([]);
  const river = readRiver([[20, -200, 60, -200, 60, 200, 20, 200]], [[18, 94, 62, 94, 62, 106, 18, 106]]);
  const roads = new RoadIndex([road(false, [0, -200, 0, 200]), road(true, [10, 100, 70, 100])]);
  const solids = new SolidGrid();
  solids.add(
    'pagar',
    Array.from({ length: 41 }, (_, i) => rail(i)),
  );
  const start = { x: 0, y: 0, yaw: 0 };
  return {
    grid: walls,
    solids,
    river,
    start,
    surfaceAt: () => 'asphalt',
    recover: () => start,
    rescue: (from) => poseOnShore({ roads, walls, river }, from) ?? start,
  };
}

/** Meluncur tegak lurus ke pagar, mencatat tiap babak yang dilewati. */
function chargeAt(spec: VehicleSpec, kmh: number, seconds: number) {
  const session = new DriveSession(riverside(), spec);
  session.state.speed = kmh / 3.6;
  const phases: PlungePhase[] = ['dry'];
  let [lowest, farthest] = [0, 0];
  for (let t = 0; t < seconds; t += STEP_S) {
    session.step(COAST);
    const { phase, z } = session.river.plunge;
    if (phase !== phases.at(-1)) phases.push(phase);
    lowest = Math.min(lowest, z);
    farthest = Math.max(farthest, session.state.x);
  }
  return { session, phases, lowest, farthest };
}

test('mobil 30 km/jam tertahan pagar', () => {
  const { phases, farthest } = chargeAt(sedulur15, 30, 6);
  expect(phases).toEqual(['dry']);
  expect(farthest).toBeLessThan(RAIL_X);
});

test('mobil 90 km/jam menjebol pagar, mengapung, tenggelam, lalu diangkat ke jalan dengan mesin rusak', () => {
  const { session, phases, lowest } = chargeAt(sedulur15, 90, 16);
  expect(phases).toEqual(['dry', 'air', 'afloat', 'sinking', 'sunk', 'dry']);
  expect(lowest).toBeLessThan(WATER_LEVEL_M - 1.5);
  expect(Math.abs(session.state.x)).toBeLessThan(4);
  expect(session.state.condition.engine).toBeLessThanOrEqual(0.2);
  expect(session.river.isHolding).toBe(false);
});

test('motor kencang tertahan pagar, tapi pengendaranya terlempar ke sungai lalu kembali', () => {
  const slow = chargeAt(semanggi110, 30, 0.5 + RAIL_X / 8);
  expect(slow.session.river.flight).toBeNull();
  const { session, phases } = chargeAt(semanggi110, 90, 1.2);
  expect(phases).toEqual(['dry']);
  expect(session.river.flight).not.toBeNull();
  for (let t = 0; t < 9; t += STEP_S) session.step(COAST);
  expect(session.river.isHolding).toBe(false);
  expect(session.state).toMatchObject({ x: 0, y: 0, speed: 0 });
});

test('di atas jembatan kendaraan tidak jatuh', () => {
  const session = new DriveSession(riverside(), sedulur15);
  session.respawn({ x: 40, y: 100, yaw: 0 });
  for (let t = 0; t < 1; t += STEP_S) session.step(COAST);
  expect(session.river.isFalling).toBe(false);
});
