import type { Cockpit } from '../cockpit/cockpit';
import type { RearView } from '../cockpit/mirrorGlass';
import type { Vec3 } from './shapes';
import type { VehicleModel } from './vehicleModel';

/** Cara menggambar satu kendaraan, dari luar dan dari dalam. */
export interface VehicleLook {
  paint: string;
  /** Letak mata pengendara di badan kendaraan. */
  eye: Vec3;
  build(paint: string): VehicleModel;
  buildCockpit(paint: string, rear: RearView): Cockpit;
}
