import type { PerspectiveCamera } from 'three';
import type { TrafficAmount } from '../platform/saveSchema';
import { readEye, toScreenPoint } from '../render/camera/screenPoint';
import type { Body, Bot } from '../sim/traffic/bot';
import { Network } from '../sim/traffic/network';
import type { Watcher } from '../sim/traffic/spawn';
import { TRAFFIC_STEP_S, Traffic } from '../sim/traffic/traffic';
import type { VehicleSpec } from '../sim/types';
import type { CityMap } from '../world/mapLoader';
import { isRoofVisible } from '../world/places';
import type { Road } from '../world/roadIndex';
import { trafficPlan } from '../world/trafficPlan';
import { worldClock } from './worldClock';

const AMOUNT: Record<TrafficAmount, number> = { off: 0, quiet: 0.4, busy: 1 };
/** Ramainya jalan mulai jam segini, dibanding jam pergi dan pulang kerja. */
const BUSY_FROM: ReadonlyArray<readonly [hour: number, share: number]> = [
  [22, 0.5],
  [20, 0.75],
  [16, 1],
  [10, 0.85],
  [6, 1],
  [5, 0.6],
  [0, 0.3],
];
/** Dipindah sejauh ini berarti lalu lintas di tempat lama tidak berguna lagi. */
const MOVED_FAR_M = 90;
/** Setelah tersendat, waktu yang terlewat tidak dikejar. */
const LONGEST_CATCH_UP_S = 0.25;
const ROOF_OF_CAR_M = 1.5;
/** Tepi layar dilebihkan, supaya bodi yang baru separuh masuk layar terhitung terlihat. */
const SCREEN_MARGIN = 0.15;

const busyShare = (hours: number) => BUSY_FROM.find(([from]) => hours >= from)?.[1] ?? 1;

const eye = { x: 0, y: 0, z: 0 };
const roof = { x: 0, y: 0, z: ROOF_OF_CAR_M };
const seen = { right: 0, below: 0, depth: 0 };

/** Lalu lintas di sekitar pemain, mengikuti pengaturan, kualitas, dan jam permainan. */
export class CityTraffic implements Watcher {
  x = 0;
  y = 0;
  yaw = 0;
  /** Bot terbanyak menurut tingkat kualitas. */
  limit = 0;
  /** Kosong sampai kota digambar. */
  camera: PerspectiveCamera | null = null;
  private amount: TrafficAmount = 'busy';
  private readonly traffic: Traffic;
  private readonly roofs: CityMap['roofs'];
  private readonly player: Body = { x: 0, y: 0, yaw: 0, speed: 0, halfLengthM: 1, halfWidthM: 0.4 };
  private readonly others = [this.player];
  /** Jam sim di langkah terakhir. */
  private at = 0;

  constructor(roads: readonly Road[], { crossings, roofs }: CityMap, seed: number) {
    const plan = trafficPlan(roads, crossings);
    this.traffic = new Traffic(new Network(plan.roads, plan.signals), seed);
    this.roofs = roofs;
  }

  get bots(): readonly Bot[] {
    return this.traffic.bots;
  }

  choose(amount: TrafficAmount): void {
    if (amount === this.amount) return;
    this.amount = amount;
    this.traffic.restart();
  }

  /** Menjalankan bot sampai jam sim `seconds`. */
  advance(seconds: number, pose: Pick<Body, 'x' | 'y' | 'yaw' | 'speed'>, { hull }: VehicleSpec): void {
    const { traffic, player } = this;
    traffic.wanted = Math.round(this.limit * AMOUNT[this.amount] * busyShare(worldClock.hours()));
    if (traffic.wanted === 0 || Math.hypot(pose.x - this.x, pose.y - this.y) > MOVED_FAR_M) traffic.restart();
    this.x = pose.x;
    this.y = pose.y;
    this.yaw = pose.yaw;
    if (seconds - this.at > LONGEST_CATCH_UP_S) this.at = seconds - TRAFFIC_STEP_S;
    if (traffic.wanted === 0 || seconds - this.at < TRAFFIC_STEP_S) return;
    const { x, y, yaw, speed } = pose;
    Object.assign(player, { x, y, yaw, speed });
    player.halfLengthM = Math.max(...hull.map(([ahead, radius]) => ahead + radius));
    player.halfWidthM = Math.max(...hull.map(([, radius]) => radius));
    for (; seconds - this.at >= TRAFFIC_STEP_S; this.at += TRAFFIC_STEP_S)
      traffic.step(this.at + TRAFFIC_STEP_S, this, this.others);
  }

  /** Bagian jalan dari langkah sebelumnya ke langkah terakhir. */
  blendAt(seconds: number): number {
    return Math.min(1, Math.max(0, (seconds - this.at) / TRAFFIC_STEP_S));
  }

  sees(x: number, y: number): boolean {
    const { camera, roofs } = this;
    if (!camera) return false;
    toScreenPoint(camera, x, y, ROOF_OF_CAR_M, seen);
    const isAcross = seen.right > -SCREEN_MARGIN && seen.right < 1 + SCREEN_MARGIN;
    if (seen.depth <= 0 || !isAcross || seen.below < -SCREEN_MARGIN || seen.below > 1 + SCREEN_MARGIN)
      return false;
    readEye(camera, eye);
    Object.assign(roof, { x, y });
    return isRoofVisible(roofs, eye, roof, 0);
  }
}
