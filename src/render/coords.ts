import { Matrix4, type Object3D, Vector3 } from 'three';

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

const shift = new Matrix4();
const axis = new Vector3();

/** Merebahkan benda ke arah `heading` lalu menggesernya sejauh `along` meter dan setinggi `up` meter. */
export function knockOver(out: Matrix4, heading: number, tilt: number, along: number, up: number): Matrix4 {
  const [x, y, z] = [out.elements[12]!, out.elements[13]!, out.elements[14]!];
  const [c, s] = [Math.cos(heading), Math.sin(heading)];
  axis.set(-s, 0, -c);
  out.setPosition(0, 0, 0).premultiply(shift.makeRotationAxis(axis, tilt));
  return out.setPosition(x + c * along, y + up, z - s * along);
}

const M_PER_CM = 0.01;

/** Data chunk: sentimeter dari pusatnya, x timur, y utara, z ke atas. */
export const chunkMatrix = (out: Matrix4, x: number, y: number): Matrix4 =>
  out.set(M_PER_CM, 0, 0, x, 0, 0, M_PER_CM, 0, 0, -M_PER_CM, 0, -y, 0, 0, 0, 1);
