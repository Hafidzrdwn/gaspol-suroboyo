import { type PerspectiveCamera, Vector3 } from 'three';
import { toScene } from '../coords';

/** Letak di layar sebagai bagian dari lebar dan tingginya, dihitung dari kiri atas. */
export interface ScreenPoint {
  right: number;
  below: number;
  /** Jarak ke depan kamera, negatif kalau di belakangnya. */
  depth: number;
}

const point = new Vector3();

export function toScreenPoint(
  camera: PerspectiveCamera,
  x: number,
  y: number,
  height: number,
  out: ScreenPoint,
): void {
  toScene(point, x, y, height).applyMatrix4(camera.matrixWorldInverse);
  out.depth = -point.z;
  point.applyMatrix4(camera.projectionMatrix);
  out.right = (point.x + 1) / 2;
  out.below = (1 - point.y) / 2;
}

/** Letak kamera dalam satuan sim. */
export function readEye({ position }: PerspectiveCamera, out: { x: number; y: number; z: number }): void {
  out.x = position.x;
  out.y = -position.z;
  out.z = position.y;
}
