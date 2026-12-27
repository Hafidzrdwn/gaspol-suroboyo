import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { MapManifest } from './mapFormat';
import { PlaceSearch, streetsIn } from './placeSearch';
import { openPlaces } from './places';

const AREA_IDS = JSON.parse(readFileSync('public/map/areas.json', 'utf8')) as string[];
const DOOR_REACH_M = 400;

const areas = await Promise.all(
  AREA_IDS.map(async (id) => {
    const manifest = JSON.parse(readFileSync(`public/map/${id}/manifest.json`, 'utf8')) as MapManifest;
    return { bounds: manifest.bounds, ...(await openPlaces(readFileSync(`public/map/${id}/places.gspl`))) };
  }),
);
const streets = streetsIn([
  { name: 'Jalan Jenderal Basuki Rachmat', points: [0, 0, 0, 100, 0, 200] },
  { name: 'Jalan Embong Malang', points: [-300, 0, -200, 0] },
  { name: '', points: [0, 0, 5, 5] },
]);
const search = new PlaceSearch([...areas.flatMap(({ places }) => places), ...streets]);
const from = { x: 0, y: 0 };
const firstOf = (text: string) => search.find(text, from)[0]?.name;

test('semua tempat berada di dalam petaknya, dan pintunya di jalan terdekat', () => {
  for (const { places, bounds } of areas) {
    expect(places.length).toBeGreaterThan(100);
    for (const { name, x, y, doorX, doorY } of places) {
      const isInside = x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY;
      expect(isInside, name).toBe(true);
      expect(Math.hypot(doorX - x, doorY - y), name).toBeLessThan(DOOR_REACH_M);
    }
  }
});

test('julukan, salah ketik satu huruf, jenis, dan nama jalan menemukan yang benar', () => {
  expect(firstOf('tp')).toBe('Tunjungan Plaza');
  expect(firstOf('tugu pahlwan')).toBe('Tugu Pahlawan');
  expect(firstOf('oranje')).toBe('Hotel Majapahit');
  expect(firstOf('basuki rahmat')).toBe('Jalan Jenderal Basuki Rachmat');
  expect(firstOf('embong malang')).toBe('Jalan Embong Malang');
  expect(search.find('mal', from).map(({ name }) => name)).toContain('Tunjungan Plaza');
  const hotels = search.find('hotel', from);
  expect(hotels.map(({ name }) => name)).toContain('Hotel Majapahit');
  expect(hotels.length).toBeGreaterThan(10);
  expect(hotels.every(({ kind }) => kind === 'hotel')).toBe(true);
  const away = hotels.map(({ x, y }) => Math.hypot(x, y));
  expect(away).toEqual([...away].sort((a, b) => a - b));
});

test('kata yang tidak ada hasilnya kosong, tanpa error', () => {
  for (const text of ['zzxqk', '', '  ', '...', '([*']) expect(search.find(text, from)).toEqual([]);
});
