import { expect, test } from 'vitest';
import { createImpact, resolveWalls, SegmentGrid } from './collide';
import { applyImpact } from './damage';
import { shouldFall, startFall, stepFall } from './fall';
import { driveForce } from './powertrain';
import { sedulur15 } from './specs/sedulur15';
import { semanggi110 } from './specs/semanggi110';
import { createVehicle } from './stepVehicle';
import type { ControlInput, StepContext, VehicleSpec } from './types';

const ctx: StepContext = { dt: 1 / 120, surface: 'asphalt', autoShift: true };
const fullThrottle: ControlInput = { steer: 0, throttle: 1, brake: 0, handbrake: false, clutch: 0, shift: 0 };
const wallAhead = new SegmentGrid([{ ax: 1.6, ay: -10, bx: 1.6, by: 10 }]);

function hitWallAhead(spec: VehicleSpec, speed: number) {
  const s = createVehicle(spec, spec.cls === 'bike' ? 0.8 : 0);
  s.speed = speed;
  const impact = createImpact();
  resolveWalls(spec, s, wallAhead, impact);
  applyImpact(s.condition, impact);
  return { s, impact };
}

test('tumbukan pelan tidak merusak', () => {
  const { s, impact } = hitWallAhead(sedulur15, 2);
  expect(impact.speed).toBeCloseTo(2);
  expect(s.condition).toEqual({ engine: 1, tires: 1, body: 1 });
});

test('tumbukan depan merusak mesin dan bodi, bukan ban', () => {
  const { s, impact } = hitWallAhead(sedulur15, 13.5);
  expect(impact.side).toBe('front');
  expect(s.condition.body).toBeCloseTo(1 - 0.5 ** 1.3);
  expect(s.condition.engine).toBeCloseTo(1 - 0.6 * 0.5 ** 1.3);
  expect(s.condition.tires).toBe(1);
});

test('motor jatuh di atas ambang lalu siap bangkit setelah 1,4 detik', () => {
  const slow = hitWallAhead(semanggi110, 4.4);
  expect(shouldFall(semanggi110, slow.s, slow.impact)).toBe(false);
  const { s, impact } = hitWallAhead(semanggi110, 4.6);
  expect(shouldFall(semanggi110, s, impact)).toBe(true);
  startFall(s);
  let seconds = ctx.dt;
  while (!stepFall(s, ctx.dt)) seconds += ctx.dt;
  expect(seconds).toBeCloseTo(1.4, 1);
});

test('bensin habis menghentikan tenaga', () => {
  const s = createVehicle(semanggi110);
  expect(driveForce(semanggi110, s, fullThrottle, ctx)).toBeGreaterThan(0);
  s.energy = 0;
  expect(driveForce(semanggi110, s, fullThrottle, ctx)).toBe(0);
});
