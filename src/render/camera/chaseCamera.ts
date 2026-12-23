import { type PerspectiveCamera, Vector3 } from 'three';
import type { SegmentGrid } from '../../sim/collide';
import { clamp, lag } from '../../sim/math';
import { clearShare } from '../../sim/raycast';
import type { VehicleClass } from '../../sim/types';
import { toScene } from '../coords';

export interface CameraTarget {
  x: number;
  y: number;
  yaw: number;
  speed: number;
  slip: number;
  forwardAccel: number;
}

interface ChaseShape {
  distance: number;
  height: number;
  lookHeight: number;
  fullSpeed: number;
}

const SHAPES: Record<VehicleClass, ChaseShape> = {
  bike: { distance: 4.2, height: 1.9, lookHeight: 1.15, fullSpeed: 25 },
  car: { distance: 6.2, height: 2.4, lookHeight: 1.05, fullSpeed: 42 },
};
const FOV = { still: 58, fast: 72 } as const;
const HEADING_RESPONSE_S = 0.2;
const FOV_RESPONSE_S = 0.35;
const RELEASE_RESPONSE_S = 0.4;
const STRETCH_RESPONSE_S = 0.3;
const STRETCH_PER_ACCEL = 0.06;
const LOOK_AHEAD_M = 2.5;
const SLOW_MS = 3;
const WALL_GAP_M = 0.35;
const MIN_DISTANCE_M = 1.4;

const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export class ChaseCamera {
  private heading = 0;
  private distance = 0;
  private stretch = 0;
  private fov: number = FOV.still;
  private readonly look = new Vector3();
  private readonly camera: PerspectiveCamera;
  private cls: VehicleClass;

  constructor(camera: PerspectiveCamera, cls: VehicleClass) {
    this.camera = camera;
    this.cls = cls;
  }

  /** Langsung ke belakang kendaraan, misalnya setelah pindah tempat. */
  snap(target: CameraTarget, cls = this.cls): void {
    this.cls = cls;
    this.heading = target.yaw;
    this.distance = SHAPES[cls].distance;
    this.stretch = 0;
    this.fov = FOV.still;
  }

  update(target: CameraTarget, grid: SegmentGrid, dt: number): void {
    const shape = SHAPES[this.cls];
    // Mengikuti arah gerak, bukan arah bodi, supaya geseran terlihat.
    const drift = Math.atan2(target.slip, Math.max(target.speed, SLOW_MS));
    const turn = wrapAngle(target.yaw + drift - this.heading);
    this.heading += lag(0, turn, dt, HEADING_RESPONSE_S);
    const pull = clamp(target.forwardAccel * STRETCH_PER_ACCEL, -0.5, 0.5);
    this.stretch = lag(this.stretch, pull, dt, STRETCH_RESPONSE_S);
    this.place(target, shape, grid, dt);
    const speedShare = clamp(Math.abs(target.speed) / shape.fullSpeed, 0, 1);
    this.fov = lag(this.fov, FOV.still + (FOV.fast - FOV.still) * speedShare, dt, FOV_RESPONSE_S);
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
  }

  private place({ x, y }: CameraTarget, shape: ChaseShape, grid: SegmentGrid, dt: number): void {
    const dirX = Math.cos(this.heading);
    const dirY = Math.sin(this.heading);
    const wanted = shape.distance + this.stretch;
    const reach = wanted + WALL_GAP_M;
    const open = clearShare(grid, x, y, x - dirX * reach, y - dirY * reach) * reach - WALL_GAP_M;
    const allowed = clamp(open, MIN_DISTANCE_M, wanted);
    // Maju seketika saat terhalang, mundur pelan saat lega.
    this.distance = allowed < this.distance ? allowed : lag(this.distance, allowed, dt, RELEASE_RESPONSE_S);
    toScene(this.camera.position, x - dirX * this.distance, y - dirY * this.distance, shape.height);
    toScene(this.look, x + dirX * LOOK_AHEAD_M, y + dirY * LOOK_AHEAD_M, shape.lookHeight);
    this.camera.lookAt(this.look);
  }
}
