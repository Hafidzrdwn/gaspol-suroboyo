import { type Matrix4, Vector3 } from 'three';
import { lampUniforms } from '../lamps/lampShader';
import { headlightSpots } from './lampHalo';
import type { VehicleModel } from './vehicleModel';

/** Kekuatan lampu dekat tepat di depan lampunya, dalam satuan cahaya Three. */
const BEAM_POWER = 48;
/** Lampu dekat selalu menunduk sedikit. */
const DIP_RAD = 0.004;

const at = new Vector3();
const ahead = new Vector3();
const left = new Vector3();

/** Sorot lampu depan, memancar dari letak lampu di model dan ikut mengangguk bersama bodinya. */
export class Headlight {
  private readonly center = new Vector3();
  private halfGapM = 0;
  private aimed: VehicleModel | null = null;

  /** `power` 0 mati, 1 menyala penuh. */
  update(model: VehicleModel, power: number): void {
    const uniform = lampUniforms.uLamp.value;
    uniform[7] = power * BEAM_POWER;
    if (power <= 0) return;
    if (model !== this.aimed) this.measure(model);
    const { body } = model;
    body.updateWorldMatrix(true, false);
    this.point(body.matrixWorld);
    at.toArray(uniform, 4);
    ahead.toArray(uniform, 8);
    uniform[11] = this.halfGapM;
    left.toArray(uniform, 12);
  }

  dispose(): void {
    lampUniforms.uLamp.value[7] = 0;
  }

  private measure(model: VehicleModel): void {
    this.aimed = model;
    const spots = headlightSpots(model);
    const { center } = this;
    center.set(0, 0, 0);
    for (const spot of spots) center.add(at.fromArray(spot.at));
    center.divideScalar(spots.length);
    this.halfGapM = spots.length > 1 ? Math.abs(spots[0]!.at[2] - spots[1]!.at[2]) / 2 : 0;
  }

  private point(matrix: Matrix4): void {
    at.copy(this.center).applyMatrix4(matrix);
    ahead.set(1, -DIP_RAD, 0).transformDirection(matrix);
    left.set(0, 0, -1).transformDirection(matrix);
  }
}
