import { buildSedulur15 } from '../render/vehicles/sedulur15';
import { buildSemanggi110 } from '../render/vehicles/semanggi110';
import type { VehicleModel } from '../render/vehicles/vehicleModel';
import { sedulur15 } from '../sim/specs/sedulur15';
import { semanggi110 } from '../sim/specs/semanggi110';
import type { VehicleSpec } from '../sim/types';

export interface VehicleEntry {
  name: string;
  spec: VehicleSpec;
  paint: string;
  build(paint: string): VehicleModel;
}

export const VEHICLES: readonly VehicleEntry[] = [
  { name: 'Semanggi 110', spec: semanggi110, paint: '#c44f42', build: buildSemanggi110 },
  { name: 'Sedulur 1.5', spec: sedulur15, paint: '#2f8f83', build: buildSedulur15 },
];
