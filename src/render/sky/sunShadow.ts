import { type DirectionalLight, Matrix4, Vector3 } from 'three';
import { toScene } from '../coords';
import type { VehicleMotion } from '../motion';
import type { Quality } from '../quality';

interface Range {
  halfSizeM: number;
  mapSize: number;
  /** Pusat bayangan digeser ke depan karena pemain melihat ke sana. */
  aheadM: number;
  normalBiasM: number;
}

const RANGES: Record<Exclude<Quality['shadow'], 'none'>, Range> = {
  vehicle: { halfSizeM: 7, mapSize: 1024, aheadM: 0, normalBiasM: 0.015 },
  city: { halfSizeM: 64, mapSize: 2048, aheadM: 28, normalBiasM: 0.05 },
};
const LIGHT_DISTANCE_M = 300;
const DEPTH_M = 520;
const DEPTH_BIAS = -0.0004;
const ORIGIN = new Vector3();
const UP = new Vector3(0, 1, 0);

const snap = (value: number, step: number) => Math.round(value / step) * step;

/** Bayangan matahari yang mengikuti pemain. */
export class SunShadow {
  private readonly sun: DirectionalLight;
  private range: Range | null = null;
  private readonly turn = new Matrix4();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly focus = new Vector3();

  constructor(sun: DirectionalLight) {
    this.sun = sun;
    sun.shadow.bias = DEPTH_BIAS;
  }

  use(kind: Quality['shadow']): void {
    this.range = kind === 'none' ? null : RANGES[kind];
    this.sun.castShadow = this.range !== null;
    if (!this.range) return;
    const { shadow } = this.sun;
    const { halfSizeM, mapSize, normalBiasM } = this.range;
    shadow.camera.left = shadow.camera.bottom = -halfSizeM;
    shadow.camera.right = shadow.camera.top = halfSizeM;
    shadow.camera.near = 1;
    shadow.camera.far = DEPTH_M;
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias = normalBiasM;
    shadow.mapSize.setScalar(mapSize);
    shadow.map?.dispose();
    shadow.map = null;
  }

  /** Pusat bayangan dikunci ke kelipatan texel, supaya tepinya tidak bergetar saat pemain bergerak. */
  follow({ x, y, yaw }: VehicleMotion, toLight: Vector3): void {
    const { sun, focus, right, up } = this;
    const { halfSizeM, mapSize, aheadM } = this.range ?? RANGES.vehicle;
    toScene(focus, x + Math.cos(yaw) * aheadM, y + Math.sin(yaw) * aheadM, 0);
    this.turn.lookAt(toLight, ORIGIN, UP);
    right.setFromMatrixColumn(this.turn, 0);
    up.setFromMatrixColumn(this.turn, 1);
    const texel = (2 * halfSizeM) / mapSize;
    const across = focus.dot(right);
    const along = focus.dot(up);
    focus.addScaledVector(right, snap(across, texel) - across);
    focus.addScaledVector(up, snap(along, texel) - along);
    sun.target.position.copy(focus);
    sun.target.updateMatrixWorld();
    sun.position.copy(focus).addScaledVector(toLight, LIGHT_DISTANCE_M);
  }
}
