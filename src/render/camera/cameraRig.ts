import type { PerspectiveCamera } from 'three';
import type { SegmentGrid } from '../../sim/collide';
import type { FlightSpot } from '../../sim/flungRider';
import { clamp, lag } from '../../sim/math';
import type { Surface, VehicleClass } from '../../sim/types';
import type { VehicleMotion } from '../motion';
import type { Vec3 } from '../vehicles/shapes';
import {
  type CameraFeel,
  type CameraMode,
  defaultFeel,
  FOV_DEG,
  FULL_SPEED_MS,
  isFollow,
  type LookOffset,
} from './cameraModes';
import { CameraShake } from './cameraShake';
import { ChaseCamera } from './chaseCamera';
import { placeWheelCamera, RiderHead } from './mountedCamera';

const FOV_RESPONSE_S = 0.35;
const NEAR_M: Record<CameraMode, number> = { chase: 0.3, far: 0.3, rider: 0.3, wheel: 0.1 };

export interface CameraRide {
  motion: VehicleMotion;
  look: LookOffset;
  grid: SegmentGrid;
  surface: Surface;
  /** Benturan terkeras sejak frame lalu, dalam m/s. */
  hit: number;
  /** Pengendara yang terlempar. Kamera kejar mengikutinya, bukan motornya. */
  flung: FlightSpot | null;
}

/** Memegang kamera dunia dan memilih cara menempatkannya. */
export class CameraRig {
  readonly feel: CameraFeel = defaultFeel();
  readonly head = new RiderHead();
  private readonly camera: PerspectiveCamera;
  private readonly chase = new ChaseCamera();
  private readonly shake = new CameraShake();
  private mode: CameraMode = 'chase';
  private cls: VehicleClass = 'bike';
  private fov: number = FOV_DEG.chase.still;

  constructor(camera: PerspectiveCamera) {
    this.camera = camera;
  }

  /** Antar kamera kejar bergerak halus, selain itu langsung terpotong. */
  setMode(mode: CameraMode, motion: VehicleMotion): void {
    const glide = isFollow(this.mode) && isFollow(mode);
    this.mode = mode;
    if (!glide) this.snap(motion);
  }

  snap(motion: VehicleMotion, cls = this.cls): void {
    this.cls = cls;
    this.fov = FOV_DEG[this.mode].still;
    if (isFollow(this.mode)) this.chase.snap(motion, this.mode, cls);
  }

  update({ motion, look, grid, surface, hit, flung }: CameraRide, eye: Vec3, dt: number): void {
    const { camera, mode, cls, feel } = this;
    if (isFollow(mode)) this.chase.update(camera, motion, { mode, cls, look, flung }, grid, dt);
    else if (mode === 'wheel') placeWheelCamera(camera, motion, look, cls);
    else this.head.place(camera, motion, eye, { look, horizonTilt: feel.horizonTilt }, dt);
    const speedShare = clamp(Math.abs(motion.speed) / FULL_SPEED_MS[cls], 0, 1);
    const amplitude = this.shake.update({ speed: motion.speed, speedShare, surface, hit }, dt);
    this.shake.apply(camera.quaternion, amplitude * feel.shake);
    const { still, fast } = FOV_DEG[mode];
    this.fov = lag(this.fov, still + (fast - still) * speedShare, dt, FOV_RESPONSE_S);
    camera.fov = this.fov + feel.fovOffsetDeg;
    camera.near = NEAR_M[mode];
    camera.updateProjectionMatrix();
  }
}
