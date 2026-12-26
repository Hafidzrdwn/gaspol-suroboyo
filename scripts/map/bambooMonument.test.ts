import { expect, it } from 'vitest';
import { BAMBOO_AT, bambooBase } from './bambooMonument';
import { buildingWalls } from './colliders';
import { distance } from './geometry';
import { isInAny } from './water';

const zoneAround = (x: number, y: number) => ({ minX: x - 50, minY: y - 50, maxX: x + 50, maxY: y + 50 });

it('memagari alas Bambu Runcing dengan dinding padat', () => {
  const base = bambooBase(zoneAround(...BAMBOO_AT));
  expect(isInAny(BAMBOO_AT, base)).toBe(true);
  const walls = buildingWalls(base);
  expect(walls.length).toBeGreaterThan(8);
  for (const [a] of walls) expect(distance(a, BAMBOO_AT)).toBeCloseTo(5, 1);
});

it('tidak menaruh alas di petak lain', () => {
  expect(bambooBase(zoneAround(-500, 900))).toEqual([]);
});
