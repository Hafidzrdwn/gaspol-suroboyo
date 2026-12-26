import { lag } from '../sim/math';
import { clearShare } from '../sim/raycast';
import type { Pose } from '../world/roadPose';
import type { DriveWorld } from './driveSession';

const SPEED_MS = 3;
const LOOK_AHEAD_M = 14;
const TURN_RESPONSE_S = 1.6;
const STARTS_BEHIND_M = 9;
/** Di tengah jalan, supaya tidak menembus kendaraan pemain yang parkir di lajur kiri. */
const RIGHT_OF_LANE_M = 2.4;
/** Kembali ke awal sebelum chunk di sekitar pemain dilepas. */
const LOOP_M = 220;
const WALL_AHEAD_M = 1.5;

/** Kamera layar judul: melintas pelan menyusuri jalan dari tempat pemain berhenti. */
export class CityTour {
  /** Letak dan arah kamera. */
  readonly camera: Pose = { x: 0, y: 0, yaw: 0 };
  private readonly lane: Pose = { x: 0, y: 0, yaw: 0 };
  private readonly origin: Pose = { x: 0, y: 0, yaw: 0 };
  private readonly world: DriveWorld;
  private travelledM = 0;

  constructor(world: DriveWorld) {
    this.world = world;
  }

  start({ x, y, yaw }: Pose): void {
    this.origin.x = x - Math.cos(yaw) * STARTS_BEHIND_M;
    this.origin.y = y - Math.sin(yaw) * STARTS_BEHIND_M;
    this.origin.yaw = yaw;
    this.rewind();
  }

  update(dt: number): void {
    const { lane, camera } = this;
    const [ahead, side] = [Math.cos(lane.yaw), Math.sin(lane.yaw)];
    const target = this.world.recover({
      x: lane.x + ahead * LOOK_AHEAD_M,
      y: lane.y + side * LOOK_AHEAD_M,
      yaw: lane.yaw,
    });
    const turn = Math.atan2(target.y - lane.y, target.x - lane.x) - lane.yaw;
    lane.yaw += lag(0, Math.atan2(Math.sin(turn), Math.cos(turn)), dt, TURN_RESPONSE_S);
    lane.x += ahead * SPEED_MS * dt;
    lane.y += side * SPEED_MS * dt;
    this.travelledM += SPEED_MS * dt;
    this.placeCamera();
    const [wallX, wallY] = [camera.x + ahead * WALL_AHEAD_M, camera.y + side * WALL_AHEAD_M];
    const isBlocked = clearShare(this.world.grid, camera.x, camera.y, wallX, wallY) < 1;
    if (isBlocked || this.travelledM > LOOP_M) this.rewind();
  }

  private rewind(): void {
    Object.assign(this.lane, this.origin);
    this.travelledM = 0;
    this.placeCamera();
  }

  private placeCamera(): void {
    const { x, y, yaw } = this.lane;
    this.camera.x = x + Math.sin(yaw) * RIGHT_OF_LANE_M;
    this.camera.y = y - Math.cos(yaw) * RIGHT_OF_LANE_M;
    this.camera.yaw = yaw;
  }
}
