import { type PerspectiveCamera, Vector3 } from 'three';
import { toScene } from '../coords';

const HEIGHT_M = 2.5;
const LOOK_AHEAD_M = 12;
const LOOK_HEIGHT_M = 3.1;
const FOV_DEG = 52;
const NEAR_M = 0.3;

const target = new Vector3();

/** Kamera layar judul, setinggi mata orang berdiri di bak truk. */
export function placeTourCamera(
  camera: PerspectiveCamera,
  { x, y, yaw }: { x: number; y: number; yaw: number },
): void {
  const [ahead, side] = [Math.cos(yaw), Math.sin(yaw)];
  toScene(camera.position, x, y, HEIGHT_M);
  toScene(target, x + ahead * LOOK_AHEAD_M, y + side * LOOK_AHEAD_M, LOOK_HEIGHT_M);
  camera.lookAt(target);
  camera.fov = FOV_DEG;
  camera.near = NEAR_M;
  camera.updateProjectionMatrix();
}
