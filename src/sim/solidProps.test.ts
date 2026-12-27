import { expect, test } from 'vitest';
import { createImpact } from './collide';
import { createPlace, placeAlong } from './knock';
import { type Solid, SolidGrid } from './solidProps';
import type { SolidKind } from './solidRules';
import { sedulur15 } from './specs/sedulur15';
import { semanggi110 } from './specs/semanggi110';
import { createVehicle } from './stepVehicle';
import type { VehicleSpec } from './types';

const STEP_S = 1 / 120;

/** Melaju lurus tanpa gas dari 10 m sebelum benda sampai 2 detik kemudian. */
function driveInto(kind: SolidKind, spec: VehicleSpec, speed: number, yaw = 0) {
  const grid = new SolidGrid();
  const solid: Solid = {
    key: 'a',
    index: 0,
    kind,
    form: 0,
    x: 10,
    y: 0,
    yaw,
    scale: 1,
    knock: null,
    bend: null,
  };
  grid.add('a', [solid]);
  const s = createVehicle(spec);
  s.speed = speed;
  const impact = createImpact();
  let hardest = 0;
  let struck = impact.struck;
  for (let t = 0; t < 2; t += STEP_S) {
    s.x += s.speed * STEP_S;
    impact.speed = 0;
    grid.resolve(spec, s, impact);
    if (impact.speed <= hardest) continue;
    hardest = impact.speed;
    struck = impact.struck;
  }
  return { grid, solid, s, hardest, struck };
}

test('tiang lampu menahan mobil pelan dan roboh ditabrak kencang', () => {
  const slow = driveInto('streetLamp', sedulur15, 7);
  expect(slow.solid.knock).toBeNull();
  expect(slow.s.x).toBeLessThan(10);
  expect(slow.hardest).toBeCloseTo(7);
  expect(slow.struck).toBe(slow.solid);
  const fast = driveInto('streetLamp', sedulur15, 20);
  expect(fast.solid.knock?.heading).toBeCloseTo(0);
  expect(fast.s.speed).toBeCloseTo(20 - 9000 / sedulur15.massKg);
  expect(fast.hardest).toBeCloseTo(9000 / sedulur15.massKg);
  expect(fast.struck).toBeNull();
});

test('pohon tidak tertembus pada 200 km/jam, kerucut tidak menghambat', () => {
  for (const spec of [semanggi110, sedulur15]) {
    const { s, solid } = driveInto('tabebuya', spec, 200 / 3.6);
    expect(s.x).toBeLessThan(10);
    expect(solid.knock).toBeNull();
  }
  const cone = driveInto('cone', semanggi110, 10);
  expect(cone.solid.knock).not.toBeNull();
  expect(cone.s.speed).toBeCloseTo(10);
});

test('benda roboh berdiri lagi setelah pemain jauh, dan hilang bersama chunknya', () => {
  const { grid, solid, s } = driveInto('cone', sedulur15, 10);
  grid.advance(STEP_S, 100, 0);
  expect(solid.knock).not.toBeNull();
  grid.advance(STEP_S, 200, 0);
  expect(solid.knock).toBeNull();
  grid.remove('a');
  Object.assign(s, { x: 10, y: 0, speed: 5 });
  const impact = createImpact();
  grid.resolve(sedulur15, s, impact);
  expect(s.x).toBe(10);
});

test('benda yang tergeletak bisa ditabrak lagi, yang pecah tidak', () => {
  for (const [kind, isMoved] of [
    ['bin', true],
    ['planter', false],
  ] as const) {
    const { grid, solid, s } = driveInto(kind, sedulur15, 12);
    for (let t = 0; t < 2; t += STEP_S) grid.advance(STEP_S, 10, 0);
    const first = solid.knock!;
    const lying = placeAlong(createPlace(), kind, first);
    Object.assign(s, { x: lying.x - 1, y: 0, yaw: 0, speed: 12, slip: 0 });
    grid.resolve(sedulur15, s, createImpact());
    expect(solid.knock !== first).toBe(isMoved);
    expect(solid.knock?.wasDown).toBe(isMoved);
    grid.advance(STEP_S, 300, 0);
    expect(solid.knock).toBeNull();
  }
});

test('tiang kurus bengkok di bawah ambang robohnya lalu lurus lagi', () => {
  const { grid, solid } = driveInto('streetLamp', sedulur15, 6);
  expect(solid.knock).toBeNull();
  expect(solid.bend?.rad).toBeGreaterThan(0.2);
  grid.advance(STEP_S, 300, 0);
  expect(solid.bend).toBeNull();
});

test('pagar jembatan menahan mobil 30 km/jam, jebol pada 90 km/jam, dan tidak pernah jebol oleh motor', () => {
  for (const kind of ['railing', 'parapet'] as const) {
    const held = driveInto(kind, sedulur15, 30 / 3.6, Math.PI / 2);
    expect(held.solid.knock).toBeNull();
    expect(held.s.x).toBeLessThan(10 - sedulur15.hull[0]![0]);
    const broken = driveInto(kind, sedulur15, 90 / 3.6, Math.PI / 2);
    expect(broken.solid.knock).not.toBeNull();
    expect(broken.s.speed).toBeGreaterThan(17);
    const bike = driveInto(kind, semanggi110, 110 / 3.6, Math.PI / 2);
    expect(bike.solid.knock).toBeNull();
    expect(bike.s.x).toBeLessThan(10);
  }
});
