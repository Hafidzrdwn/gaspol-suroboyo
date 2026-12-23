import { expect, test } from 'vitest';
import { repair } from './damage';
import { addRoadsideFuel, fillAtPump } from './energy';
import { type PlaceKind, serviceFor } from './services';
import { semanggi110 } from './specs/semanggi110';
import { createVehicle } from './stepVehicle';

test('bensin habis, mesin mogok, atau keduanya selalu bisa diselesaikan dari mana pun', () => {
  const troubles = [
    [0, 1],
    [1, 0],
    [0, 0],
  ] as const;
  for (const from of [null, 'fuel', 'repair'] as const) {
    for (const [energy, engine] of troubles) {
      const s = createVehicle(semanggi110);
      Object.assign(s, { energy, condition: { engine, tires: 0.5, body: 0 } });
      let place: PlaceKind | null = from;
      for (let step = 0; step < 5 && (s.energy === 0 || s.condition.engine === 0); step++) {
        const service = serviceFor(s, place);
        expect(service).not.toBeNull();
        if (service === 'tow') place = 'repair';
        if (service === 'repair') repair(s.condition, 4);
        if (service === 'pump') fillAtPump(s, 5);
        if (service === 'roadside') addRoadsideFuel(s);
      }
      expect(s.energy).toBeGreaterThan(0);
      expect(s.condition.engine).toBeGreaterThan(0);
    }
  }
});

test('kendaraan sehat tidak ditawari apa pun', () => {
  const s = createVehicle(semanggi110);
  for (const place of [null, 'fuel', 'repair'] as const) expect(serviceFor(s, place)).toBeNull();
});
