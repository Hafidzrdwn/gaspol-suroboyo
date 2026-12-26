import type { ImpactSide } from '../sim/collide';
import type { CameraRide } from './camera/cameraRig';
import type { Reading } from './cockpit/instrumentPanel';
import type { EffectFrame } from './effects/vehicleEffects';

/** Semua yang perlu diketahui untuk menggambar satu frame. */
export interface StageFrame extends CameraRide, EffectFrame {
  hitSide: ImpactSide;
  reading: Reading;
}
