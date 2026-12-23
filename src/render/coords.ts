import type { Object3D, Vector3 } from 'three';

/** Sim: x timur, y utara. Three: x timur, y ke atas, z selatan. */
export const toScene = (out: Vector3, x: number, y: number, height: number) => out.set(x, height, -y);

export function placeInScene(node: Object3D, x: number, y: number, yaw: number): void {
  toScene(node.position, x, y, 0);
  node.rotation.y = yaw;
}
