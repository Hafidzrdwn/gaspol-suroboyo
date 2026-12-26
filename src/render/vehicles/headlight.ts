import { type Scene, SpotLight } from 'three';
import type { VehicleClass } from '../../sim/types';
import { toScene } from '../coords';
import type { VehicleMotion } from '../motion';

const FORWARD_M: Record<VehicleClass, number> = { bike: 0.8, car: 2.2 };
/** Lebih tinggi dari lampu aslinya dan menunduk, supaya aspal terang tanpa menyorot lantai atas gedung. */
const HEIGHT_M = 3.4;
const AIM_AHEAD_M = 13;
const INTENSITY = 90;
const REACH_M = 75;

/** Satu-satunya cahaya dinamis di dunia. Selalu ada di scene supaya shader tidak disusun ulang saat senja. */
export class Headlight {
  private readonly light = new SpotLight('#ffe9c4', 0, REACH_M, 0.5, 0.9, 1);

  constructor(scene: Scene) {
    scene.add(this.light, this.light.target);
  }

  update({ x, y, yaw, drop }: VehicleMotion, cls: VehicleClass, lamps: number): void {
    const { light } = this;
    const [ahead, side] = [Math.cos(yaw), Math.sin(yaw)];
    const from = FORWARD_M[cls];
    light.intensity = INTENSITY * lamps;
    toScene(light.position, x + ahead * from, y + side * from, HEIGHT_M + drop);
    toScene(light.target.position, x + ahead * AIM_AHEAD_M, y + side * AIM_AHEAD_M, drop);
  }

  dispose(): void {
    this.light.target.removeFromParent();
    this.light.removeFromParent();
    this.light.dispose();
  }
}
