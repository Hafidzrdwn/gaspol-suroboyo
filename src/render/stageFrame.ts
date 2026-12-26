import type { ImpactSide } from '../sim/collide';
import type { FlightSpot } from '../sim/flungRider';
import type { CameraRide } from './camera/cameraRig';
import type { Reading } from './cockpit/instrumentPanel';
import type { EffectFrame } from './effects/vehicleEffects';

/** Semua yang perlu diketahui untuk menggambar satu frame. */
export interface StageFrame extends CameraRide, EffectFrame {
  /** Tinggi tanah di satu titik, tempat roda berpijak. */
  groundAt(x: number, y: number): number;
  hitSide: ImpactSide;
  /** Letak pengendara yang terlempar ke sungai. `null` selama ia di motornya. */
  flung: FlightSpot | null;
  reading: Reading;
}
