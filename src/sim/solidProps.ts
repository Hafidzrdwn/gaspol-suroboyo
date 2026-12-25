import { bounceOff, cellKey, type Impact, impactSideOf, markContact } from './collide';
import { isSettled, type Knock, type KnockPlace, pathOf, placeAlong } from './knock';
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
/** Tiang yang rebah disentuh di sekitar pertengahan bawahnya. */
const LYING_AHEAD_M = 1.2;
const LYING_RADIUS_M = 0.4;

/** Benda padat di pinggir jalan. Diisi per chunk, karena ikut dimuat dan dilepas bersamanya. */
export class SolidGrid {
  private readonly cells = new Map<number, Solid[]>();
  private readonly groups = new Map<string, Solid[]>();
  private readonly knocked = new Set<Solid>();
  /** Berubah sekali di langkah ini: berdiri lagi, atau bengkok. */
  private changed: Solid[] = [];
  private fresh: Solid[] = [];
  private readonly place: KnockPlace = { x: 0, y: 0, up: 0, settled: 0 };
  /** Tinggi tanah di satu titik, supaya benda tidak mendarat melayang di aspal. */
  groundAt: (x: number, y: number) => number = () => 0;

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
        this.launch(solid, solid, Math.atan2(-ny, -nx), into);
        if (slowDown(s, nx, ny, toppleNs / spec.massKg, impact))
          markContact(s, forward, hullM, nx, ny, impact);
        return;
      }
      this.bend(solid, Math.atan2(-ny, -nx), (into * spec.massKg) / toppleNs);
      if (bounceOff(s, nx, ny, reach - distance, impact)) markContact(s, forward, hullM, nx, ny, impact);
    }
  }

  /** Yang tergeletak terpental atau terseret lagi. Yang sudah pecah tinggal kepingan. */
  private kick(spec: VehicleSpec, s: VehicleState, solid: Solid, impact: Impact): void {
    const { kind, scale } = solid;
    const knock = solid.knock!;
    const breakage = breakageOf(kind);
    if (breakage === 'shatter' || !isSettled(kind, knock)) return;
    const { x, y } = placeAlong(this.place, kind, scale, knock);
    const ahead = breakage === 'topple' ? LYING_AHEAD_M : 0;
    const [mx, my] = [x + Math.cos(knock.lay) * ahead, y + Math.sin(knock.lay) * ahead];
    const radiusM = breakage === 'topple' ? LYING_RADIUS_M : SOLID_RULES[kind].radiusM * scale;
    for (const [forward, hullM] of spec.hull) {
      const dx = s.x + Math.cos(s.yaw) * forward - mx;
      const dy = s.y + Math.sin(s.yaw) * forward - my;
      const distance = Math.hypot(dx, dy);
      if (distance >= hullM + radiusM || distance < 1e-6) continue;
      const [nx, ny] = [dx / distance, dy / distance];
      const into = approachSpeed(s, nx, ny);
      if (into === 0) continue;
      this.launch(solid, { x, y }, Math.atan2(-ny, -nx), into);
      slowDown(s, nx, ny, Math.min((KICK_SHARE * SOLID_RULES[kind].toppleNs) / spec.massKg, into), impact);
      return;
    }
  }

  private launch(solid: Solid, { x, y }: { x: number; y: number }, heading: number, speed: number): void {
    const wasDown = solid.knock !== null;
    const { distanceM } = pathOf(solid.kind, { speed, wasDown });
    const [toX, toY] = [x + Math.cos(heading) * distanceM, y + Math.sin(heading) * distanceM];
    const lay = solid.knock?.lay ?? heading;
    const fromM = solid.knock?.toM ?? 0;
    const toM = fromM + this.groundAt(toX, toY) - this.groundAt(x, y);
    solid.knock = { heading, speed, ageS: 0, x, y, lay, fromM, toM, wasDown };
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

/** Kecepatan mendekat ke arah berlawanan `n`, 0 kalau sedang menjauh. */
const approachSpeed = (s: VehicleState, nx: number, ny: number) => {
  const [cos, sin] = [Math.cos(s.yaw), Math.sin(s.yaw)];
  return Math.max(0, -(s.speed * (cos * nx + sin * ny) + s.slip * (cos * ny - sin * nx)));
};

/** Kendaraan terus melaju, tapi kehilangan tenaga yang dipakai merobohkan. Benar kalau ini tumbukan terkeras. */
function slowDown(s: VehicleState, nx: number, ny: number, lost: number, impact: Impact): boolean {
  const [cos, sin] = [Math.cos(s.yaw), Math.sin(s.yaw)];
  const ahead = nx * cos + ny * sin;
  s.speed += lost * ahead;
  s.slip += lost * (ny * cos - nx * sin);
  if (lost <= impact.speed) return false;
  impact.speed = lost;
  impact.side = impactSideOf(-ahead);
  return true;
}
