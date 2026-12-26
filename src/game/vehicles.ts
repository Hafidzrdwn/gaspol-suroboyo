import { buildSedulurCockpit, SEDULUR_EYE } from '../render/cockpit/sedulurCockpit';
import { buildSemanggiCockpit, SEMANGGI_EYE } from '../render/cockpit/semanggiCockpit';
import { buildSedulur15 } from '../render/vehicles/sedulur15';
import { buildSemanggi110 } from '../render/vehicles/semanggi110';
import type { VehicleLook } from '../render/vehicles/vehicleLook';
import { sedulur15 } from '../sim/specs/sedulur15';
import { semanggi110 } from '../sim/specs/semanggi110';
import type { VehicleSpec } from '../sim/types';

export interface VehicleEntry extends VehicleLook {
  name: string;
  spec: VehicleSpec;
}

export const VEHICLES: readonly VehicleEntry[] = [
  {
    name: 'Semanggi 110',
    spec: semanggi110,
    paint: '#c44f42',
    eye: SEMANGGI_EYE,
    build: buildSemanggi110,
    buildCockpit: buildSemanggiCockpit,
  },
  {
    name: 'Sedulur 1.5',
    spec: sedulur15,
    paint: '#2f8f83',
    eye: SEDULUR_EYE,
    build: buildSedulur15,
    buildCockpit: buildSedulurCockpit,
  },
];
