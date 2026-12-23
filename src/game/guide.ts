import { signal } from '@preact/signals';
import type { RoadNetwork, Route } from '../world/routeFinder';

const CHECK_EVERY_S = 0.25;
const OFF_ROUTE_M = 40;
const ARRIVED_M = 25;

export interface Destination {
  name: string;
  x: number;
  y: number;
}

export const destination = signal<Destination | null>(null);
/** Sisa jarak lewat jalan, dalam meter. */
export const remainingM = signal(0);
/** Pesan singkat di HUD. */
export const notice = signal('');

/** Titik terdekat di rute: jarak ke sana, dan sisa rute setelahnya. */
function progressOn({ points, lengthM }: Route, x: number, y: number): { off: number; left: number } {
  let [off, passed, start] = [Number.POSITIVE_INFINITY, 0, 0];
  for (let i = 2; i < points.length; i += 2) {
    const [ax, ay] = [points[i - 2]!, points[i - 1]!];
    const [dx, dy] = [points[i]! - ax, points[i + 1]! - ay];
    const length = Math.hypot(dx, dy);
    const t = length > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length ** 2)) : 0;
    const distance = Math.hypot(x - ax - dx * t, y - ay - dy * t);
    if (distance < off) [off, passed] = [distance, start + length * t];
    start += length;
  }
  return { off, left: Math.max(0, lengthM - passed) };
}

/** Penunjuk arah: menghitung rute, sisa jarak, dan rute baru kalau pemain menyimpang. */
export class Guide {
  route: Route | null = null;
  private readonly network: RoadNetwork;
  private waited = 0;

  constructor(network: RoadNetwork) {
    this.network = network;
  }

  plan(from: { x: number; y: number }, to: Destination): Route | null {
    const [start, goal] = [this.network.nearest(from.x, from.y), this.network.nearest(to.x, to.y)];
    return start && goal && this.network.route(start, goal);
  }

  follow(from: { x: number; y: number }, to: Destination): void {
    this.route = this.plan(from, to);
    remainingM.value = this.route?.lengthM ?? 0;
    destination.value = this.route && to;
    notice.value = this.route ? '' : `Tidak ada rute ke ${to.name}`;
  }

  clear(): void {
    this.route = null;
    destination.value = null;
  }

  update(at: { x: number; y: number }, dt: number): void {
    const goal = destination.value;
    this.waited += dt;
    if (!goal || !this.route || this.waited < CHECK_EVERY_S) return;
    this.waited = 0;
    const { off, left } = progressOn(this.route, at.x, at.y);
    if (off > OFF_ROUTE_M) {
      this.follow(at, goal);
      return;
    }
    remainingM.value = Math.round(left / 10) * 10;
    if (left > ARRIVED_M) return;
    this.clear();
    notice.value = `Sampai di ${goal.name}`;
  }
}
