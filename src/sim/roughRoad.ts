import { cellKey } from './collide';
import { clamp } from './math';
import type { VehicleSpec, VehicleState } from './types';

/** Urutannya tersimpan di data peta. */
export const BUMP_KINDS = ['speedBump', 'pothole', 'patch'] as const;
export type BumpKind = (typeof BUMP_KINDS)[number];

/** Rintangan di aspal. `yaw` searah jalan, ukuran setengah ke depan dan ke samping dalam meter. */
export interface Bump {
  kind: BumpKind;
  x: number;
  y: number;
  yaw: number;
  halfLengthM: number;
  halfWidthM: number;
}

interface BumpRule {
  /** Tinggi puncak terhadap aspal. Negatif berarti amblas. */
  heightM: number;
  safeMs: number;
  /** Kerusakan tiap m/s di atas kecepatan aman. */
  bodyPerMs: number;
  tiresPerMs: number;
  /** Tarikan setir (rad/s) pada kelebihan kecepatan penuh. */
  pull: Record<VehicleSpec['cls'], number>;
}

export const BUMP_RULES: Record<BumpKind, BumpRule> = {
  speedBump: {
    heightM: 0.075,
    safeMs: 20 / 3.6,
    bodyPerMs: 0.003,
    tiresPerMs: 0,
    pull: { bike: 0.5, car: 0 },
  },
  pothole: {
    heightM: -0.09,
    safeMs: 30 / 3.6,
    bodyPerMs: 0.001,
    tiresPerMs: 0.007,
    pull: { bike: 1, car: 0.6 },
  },
  patch: {
    heightM: -0.02,
    safeMs: Number.POSITIVE_INFINITY,
    bodyPerMs: 0,
    tiresPerMs: 0,
    pull: { bike: 0, car: 0 },
  },
};
const FULL_PULL_EXCESS_MS = 8;
const CELL_M = 16;
/** Setengah lebar jejak ban, supaya mobil kena walau lubangnya hanya di satu sisi. */
const TRACK_M = { bike: 0.08, car: 0.8 } as const;

/** Tinggi rintangan di satu titik, 0 di luar tepinya. Melengkung mulus dari tepi ke puncak. */
export function heightIn(bump: Bump, x: number, y: number, trackM: number): number {
  const [dx, dy] = [x - bump.x, y - bump.y];
  const [c, s] = [Math.cos(bump.yaw), Math.sin(bump.yaw)];
  const ahead = Math.abs(dx * c + dy * s) / bump.halfLengthM;
  const aside = Math.abs(dy * c - dx * s) - trackM;
  if (ahead >= 1 || aside >= bump.halfWidthM) return 0;
  return BUMP_RULES[bump.kind].heightM * (1 - ahead * ahead);
}

/** Polisi tidur dan lubang, diisi per chunk seperti benda padat. */
export class RoughRoad {
  private readonly cells = new Map<number, Bump[]>();
  private readonly groups = new Map<string, readonly Bump[]>();
  private under: Bump | null = null;

  add(key: string, bumps: readonly Bump[]): void {
    this.groups.set(key, bumps);
    for (const bump of bumps) {
      const cell = cellKey(Math.floor(bump.x / CELL_M), Math.floor(bump.y / CELL_M));
      this.cells.set(cell, [...(this.cells.get(cell) ?? []), bump]);
    }
  }

  remove(key: string): void {
    for (const bump of this.groups.get(key) ?? []) {
      const cell = cellKey(Math.floor(bump.x / CELL_M), Math.floor(bump.y / CELL_M));
      const bucket = this.cells.get(cell);
      bucket?.splice(bucket.indexOf(bump), 1);
    }
    this.groups.delete(key);
  }

  /** Rintangan di bawah satu titik, atau `null`. */
  at(x: number, y: number, trackM: number): Bump | null {
    const cx = Math.floor(x / CELL_M);
    const cy = Math.floor(y / CELL_M);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const bucket = this.cells.get(cellKey(cx + i, cy + j));
        if (bucket) for (const bump of bucket) if (heightIn(bump, x, y, trackM) !== 0) return bump;
      }
    return null;
  }

  /** Tinggi aspal di bawah satu sumbu roda, `ahead` meter di depan titik tengah kendaraan. */
  heightUnder(spec: VehicleSpec, s: VehicleState, ahead: number): number {
    const [x, y] = [s.x + Math.cos(s.yaw) * ahead, s.y + Math.sin(s.yaw) * ahead];
    const bump = this.at(x, y, TRACK_M[spec.cls]);
    return bump ? heightIn(bump, x, y, TRACK_M[spec.cls]) : 0;
  }

  /** Satu hentakan tiap roda depan masuk ke rintangan. Mengembalikan rintangan yang baru diinjak. */
  cross(spec: VehicleSpec, s: VehicleState, isDamaging: boolean): Bump | null {
    const ahead = (Math.sign(s.speed) * spec.wheelbaseM) / 2;
    const [x, y] = [s.x + Math.cos(s.yaw) * ahead, s.y + Math.sin(s.yaw) * ahead];
    const bump = this.at(x, y, TRACK_M[spec.cls]);
    const isNew = bump !== null && bump !== this.under;
    this.under = bump;
    if (!isNew) return null;
    jolt(bump, spec, s, isDamaging);
    return bump;
  }
}

function jolt(bump: Bump, spec: VehicleSpec, s: VehicleState, isDamaging: boolean): void {
  const { safeMs, bodyPerMs, tiresPerMs, pull } = BUMP_RULES[bump.kind];
  const excess = Math.max(0, Math.abs(s.speed) - safeMs);
  if (excess === 0) return;
  const aside = (bump.y - s.y) * Math.cos(s.yaw) - (bump.x - s.x) * Math.sin(s.yaw);
  s.yawRate += Math.sign(aside || 1) * pull[spec.cls] * clamp(excess / FULL_PULL_EXCESS_MS, 0, 1);
  if (!isDamaging) return;
  s.condition.body = Math.max(0, s.condition.body - bodyPerMs * excess);
  s.condition.tires = Math.max(0, s.condition.tires - tiresPerMs * excess);
}
