import type { Matrix4, Object3D, Vector3 } from 'three';

/** Sim: x timur, y utara. Three: x timur, y ke atas, z selatan. */
export const toScene = (out: Vector3, x: number, y: number, height: number) => out.set(x, height, -y);

export function placeInScene(node: Object3D, x: number, y: number, yaw: number): void {
  toScene(node.position, x, y, 0);
  node.rotation.y = yaw;
}

/** Benda yang berdiri di tanah, menghadap `yaw`. */
export function placementMatrix(out: Matrix4, x: number, y: number, yaw: number, scale: number): Matrix4 {
  const [c, s] = [Math.cos(yaw) * scale, Math.sin(yaw) * scale];
  return out.set(c, 0, s, x, 0, scale, 0, 0, -s, 0, c, -y, 0, 0, 0, 1);
}

const M_PER_CM = 0.01;

/** Data chunk: sentimeter dari pusatnya, x timur, y utara, z ke atas. */
export const chunkMatrix = (out: Matrix4, x: number, y: number): Matrix4 =>
  out.set(M_PER_CM, 0, 0, x, 0, 0, M_PER_CM, 0, 0, -M_PER_CM, 0, -y, 0, 0, 0, 1);
