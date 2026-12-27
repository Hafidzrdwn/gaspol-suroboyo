import { approachSpeed, bounceOff, cellKey, type Impact, markContact, slowDown } from './collide';
import { createPlace, isDown, type Knock, lyingSize, placeAlong, type Spot, startKnock } from './knock';
import { clamp } from './math';
import { breakageOf, SOLID_RULES, type SolidKind } from './solidRules';
import type { VehicleSpec, VehicleState } from './types';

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
  /** Tiang yang miring tapi masih berdiri dan padat. */
  bend: { heading: number; rad: number } | null;
}

const CELL_M = 16;
/** Selesai bergerak, tinggal tergeletak. */
export const KNOCK_SETTLED_S = 3;
const RESTORE_BEYOND_M = 150;

/** Di bawah bagian ini dari ambang robohnya, tiang tidak bengkok. */
const BEND_FROM_SHARE = 0.3;
const MOST_BENT_RAD = 0.42;
/** Tenaga untuk menggeser benda yang sudah tergeletak. */
const KICK_SHARE = 0.1;
/** Benda yang hanya tersenggol pelan tidak berserakan dan tidak berbunyi. */
const HEARD_FROM_MS = 1;
/** Setelah satu ruas pagar jebol, ruas di sebelahnya sebentar kehilangan penahannya. */
const BREACH = { seconds: 0.9, holdShare: 0.15 } as const;

/** Benda padat di pinggir jalan. Diisi per chunk, karena ikut dimuat dan dilepas bersamanya. */
export class SolidGrid {
  private readonly cells = new Map<number, Solid[]>();
  private readonly groups = new Map<string, Solid[]>();
  private readonly knocked = new Set<Solid>();
  /** Berubah sekali di langkah ini: berdiri lagi, atau bengkok. */
  private changed: Solid[] = [];
  private fresh: Solid[] = [];
  private readonly place = createPlace();
  private breachS = 0;
  /** Tinggi tanah di satu titik, supaya benda tidak mendarat melayang atau terbenam. */
  groundAt: (x: number, y: number) => number = () => 0;
  /** Bagian jalur (0 sampai 1) sebelum terhalang dinding. */
  clearShare: (ax: number, ay: number, bx: number, by: number) => number = () => 1;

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
        if (!bucket) continue;
        for (const solid of bucket) {
          if (solid.knock) this.kick(spec, s, solid, impact);
          else this.touch(spec, s, solid, impact);
        }
      }
    }
  }

  /** Memajukan benda yang roboh. Yang sudah jauh dari pemain berdiri lagi. */
  advance(dt: number, x: number, y: number): void {
    this.breachS = Math.max(0, this.breachS - dt);
    for (const solid of this.knocked) {
      if (solid.knock) solid.knock.ageS += dt;
      if (Math.hypot(solid.x - x, solid.y - y) < RESTORE_BEYOND_M) continue;
      solid.knock = null;
      solid.bend = null;
      this.knocked.delete(solid);
      this.changed.push(solid);
    }
  }

  /** Benda yang gambarnya perlu diperbarui di frame ini. */
  forEachMoved(visit: (solid: Solid) => void): void {
    for (const solid of this.changed) visit(solid);
    this.changed.length = 0;
    for (const solid of this.knocked) if (solid.knock && solid.knock.ageS < KNOCK_SETTLED_S) visit(solid);
  }

  /** Benda yang baru saja kena, sekali untuk tiap tabrakan. */
  forEachFresh(visit: (solid: Solid) => void): void {
    for (const solid of this.fresh) visit(solid);
    this.fresh.length = 0;
  }

  private touch(spec: VehicleSpec, s: VehicleState, solid: Solid, impact: Impact): void {
    const { radiusM, halfM = 0, toppleNs, absorbs = 1 } = SOLID_RULES[solid.kind];
    const isLoose = halfM > 0 && this.breachS > 0;
    const holdNs = isLoose ? toppleNs * BREACH.holdShare : toppleNs;
    for (const [forward, hullM] of spec.hull) {
      let dx = s.x + Math.cos(s.yaw) * forward - solid.x;
      let dy = s.y + Math.sin(s.yaw) * forward - solid.y;
      const reach = hullM + radiusM * solid.scale;
      if (halfM > 0) {
        if (dx * dx + dy * dy > (reach + halfM) ** 2) continue;
        const [ux, uy] = [Math.cos(solid.yaw), Math.sin(solid.yaw)];
        const along = clamp(dx * ux + dy * uy, -halfM, halfM);
        dx -= ux * along;
        dy -= uy * along;
      }
      const distance = Math.hypot(dx, dy);
      if (distance >= reach || distance < 1e-6) continue;
      const [nx, ny] = [dx / distance, dy / distance];
      const into = approachSpeed(s, nx, ny);
      if (into * spec.massKg > holdNs) {
        this.launch(solid, solid, Math.atan2(-ny, -nx), into);
        if (halfM > 0) this.breachS = BREACH.seconds;
        const lost = holdNs / spec.massKg;
        if (slowDown(s, nx, ny, { lost: lost * absorbs, felt: lost }, impact))
          markContact(s, forward, hullM, nx, ny, impact);
        return;
      }
      this.bend(solid, Math.atan2(-ny, -nx), (into * spec.massKg) / toppleNs);
      if (!bounceOff(s, nx, ny, reach - distance, impact)) continue;
      markContact(s, forward, hullM, nx, ny, impact);
      impact.struck = solid;
    }
  }

  /** Yang tergeletak terpental atau terseret lagi. Kepingan dan ruas pagar yang rebah bisa dilindas. */
  private kick(spec: VehicleSpec, s: VehicleState, solid: Solid, impact: Impact): void {
    const { kind } = solid;
    const knock = solid.knock!;
    if (breakageOf(kind) === 'shatter' || SOLID_RULES[kind].halfM || !isDown(kind, knock)) return;
    const from = placeAlong(this.place, kind, knock);
    const { x, y, turn } = from;
    const { aheadM, radiusM } = lyingSize(solid);
    const mx = x + Math.cos(knock.lay + turn) * aheadM;
    const my = y + Math.sin(knock.lay + turn) * aheadM;
    for (const [forward, hullM] of spec.hull) {
      const dx = s.x + Math.cos(s.yaw) * forward - mx;
      const dy = s.y + Math.sin(s.yaw) * forward - my;
      const distance = Math.hypot(dx, dy);
      if (distance >= hullM + radiusM || distance < 1e-6) continue;
      const [nx, ny] = [dx / distance, dy / distance];
      const into = approachSpeed(s, nx, ny);
      if (into === 0) continue;
      this.launch(solid, from, Math.atan2(-ny, -nx), into);
      const lost = Math.min((KICK_SHARE * SOLID_RULES[kind].toppleNs) / spec.massKg, into);
      slowDown(s, nx, ny, { lost, felt: lost }, impact);
      return;
    }
  }

  private launch(solid: Solid, from: Spot, heading: number, speed: number): void {
    solid.knock = startKnock(solid, from, { heading, speed, wasDown: solid.knock !== null }, this);
    this.knocked.add(solid);
    if (speed > HEARD_FROM_MS) this.fresh.push(solid);
  }

  /** `share` adalah tenaga tabrakan dibanding ambang robohnya. */
  private bend(solid: Solid, heading: number, share: number): void {
    if (!SOLID_RULES[solid.kind].bends || share < BEND_FROM_SHARE) return;
    const rad = MOST_BENT_RAD * Math.min(1, share);
    if (rad <= (solid.bend?.rad ?? 0)) return;
    solid.bend = { heading, rad };
    this.knocked.add(solid);
    this.changed.push(solid);
  }
}
