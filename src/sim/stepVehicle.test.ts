import { expect, test } from 'vitest';
import { createImpact, resolveWalls, SegmentGrid } from './collide';
import { sedulur15 } from './specs/sedulur15';
import { semanggi110 } from './specs/semanggi110';
import { createVehicle, stepVehicle } from './stepVehicle';
import type { ControlInput, StepContext, VehicleSpec, VehicleState } from './types';

const ctx: StepContext = { dt: 1 / 120, surface: 'asphalt', autoShift: true };
const idle: ControlInput = { steer: 0, throttle: 0, brake: 0, handbrake: false, clutch: 0, shift: 0 };
const kmh = (s: VehicleState) => s.speed * 3.6;

function run(
  spec: VehicleSpec,
  s: VehicleState,
  input: Partial<ControlInput>,
  seconds: number,
  each?: (t: number) => boolean,
): number {
  for (let t = 0; t < seconds; t += ctx.dt) {
    stepVehicle(spec, s, { ...idle, ...input }, ctx);
    if (each?.(t)) return t;
  }
  return seconds;
}
const between = (label: string, v: number, lo: number, hi: number) => {
  expect(v, label).toBeGreaterThanOrEqual(lo);
  expect(v, label).toBeLessThanOrEqual(hi);
};

test('mobil: akselerasi, top speed, rem', () => {
  const s = createVehicle(sedulur15);
  between(
    'mobil 0-100 (s)',
    run(sedulur15, s, { throttle: 1 }, 60, () => kmh(s) >= 100),
    9,
    14,
  );
  run(sedulur15, s, { throttle: 1 }, 60);
  between('mobil top speed (km/j)', kmh(s), 160, 195);
  s.speed = 100 / 3.6;
  const x = s.x;
  run(sedulur15, s, { brake: 1 }, 10, () => s.speed <= 0.3);
  between('mobil rem 100-0 (m)', s.x - x, 36, 50);
});

test('matic: akselerasi dan top speed', () => {
  const s = createVehicle(semanggi110);
  between(
    'matic 0-60 (s)',
    run(semanggi110, s, { throttle: 1 }, 60, () => kmh(s) >= 60),
    5.5,
    10,
  );
  run(semanggi110, s, { throttle: 1 }, 60);
  between('matic top speed (km/j)', kmh(s), 85, 105);
});

for (const [spec, v] of [
  [sedulur15, 50],
  [sedulur15, 100],
  [semanggi110, 40],
  [semanggi110, 80],
] as const) {
  test(`${spec.id} menikung penuh di ${v} km/j tetap stabil`, () => {
    const s = createVehicle(spec);
    s.speed = v / 3.6;
    s.gear = 3;
    run(spec, s, { steer: 1, throttle: 0.4 }, 4);
    between(`${spec.id}@${v} radius (m)`, Math.abs(s.speed / s.yawRate), 2, 110);
    between(`${spec.id}@${v} slip (m/s)`, Math.abs(s.slip), 0, 1);
    between(`${spec.id}@${v} lean (derajat)`, Math.abs(s.lean) * 57.3, 0, 42);
    run(spec, s, {}, 1);
    between(`${spec.id}@${v} yaw sisa`, Math.abs(s.yawRate), 0, 0.05);
  });
}

test('putar balik mobil muat di jalan 12 m', () => {
  const s = createVehicle(sedulur15);
  s.speed = 3;
  run(sedulur15, s, { steer: 1, throttle: 0.05 }, 3);
  between('radius putar mobil (m)', Math.abs(s.speed / s.yawRate), 3, 6);
});

test('rem tangan membuat ekor mobil geser', () => {
  const s = createVehicle(sedulur15);
  s.speed = 60 / 3.6;
  s.gear = 2;
  run(sedulur15, s, { steer: 1, handbrake: true }, 0.8);
  between('slip rem tangan (m/s)', Math.abs(s.slip), 1.5, 9);
});

test('mundur dibatasi', () => {
  const s = createVehicle(sedulur15);
  run(sedulur15, s, { brake: 1 }, 10);
  between('mundur (m/s)', s.speed, -5.2, -4);
  run(sedulur15, s, { throttle: 1 }, 5);
  expect(s.speed).toBeGreaterThan(3);
});

test('bensin habis: tidak bisa menambah laju', () => {
  const s = createVehicle(semanggi110);
  let minutes = 0;
  while (s.energy > 0 && minutes < 120) {
    run(semanggi110, s, { throttle: 0.6 }, 60);
    minutes++;
  }
  between('tangki matic (menit, gas 60%)', minutes, 18, 40);
  run(semanggi110, s, { throttle: 1 }, 90);
  expect(s.speed).toBeLessThan(0.5);
});

test('manual: mesin tertahan di limiter tanpa oper gigi', () => {
  const s = createVehicle(sedulur15);
  for (let i = 0; i < 120 * 20; i++)
    stepVehicle(sedulur15, s, { ...idle, throttle: 1 }, { ...ctx, autoShift: false });
  between('gigi 1 mentok (km/j)', kmh(s), 40, 60);
  expect(s.gear).toBe(1);
});

test('tidak pernah tembus dinding, tidak ada NaN', () => {
  const wall = (ax: number, ay: number, bx: number, by: number) => ({ ax, ay, bx, by });
  const grid = new SegmentGrid([
    wall(-40, -40, 40, -40),
    wall(40, -40, 40, 40),
    wall(40, 40, -40, 40),
    wall(-40, 40, -40, -40),
    wall(-5, 0, 5, 0),
  ]);
  const impact = createImpact();
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (const spec of [sedulur15, semanggi110]) {
    const s = createVehicle(spec, -20, -20);
    let input = { ...idle };
    for (let i = 0; i < 120 * 300; i++) {
      if (i % 60 === 0)
        input = {
          ...idle,
          steer: rnd() * 2 - 1,
          throttle: rnd(),
          brake: rnd() > 0.8 ? 1 : 0,
          handbrake: rnd() > 0.9,
        };
      stepVehicle(spec, s, input, ctx);
      resolveWalls(spec, s, grid, impact);
      if (!Number.isFinite(s.x + s.y + s.speed + s.slip + s.yaw))
        throw new Error(`${spec.id} menghasilkan NaN`);
      if (Math.abs(s.x) >= 40.5 || Math.abs(s.y) >= 40.5)
        throw new Error(`${spec.id} keluar di ${s.x},${s.y}`);
    }
  }
});

test('biaya CPU per langkah', () => {
  const segs = Array.from({ length: 40000 }, (_, i) => ({
    ax: (i % 200) * 10,
    ay: Math.floor(i / 200) * 10,
    bx: (i % 200) * 10 + 6,
    by: Math.floor(i / 200) * 10,
  }));
  const grid = new SegmentGrid(segs);
  const s = createVehicle(sedulur15, 1000, 1005);
  const impact = createImpact();
  const t0 = performance.now();
  for (let i = 0; i < 120000; i++) {
    stepVehicle(sedulur15, s, { ...idle, throttle: 0.3, steer: 0.5 }, ctx);
    resolveWalls(sedulur15, s, grid, impact);
  }
  between('mikrodetik per langkah', (performance.now() - t0) / 120, 0, 60);
});
