import { expect, test } from 'vitest';
import { parseSave } from './saveSchema';

test('save utuh terbaca kembali sama persis', () => {
  const save = parseSave({
    vehicleId: 'sedulur-15',
    vehicles: {
      'sedulur-15': { energy: 0.4, condition: { engine: 0.9, tires: 0.5, body: 1 }, paint: '#2f8f83' },
    },
    position: { x: 12, y: -40, yaw: 1 },
    settings: {
      camera: { car: 'rider' },
      time: 'malam',
      heat: 'look',
      placeNames: 'all',
      traffic: 'quiet',
      touchScale: 1.2,
      detected: { tier: 'ultra', fps: 30 },
    },
  });
  expect(save.settings).toMatchObject({
    camera: { bike: 'chase', car: 'rider' },
    time: 'malam',
    heat: 'look',
    placeNames: 'all',
    traffic: 'quiet',
    touchScale: 1.2,
    detected: { tier: 'ultra', fps: 30 },
  });
  expect(parseSave(JSON.parse(JSON.stringify(save)))).toEqual(save);
});

test('field yang rusak memakai nilai bawaan tanpa menghapus yang lain', () => {
  const save = parseSave({
    vehicleId: 7,
    vehicles: { 'semanggi-110': { energy: 'penuh', condition: null, paint: 'merah' } },
    position: { x: 'timur', y: 30, yaw: null },
    landmarks: ['siola', 3],
    settings: {
      quality: 'mewah',
      heat: 'mendidih',
      placeNames: 'sebagian',
      traffic: 'padat',
      detected: { tier: 'high', fps: 144 },
      touchScale: 99,
      touchMirrored: true,
    },
  });
  expect(save.vehicleId).toBe('semanggi-110');
  expect(save.vehicles['semanggi-110']).toEqual({
    energy: 1,
    condition: { engine: 1, tires: 1, body: 1 },
    paint: '',
  });
  expect(save.position).toEqual({ x: 0, y: 30, yaw: 0 });
  expect(save.landmarks).toEqual(['siola']);
  expect(save.settings).toMatchObject({
    quality: 'auto',
    heat: 'feel',
    placeNames: 'important',
    traffic: 'busy',
    detected: null,
    touchScale: 1.3,
    touchMirrored: true,
  });
  for (const broken of [null, 'rusak', [], 5]) expect(parseSave(broken).settings.time).toBe('auto');
});
