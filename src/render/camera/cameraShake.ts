import type { Quaternion } from 'three';
import { Quaternion as Turn, Vector3 } from 'three';
import { clamp } from '../../sim/math';
import type { Surface } from '../../sim/types';

const SPEED_SHAKE_RAD = 0.0011;
const SURFACE_SHAKE_RAD: Record<Surface, number> = { asphalt: 0, paving: 0.0022, dirt: 0.005 };
const ROUGH_FULL_SPEED_MS = 9;
const IMPACT_SHAKE_RAD = 0.035;
/** Gesekan pelan di dinding tidak dihitung benturan. */
const SOFT_HIT_MS = 1;
const HARD_HIT_MS = 11;
const IMPACT_FADE_S = 0.45;
const SIDE = new Vector3(1, 0, 0);
const DEPTH = new Vector3(0, 0, 1);

const step = new Turn();
const wave = (t: number, a: number, b: number) => (Math.sin(t * a) + Math.sin(t * b + 1.7)) / 2;

/** Getaran kecil dari kecepatan dan permukaan, hentakan dari benturan. */
export class CameraShake {
  private time = 0;
  private impact = 0;

  update(ride: { speed: number; speedShare: number; surface: Surface; hit: number }, dt: number): number {
    this.time += dt;
    const hit = clamp((ride.hit - SOFT_HIT_MS) / (HARD_HIT_MS - SOFT_HIT_MS), 0, 1);
    this.impact = Math.max(hit, this.impact - dt / IMPACT_FADE_S);
    const rough = Math.min(1, Math.abs(ride.speed) / ROUGH_FULL_SPEED_MS);
    return (
      SPEED_SHAKE_RAD * ride.speedShare ** 2 +
      SURFACE_SHAKE_RAD[ride.surface] * rough +
      IMPACT_SHAKE_RAD * this.impact ** 2
    );
  }

  apply(view: Quaternion, amplitudeRad: number): void {
    view
      .multiply(step.setFromAxisAngle(SIDE, amplitudeRad * wave(this.time, 61, 83)))
      .multiply(step.setFromAxisAngle(DEPTH, amplitudeRad * 0.7 * wave(this.time, 47, 71)));
  }
}
