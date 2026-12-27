import type { Vector3 } from 'three';
import type { Solid } from '../../sim/solidProps';
import { faultyLevel, isLampKind, type Lamp, lampAt } from './lampPools';
import { lampUniforms } from './lampShader';
import { paintTile, readTile, SPREAD_M, TILE_M, TILES, wrap } from './lampTile';

/** Petak sedekat ini dilukis di frame yang sama. Sisanya beberapa per frame. */
const URGENT_TILES = 2;
const PAINTS_PER_FRAME = 2;
/** Kekuatan cahaya satu lampu jalan penuh, dalam satuan cahaya Three. */
const LAMP_POWER = 4.6;
const FLICKER_WITHIN_M = 110;
const NOTHING = Number.NaN;

const tileKey = (tx: number, tz: number) => tx * 8192 + tz;
const slotOf = (tx: number, tz: number) => wrap(tz, TILES) * TILES + wrap(tx, TILES);
const tileAt = (metres: number) => Math.floor(metres / TILE_M);

/** Petak di sekeliling pemain, dari yang terdekat. */
const AROUND = Array.from({ length: TILES * TILES }, (_, i) => ({
  dx: (i % TILES) - TILES / 2,
  dz: Math.floor(i / TILES) - TILES / 2,
})).sort((a, b) => Math.hypot(a.dx, a.dz) - Math.hypot(b.dx, b.dz));

/**
 * Cahaya semua lampu jalan dilihat dari atas. Teksturnya berulang tiap `LAMP_MAP_M`, jadi saat pemain
 * bergerak hanya petak yang baru masuk yang dilukis.
 */
export class LampMap {
  private readonly groups = new Map<string, Lamp[]>();
  private readonly tiles = new Map<number, Set<Lamp>>();
  private readonly lamps = new Map<Solid, Lamp>();
  /** Petak yang sekarang tersimpan di tiap tempat. */
  private readonly painted = new Float64Array(TILES * TILES).fill(NOTHING);
  private readonly faulty = new Set<Lamp>();
  private isSettled = false;
  private centerX = NOTHING;
  private centerZ = NOTHING;
  private seconds = 0;

  /** Terang 0 sampai 1 lampu ini, untuk kepala lampu dan pendarnya. */
  shownLevel(solid: Solid): number {
    const lamp = this.lamps.get(solid);
    return lamp ? Math.min(1, (lamp.level * lamp.power) / lamp.pool.power) : 1;
  }

  add(key: string, solids: readonly Solid[]): void {
    const group = this.groups.get(key) ?? [];
    this.groups.set(key, group);
    for (const solid of solids) {
      if (!isLampKind(solid.kind)) continue;
      const lamp = lampAt(solid, solid.kind);
      group.push(lamp);
      this.lamps.set(solid, lamp);
      if (lamp.isFaulty) this.faulty.add(lamp);
      this.eachTile(lamp, (tile) => this.lampsIn(tile).add(lamp));
      this.repaint(lamp);
    }
  }

  remove(key: string): void {
    for (const lamp of this.groups.get(key) ?? []) {
      this.lamps.delete(lamp.solid);
      this.faulty.delete(lamp);
      this.eachTile(lamp, (tile) => this.lampsIn(tile).delete(lamp));
      this.repaint(lamp);
    }
    this.groups.delete(key);
  }

  /** Lampu yang roboh padam, dan menyala lagi setelah berdiri. */
  moved(solid: Solid): void {
    const lamp = this.lamps.get(solid);
    if (lamp) this.setLevel(lamp, solid.knock ? 0 : 1);
  }

  /** `power` 0 sampai 1. Di siang hari tidak ada yang dilukis. `onFlicker` untuk lampu yang terangnya berubah. */
  update(eye: Vector3, farM: number, power: number, dt: number, onFlicker: (solid: Solid) => void): void {
    const uniform = lampUniforms.uLamp.value;
    uniform[0] = eye.x;
    uniform[1] = eye.z;
    uniform[2] = power * LAMP_POWER;
    if (power <= 0) return;
    this.seconds += dt;
    this.flicker(eye, onFlicker);
    const [tx, tz] = [tileAt(eye.x), tileAt(eye.z)];
    if (this.isSettled && tx === this.centerX && tz === this.centerZ) return;
    [this.centerX, this.centerZ] = [tx, tz];
    this.paintAround(tx, tz, Math.ceil(farM / TILE_M));
  }

  /** Terang lampu jalan di tanah, 1 tepat di bawah satu lampu penuh. */
  lightAt(x: number, y: number): number {
    const [tx, tz] = [tileAt(x), tileAt(-y)];
    if (this.painted[slotOf(tx, tz)] !== tileKey(tx, tz)) return 0;
    return readTile(x, -y);
  }

  private flicker(eye: Vector3, onFlicker: (solid: Solid) => void): void {
    for (const lamp of this.faulty) {
      if (lamp.solid.knock || Math.hypot(lamp.x - eye.x, lamp.z - eye.z) > FLICKER_WITHIN_M) continue;
      const level = faultyLevel(lamp, this.seconds);
      if (level === lamp.level) continue;
      this.setLevel(lamp, level);
      onFlicker(lamp.solid);
    }
  }

  private setLevel(lamp: Lamp, level: number): void {
    if (lamp.level === level) return;
    lamp.level = level;
    this.repaint(lamp);
  }

  private repaint(lamp: Lamp): void {
    this.isSettled = false;
    this.eachTile(lamp, (tile, slot) => {
      if (this.painted[slot] === tile) this.painted[slot] = NOTHING;
    });
  }

  private eachTile({ x, z }: Lamp, visit: (tile: number, slot: number) => void): void {
    for (let tx = tileAt(x - SPREAD_M); tx <= tileAt(x + SPREAD_M); tx++)
      for (let tz = tileAt(z - SPREAD_M); tz <= tileAt(z + SPREAD_M); tz++)
        visit(tileKey(tx, tz), slotOf(tx, tz));
  }

  private lampsIn(tile: number): Set<Lamp> {
    const found = this.tiles.get(tile) ?? new Set<Lamp>();
    this.tiles.set(tile, found);
    return found;
  }

  private paintAround(centerX: number, centerZ: number, farTiles: number): void {
    let left = PAINTS_PER_FRAME;
    for (const { dx, dz } of AROUND) {
      const [tx, tz] = [centerX + dx, centerZ + dz];
      if (this.painted[slotOf(tx, tz)] === tileKey(tx, tz)) continue;
      const away = Math.max(Math.abs(dx), Math.abs(dz));
      if (away > farTiles) continue;
      const isUrgent = away <= URGENT_TILES;
      if (!isUrgent && left <= 0) return;
      left--;
      this.paint(tx, tz);
    }
    this.isSettled = true;
  }

  private paint(tx: number, tz: number): void {
    const key = tileKey(tx, tz);
    paintTile(this.tiles.get(key) ?? [], tx, tz);
    this.painted[slotOf(tx, tz)] = key;
  }
}
