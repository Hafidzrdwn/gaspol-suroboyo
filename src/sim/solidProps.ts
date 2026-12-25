import { bounceOff, cellKey, type Impact, impactSideOf } from './collide';
import type { VehicleSpec, VehicleState } from './types';

export type SolidKind =
  | 'rainTree'
  | 'shadeTree'
  | 'tabebuya'
  | 'columnTree'
  | 'palm'
  | 'fanPalm'
  | 'shrub'
  | 'streetLamp'
  | 'trafficLight'
  | 'cone'
  | 'roadSign'
  | 'signPole'
  | 'flag'
  | 'bench'
  | 'gardenLamp'
  | 'bin'
  | 'planter'
  | 'bollard'
  | 'barrier'
  | 'waterBarrier'
  | 'utilityPole'
  | 'cart'
  | 'tent'
  | 'becak'
  | 'parkedBike';

/** Jatuh atau terpental searah `heading`. */
export interface Knock {
  heading: number;
  speed: number;
  ageS: number;
}

export interface Solid {
  /** Kelompok asalnya, biasanya chunk, dan nomor urut di dalamnya. */
  key: string;
  index: number;
  kind: SolidKind;
  /** Bentuknya, untuk jenis yang punya beberapa. */
  form: number;
  x: number;
  y: number;
  yaw: number;
  scale: number;
  knock: Knock | null;
}

interface SolidRule {
  radiusM: number;
  /** Momentum kendaraan (kg m/s) yang merobohkannya. */
  toppleNs: number;
}

export const SOLID_RULES: Record<SolidKind, SolidRule> = {
  rainTree: { radiusM: 0.36, toppleNs: Number.POSITIVE_INFINITY },
  shadeTree: { radiusM: 0.2, toppleNs: Number.POSITIVE_INFINITY },
  tabebuya: { radiusM: 0.14, toppleNs: Number.POSITIVE_INFINITY },
  columnTree: { radiusM: 0.16, toppleNs: Number.POSITIVE_INFINITY },
  palm: { radiusM: 0.2, toppleNs: Number.POSITIVE_INFINITY },
  fanPalm: { radiusM: 0.16, toppleNs: Number.POSITIVE_INFINITY },
  shrub: { radiusM: 0.4, toppleNs: Number.POSITIVE_INFINITY },
  streetLamp: { radiusM: 0.12, toppleNs: 9000 },
  trafficLight: { radiusM: 0.1, toppleNs: 7500 },
  cone: { radiusM: 0.2, toppleNs: 0 },
  roadSign: { radiusM: 0.06, toppleNs: 2500 },
  /** Tiang palang iklan pada skala 1. Tiang spanduk dan papan penunjuk memakai skala kecil. */
  signPole: { radiusM: 0.3, toppleNs: Number.POSITIVE_INFINITY },
  flag: { radiusM: 0.05, toppleNs: 1200 },
  bench: { radiusM: 0.55, toppleNs: 4500 },
  gardenLamp: { radiusM: 0.1, toppleNs: 5000 },
  bin: { radiusM: 0.4, toppleNs: 1400 },
  planter: { radiusM: 0.4, toppleNs: 6000 },
  bollard: { radiusM: 0.2, toppleNs: Number.POSITIVE_INFINITY },
  barrier: { radiusM: 0.5, toppleNs: Number.POSITIVE_INFINITY },
  waterBarrier: { radiusM: 0.5, toppleNs: 1600 },
  utilityPole: { radiusM: 0.17, toppleNs: Number.POSITIVE_INFINITY },
  cart: { radiusM: 0.65, toppleNs: 2200 },
  tent: { radiusM: 1.1, toppleNs: 3000 },
  becak: { radiusM: 0.65, toppleNs: 1800 },
  parkedBike: { radiusM: 0.42, toppleNs: 1500 },
};
const CELL_M = 16;
/** Selesai bergerak, tinggal tergeletak. */
export const KNOCK_SETTLED_S = 3;
const RESTORE_BEYOND_M = 150;

export const isSolidKind = (kind: string): kind is SolidKind => kind in SOLID_RULES;

/** Benda padat di pinggir jalan. Diisi per chunk, karena ikut dimuat dan dilepas bersamanya. */
export class SolidGrid {
  private readonly cells = new Map<number, Solid[]>();
  private readonly groups = new Map<string, Solid[]>();
  private readonly knocked = new Set<Solid>();
  private restored: Solid[] = [];

  add(key: string, solids: Solid[]): void {
    this.groups.set(key, [...(this.groups.get(key) ?? []), ...solids]);
    for (const solid of solids) {
      const cell = cellKey(Math.floor(solid.x / CELL_M), Math.floor(solid.y / CELL_M));
      const bucket = this.cells.get(cell);
      if (bucket) bucket.push(solid);
      else this.cells.set(cell, [solid]);
    }
  }

  remove(key: string): void {
    for (const solid of this.groups.get(key) ?? []) {
      const cell = cellKey(Math.floor(solid.x / CELL_M), Math.floor(solid.y / CELL_M));
      const bucket = this.cells.get(cell);
      bucket?.splice(bucket.indexOf(solid), 1);
      this.knocked.delete(solid);
    }
    this.groups.delete(key);
  }

  /** Dipanggil setelah `resolveWalls`. Menulis tumbukan yang lebih keras ke `impact`. */
  resolve(spec: VehicleSpec, s: VehicleState, impact: Impact): void {
    const cx = Math.floor(s.x / CELL_M);
    const cy = Math.floor(s.y / CELL_M);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const bucket = this.cells.get(cellKey(cx + i, cy + j));
        if (bucket) for (const solid of bucket) if (!solid.knock) this.touch(spec, s, solid, impact);
      }
    }
  }

  /** Memajukan benda yang roboh. Yang sudah jauh dari pemain berdiri lagi. */
  advance(dt: number, x: number, y: number): void {
    for (const solid of this.knocked) {
      solid.knock!.ageS += dt;
      if (Math.hypot(solid.x - x, solid.y - y) < RESTORE_BEYOND_M) continue;
      solid.knock = null;
      this.knocked.delete(solid);
      this.restored.push(solid);
    }
  }

  /** Benda yang gambarnya perlu diperbarui di frame ini. */
  forEachMoved(visit: (solid: Solid) => void): void {
    for (const solid of this.restored) visit(solid);
    this.restored.length = 0;
    for (const solid of this.knocked) if (solid.knock!.ageS < KNOCK_SETTLED_S) visit(solid);
  }

  private touch(spec: VehicleSpec, s: VehicleState, solid: Solid, impact: Impact): void {
    const { radiusM, toppleNs } = SOLID_RULES[solid.kind];
    for (const [forward, hullM] of spec.hull) {
      const dx = s.x + Math.cos(s.yaw) * forward - solid.x;
      const dy = s.y + Math.sin(s.yaw) * forward - solid.y;
      const reach = hullM + radiusM * solid.scale;
      const distance = Math.hypot(dx, dy);
      if (distance >= reach || distance < 1e-6) continue;
      const [nx, ny] = [dx / distance, dy / distance];
      const into = approachSpeed(s, nx, ny);
      if (into * spec.massKg > toppleNs) {
        solid.knock = { heading: Math.atan2(-ny, -nx), speed: into, ageS: 0 };
        this.knocked.add(solid);
        slowDown(s, nx, ny, toppleNs / spec.massKg, impact);
        return;
      }
      bounceOff(s, nx, ny, reach - distance, impact);
    }
  }
}

/** Kecepatan mendekat ke arah berlawanan `n`, 0 kalau sedang menjauh. */
const approachSpeed = (s: VehicleState, nx: number, ny: number) => {
  const [cos, sin] = [Math.cos(s.yaw), Math.sin(s.yaw)];
  return Math.max(0, -(s.speed * (cos * nx + sin * ny) + s.slip * (cos * ny - sin * nx)));
};

/** Kendaraan terus melaju, tapi kehilangan tenaga yang dipakai merobohkan. */
function slowDown(s: VehicleState, nx: number, ny: number, lost: number, impact: Impact): void {
  const [cos, sin] = [Math.cos(s.yaw), Math.sin(s.yaw)];
  const ahead = nx * cos + ny * sin;
  s.speed += lost * ahead;
  s.slip += lost * (ny * cos - nx * sin);
  if (lost <= impact.speed) return;
  impact.speed = lost;
  impact.side = impactSideOf(-ahead);
}
