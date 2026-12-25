import { signal } from '@preact/signals';
import type { RoadNetwork, Route } from '../world/routeFinder';

const OFF_ROUTE_M = 40;
const REPLAN_EVERY_S = 1;
/** Hanya sekitar posisi terakhir yang dicari, supaya rute yang melewati tempat sama dua kali tidak meloncat. */
const SEARCH_M = { behind: 60, ahead: 160 } as const;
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

interface Progress {
  /** Jarak pemain ke rute. */
  off: number;
  /** Jarak yang sudah ditempuh dari awal rute. */
  passed: number;
  /** Nomor angka pertama titik rute berikutnya. */
  next: number;
  x: number;
  y: number;
}

/** Titik terdekat di rute, di sekitar jarak yang sudah ditempuh. */
function progressOn(points: ArrayLike<number>, x: number, y: number, last: number): Progress {
  const best = { off: Number.POSITIVE_INFINITY, passed: last, next: 0, x, y };
  let start = 0;
  for (let i = 2; i < points.length && start < last + SEARCH_M.ahead; i += 2) {
    const [ax, ay] = [points[i - 2]!, points[i - 1]!];
    const [dx, dy] = [points[i]! - ax, points[i + 1]! - ay];
    const length = Math.hypot(dx, dy);
    const t = length > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length ** 2)) : 0;
    const [px, py] = [ax + dx * t, ay + dy * t];
    const off = Math.hypot(x - px, y - py);
    if (off < best.off && start + length > last - SEARCH_M.behind)
      Object.assign(best, { off, passed: start + length * t, next: i, x: px, y: py });
    start += length;
  }
  return best;
}

/** Penunjuk arah: menghitung rute, sisa jarak, dan rute baru kalau pemain menyimpang. */
export class Guide {
  /** Sisa rute dari posisi pemain, x dan y berselang-seling. Yang sudah dilewati hilang. */
  readonly ahead: number[] = [];
  private route: Route | null = null;
  private readonly network: RoadNetwork;
  private passed = 0;
  private sincePlanS = 0;

  constructor(network: RoadNetwork) {
    this.network = network;
  }

  plan(from: { x: number; y: number }, to: Destination): Route | null {
    const [start, goal] = [this.network.nearest(from.x, from.y), this.network.nearest(to.x, to.y)];
    return start && goal && this.network.route(start, goal);
  }

  follow(from: { x: number; y: number }, to: Destination): void {
    this.route = this.plan(from, to);
    this.passed = 0;
    this.sincePlanS = 0;
    this.ahead.splice(0, Number.POSITIVE_INFINITY, ...(this.route?.points ?? []));
    remainingM.value = this.route?.lengthM ?? 0;
    destination.value = this.route && to;
    if (!this.route) notice.value = `Tidak ada rute ke ${to.name}`;
  }

  clear(): void {
    this.route = null;
    this.ahead.length = 0;
    destination.value = null;
  }

  /** Dipanggil tiap frame. */
  update(at: { x: number; y: number }, dt: number): void {
    this.sincePlanS += dt;
    const goal = destination.value;
    if (!goal || !this.route) return;
    const { points, lengthM } = this.route;
    const { off, passed, next, x, y } = progressOn(points, at.x, at.y, this.passed);
    if (off > OFF_ROUTE_M) {
      if (this.sincePlanS > REPLAN_EVERY_S) this.follow(at, goal);
      return;
    }
    this.passed = passed;
    this.ahead.length = 0;
    this.ahead.push(x, y);
    for (let i = next; i < points.length; i++) this.ahead.push(points[i]!);
    const left = Math.max(0, lengthM - passed);
    remainingM.value = Math.round(left / 10) * 10;
    if (left > ARRIVED_M) return;
    this.clear();
    notice.value = `Sampai di ${goal.name}`;
  }
}
