import { metal, plaster, rooftile } from './buildingPatterns';
import { clouds } from './cloudPattern';
import { SIZE } from './noise';
import { ripples } from './ripplePattern';
import { asphalt, concrete, cracks, kerb, type Pattern, paving, slabs, tiles } from './surfacePatterns';

/** Urutan lapisan tekstur beserta panjang satu ulangannya di dunia. Awan dan riak mengatur ukurannya sendiri. */
export const SURFACE_TILE_M = {
  asphalt: 3,
  concrete: 4,
  paving: 2,
  tiles: 2.4,
  patterned: 2.4,
  kerb: 2,
  cracks: 14,
  plaster: 4,
  rooftile: 2,
  metal: 2,
  clouds: 1,
  ripples: 1,
} as const;
export type SurfaceLayer = keyof typeof SURFACE_TILE_M;

const PAINTERS: Record<SurfaceLayer, () => Pattern> = {
  asphalt,
  concrete,
  paving,
  tiles,
  patterned: slabs,
  kerb,
  cracks,
  plaster,
  rooftile,
  metal,
  clouds,
  ripples,
};
const SLOPE = 1.4;
const toByte = (value: number) => Math.min(255, Math.max(0, Math.round(value * 255)));

export interface SurfacePixels {
  /** Rona, kemiringan x, kemiringan y, dan cat untuk tiap piksel. */
  pixels: Uint8Array<ArrayBuffer>;
  size: number;
  layers: number;
  /** Lama pembuatannya, untuk panel debug. */
  tookMs: number;
}

function writeLayer({ tone, height, paint }: Pattern, out: Uint8Array): void {
  for (let i = 0; i < tone.length; i++) {
    const right = (i % SIZE) + 1 < SIZE ? i + 1 : i + 1 - SIZE;
    const below = (i + SIZE) % tone.length;
    out[i * 4] = toByte(tone[i]!);
    out[i * 4 + 1] = toByte(0.5 + (height[i]! - height[right]!) * SLOPE * 0.5);
    out[i * 4 + 2] = toByte(0.5 + (height[i]! - height[below]!) * SLOPE * 0.5);
    out[i * 4 + 3] = paint ? toByte(paint[i]!) : 255;
  }
}

/** Semua tekstur jalan dan gedung. Hasilnya selalu sama. */
export function paintSurfaces(): SurfacePixels {
  const start = performance.now();
  const painters = Object.values(PAINTERS);
  const layerBytes = SIZE * SIZE * 4;
  const pixels = new Uint8Array(layerBytes * painters.length);
  for (const [n, paint] of painters.entries())
    writeLayer(paint(), pixels.subarray(n * layerBytes, (n + 1) * layerBytes));
  return { pixels, size: SIZE, layers: painters.length, tookMs: performance.now() - start };
}
