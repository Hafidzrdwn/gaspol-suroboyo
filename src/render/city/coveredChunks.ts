import { Vector3 } from 'three';
import type { Quality } from '../quality';
import type { ChunkCover } from './chunkCover';
import { Horizon } from './horizon';

/** Gedung yang lebih jauh dari ini hampir tidak menambah yang tertutup. */
const SCREENS_WITHIN_M = 160;
/** Kotak yang diuji lebih besar dari isinya, jadi hasilnya masih benar selama mata bergeser sejauh ini. */
const RETRACE_M = 1;
/** Chunk sedekat ini tetap digambar kalau bayangannya bisa jatuh ke tempat yang terlihat. */
const SHADOW_REACH_M: Partial<Record<Quality['shadow'], number>> = { city: 120, cascade: 150 };
const LONGEST_SHADOW_M = 300;
/** Bayangan panjang diperiksa di beberapa titik. Sela di antaranya selalu lebih pendek dari jangkauannya. */
const SHADOW_STEPS = 4;

function gapTo([left, low, right, high]: ChunkCover['box'], x: number, y: number): number {
  return Math.hypot(Math.max(left - x, 0, x - right), Math.max(low - y, 0, y - high));
}

/** Mencari chunk dan pohon yang tertutup gedung dari tempat mata berada. */
export class CoveredChunks {
  readonly horizon = new Horizon();
  private readonly covers = new Map<string, ChunkCover>();
  private readonly hidden = new Set<string>();
  private readonly seenFrom = new Vector3(Number.POSITIVE_INFINITY, 0, 0);

  add(key: string, cover: ChunkCover): void {
    this.covers.set(key, cover);
    this.forget();
  }

  delete(key: string): void {
    this.covers.delete(key);
    this.forget();
  }

  isHidden(key: string): boolean {
    return this.hidden.has(key);
  }

  /** Dipanggil tiap frame. Dihitung ulang hanya setelah mata berpindah, bukan saat kamera berputar. */
  look(eye: Vector3, toLight: Vector3, shadow: Quality['shadow']): void {
    if (eye.distanceTo(this.seenFrom) < RETRACE_M) return;
    this.seenFrom.copy(eye);
    this.hidden.clear();
    const [x, y] = [eye.x, -eye.z];
    this.horizon.trace(x, y, eye.y, this.near(x, y));
    const reachM = SHADOW_REACH_M[shadow] ?? 0;
    for (const [key, cover] of this.covers)
      if (!this.shades(cover, x, y, toLight, reachM) && this.horizon.hidesChunk(cover)) this.hidden.add(key);
  }

  private forget(): void {
    this.seenFrom.x = Number.POSITIVE_INFINITY;
  }

  private *near(x: number, y: number): Generator<ChunkCover> {
    for (const cover of this.covers.values()) if (gapTo(cover.box, x, y) < SCREENS_WITHIN_M) yield cover;
  }

  /** Benar kalau bayangan gedung di chunk ini bisa sampai ke dekat mata. */
  private shades({ box, top }: ChunkCover, x: number, y: number, toLight: Vector3, reachM: number): boolean {
    if (reachM === 0) return false;
    const flat = Math.hypot(toLight.x, toLight.z);
    const longM = Math.min(LONGEST_SHADOW_M, (top * flat) / Math.max(toLight.y, 0.01));
    for (let step = 0; step <= SHADOW_STEPS; step++) {
      const awayM = (longM * step) / SHADOW_STEPS / (flat || 1);
      if (gapTo(box, x + toLight.x * awayM, y - toLight.z * awayM) < reachM) return true;
    }
    return false;
  }
}
