import { type PerspectiveCamera, Vector3 } from 'three';
import { WATER_LEVEL_M } from '../../sim/basin';
import type { SegmentGrid } from '../../sim/collide';
import type { FlightSpot } from '../../sim/flungRider';
import { clamp, lag } from '../../sim/math';
import { clearShare } from '../../sim/raycast';
import type { VehicleClass } from '../../sim/types';
import { toScene } from '../coords';
import type { VehicleMotion } from '../motion';
import type { FollowMode, LookOffset } from './cameraModes';

interface FollowShape {
  distance: number;
  height: number;
  lookHeight: number;
}

const SHAPES: Record<FollowMode, Record<VehicleClass, FollowShape>> = {
  chase: {
    bike: { distance: 4.2, height: 1.9, lookHeight: 1.15 },
    car: { distance: 6.2, height: 2.4, lookHeight: 1.05 },
  },
  far: {
    bike: { distance: 7.5, height: 3.4, lookHeight: 1.2 },
    car: { distance: 10, height: 4.2, lookHeight: 1.1 },
  },
};
const HEADING_RESPONSE_S = 0.2;
/** Tiga kali waktu ini kira-kira 0,35 detik, lama perpindahan `chase` ke `far`. */
const SHAPE_RESPONSE_S = 0.12;
const RELEASE_RESPONSE_S = 0.4;
const STRETCH_RESPONSE_S = 0.3;
const STRETCH_PER_ACCEL = 0.06;
const LOOK_AHEAD_M = 2.5;
const SLOW_MS = 3;
const WALL_GAP_M = 0.35;
const MIN_DISTANCE_M = 0.6;
/** Kamera yang terjepit dinding naik, supaya tidak masuk ke bodi. */
const RISE_PER_SQUEEZE = 0.3;
/** Saat yang diikuti jatuh ke sungai, kamera tetap setinggi jalan: naik sedikit, mendekat, dan menunduk. */
const OVER_WATER = { riseM: 0.9, closer: 0.1, lookShare: 0.9 } as const;
const ELEVATION_RAD = { min: -0.05, max: 1.2 } as const;

const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Kamera di belakang kendaraan, dekat atau jauh. */
export class ChaseCamera {
  private heading = 0;
  private reach = 0;
  private stretch = 0;
  private readonly shape: FollowShape = { ...SHAPES.chase.bike };
  private readonly look = new Vector3();

  /** Langsung ke belakang kendaraan, misalnya setelah pindah tempat. */
  snap(motion: VehicleMotion, mode: FollowMode, cls: VehicleClass): void {
    Object.assign(this.shape, SHAPES[mode][cls]);
    this.heading = motion.yaw;
    this.reach = this.shape.distance;
    this.stretch = 0;
  }

  update(
    camera: PerspectiveCamera,
    motion: VehicleMotion,
    wanted: { mode: FollowMode; cls: VehicleClass; look: LookOffset; flung: FlightSpot | null },
    grid: SegmentGrid,
    dt: number,
  ): void {
    const { shape } = this;
    const goal = SHAPES[wanted.mode][wanted.cls];
    shape.distance = lag(shape.distance, goal.distance, dt, SHAPE_RESPONSE_S);
    shape.height = lag(shape.height, goal.height, dt, SHAPE_RESPONSE_S);
    shape.lookHeight = lag(shape.lookHeight, goal.lookHeight, dt, SHAPE_RESPONSE_S);
    // Mengikuti arah gerak, bukan arah bodi, supaya geseran terlihat.
    const drift = Math.atan2(motion.slip, Math.max(motion.speed, SLOW_MS));
    this.heading += lag(0, wrapAngle(motion.yaw + drift - this.heading), dt, HEADING_RESPONSE_S);
    const pull = clamp(motion.forwardAccel * STRETCH_PER_ACCEL, -0.5, 0.5);
    this.stretch = lag(this.stretch, pull, dt, STRETCH_RESPONSE_S);
    const { x, y } = wanted.flung ?? motion;
    this.place(camera, { x, y, sunkM: -(wanted.flung?.z ?? motion.drop) }, wanted.look, grid, dt);
  }

  private place(
    camera: PerspectiveCamera,
    { x, y, sunkM }: { x: number; y: number; sunkM: number },
    look: LookOffset,
    grid: SegmentGrid,
    dt: number,
  ): void {
    const { distance, height, lookHeight } = this.shape;
    const angle = this.heading + look.yaw + (look.behind ? Math.PI : 0);
    const [dirX, dirY] = [Math.cos(angle), Math.sin(angle)];
    const below = clamp(sunkM / -WATER_LEVEL_M, 0, 1);
    const back = (distance + this.stretch) * (1 - OVER_WATER.closer * below);
    const radius = Math.hypot(back, height - lookHeight);
    const elevation = Math.atan2(height - lookHeight, back) - look.pitch;
    const raised = clamp(elevation, ELEVATION_RAD.min, ELEVATION_RAD.max);
    const wanted = Math.max(MIN_DISTANCE_M, radius * Math.cos(raised));
    const probe = wanted + WALL_GAP_M;
    const open = clearShare(grid, x, y, x - dirX * probe, y - dirY * probe) * probe - WALL_GAP_M;
    const allowed = clamp(open, MIN_DISTANCE_M, wanted);
    // Maju seketika saat terhalang, mundur pelan saat lega.
    this.reach = allowed < this.reach ? allowed : lag(this.reach, allowed, dt, RELEASE_RESPONSE_S);
    toScene(
      camera.position,
      x - dirX * this.reach,
      y - dirY * this.reach,
      lookHeight +
        radius * Math.sin(raised) +
        (wanted - this.reach) * RISE_PER_SQUEEZE +
        OVER_WATER.riseM * below,
    );
    const lookM = lookHeight + WATER_LEVEL_M * OVER_WATER.lookShare * below;
    toScene(this.look, x + dirX * LOOK_AHEAD_M, y + dirY * LOOK_AHEAD_M, lookM);
    camera.lookAt(this.look);
  }
}
