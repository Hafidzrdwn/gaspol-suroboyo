import { expect, test } from 'vitest';
import { createRide, stepRide } from './ride';
import { type BumpKind, RoughRoad } from './roughRoad';
import { semanggi110 } from './specs/semanggi110';
import { createVehicle, stepVehicle } from './stepVehicle';

const DT = 1 / 120;
const COAST = { steer: 0, throttle: 0, brake: 0, handbrake: false, clutch: 0, shift: 0 } as const;

/** Melewati satu rintangan 6 m di depan. Rodanya sedikit di kanan titik tengahnya. */
function driveOver(kind: BumpKind, kmh: number) {
  const road = new RoughRoad();
  road.add('chunk', [{ kind, x: 6, y: 0.2, yaw: 0, halfLengthM: 0.45, halfWidthM: 0.6 }]);
  const state = createVehicle(semanggi110);
  state.speed = kmh / 3.6;
  const ride = createRide();
  let crossed = 0;
  let highest = 0;
  let deepest = 0;
  let dip = 0;
  for (let i = 0; i < 480 && state.x < 12; i++) {
    stepVehicle(semanggi110, state, COAST, { dt: DT, surface: 'asphalt', autoShift: true });
    if (road.cross(semanggi110, state, true)) crossed++;
    stepRide(ride, road, semanggi110, state, DT);
    highest = Math.max(highest, ride.heave);
    dip = Math.min(dip, ride.dip);
    for (const ahead of [0.63, -0.63]) {
      const surface = Math.max(0, road.heightUnder(semanggi110, state, ahead));
      deepest = Math.max(deepest, surface - ride.heave - ahead * Math.sin(ride.nose));
    }
  }
  return { state, crossed, highest, deepest, dip };
}

test('polisi tidur dan lubang aman kalau pelan', () => {
  for (const [kind, kmh] of [
    ['speedBump', 18],
    ['pothole', 28],
    ['patch', 90],
  ] as const) {
    const { state, crossed } = driveOver(kind, kmh);
    expect(crossed).toBe(1);
    expect(state.condition).toEqual({ engine: 1, tires: 1, body: 1 });
    expect(state.yaw).toBeCloseTo(0, 5);
  }
});

test('diterjang kencang merusak, melontarkan, dan menarik setir ke arah lubang', () => {
  const bump = driveOver('speedBump', 60);
  expect(bump.state.condition.body).toBeLessThan(0.98);
  expect(bump.highest).toBeGreaterThan(driveOver('speedBump', 15).highest);
  const hole = driveOver('pothole', 60);
  expect(hole.state.condition.tires).toBeLessThan(0.97);
  expect(hole.state.yaw).toBeGreaterThan(0.02);
});

test('roda tidak pernah tenggelam ke aspal, badannya yang amblas di lubang', () => {
  for (const kind of ['speedBump', 'pothole', 'patch'] as const)
    for (const kmh of [10, 40, 80]) expect(driveOver(kind, kmh).deepest).toBeLessThan(0.001);
  expect(driveOver('pothole', 30).dip).toBeLessThan(-0.02);
});
