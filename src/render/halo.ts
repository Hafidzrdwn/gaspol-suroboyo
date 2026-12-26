import { Box3, type BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import type { Vec3 } from './vehicles/shapes';

/** Titik lampu yang memendar, dengan lebar pendarnya. */
export interface HaloSpot {
  at: Vec3;
  sizeM: number;
}

const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, -1],
  [1, 1],
  [-1, 1],
] as const;

/** Bidang yang selalu menghadap kamera, melebar pelan di kejauhan supaya deretan lampu tetap terbaca. */
export const HALO_VERTEX = /* glsl */ `
vec4 faceEye(vec4 seen, vec2 corner, float sizeM) {
  float away = -seen.z;
  seen.xy += corner * sizeM * (1.0 + 0.012 * away);
  // Maju sedikit supaya tidak terpotong rumah lampunya sendiri.
  seen.xyz *= 1.0 - min(0.5, away * 0.3) / max(away, 0.1);
  return seen;
}
`;

/**
 * Pendar ditulis langsung untuk layar. Kalau digambar ke gambar HDR dulu, nilainya diubah menjadi
 * cahaya supaya hasil akhirnya sama.
 */
export const ON_SCREEN = /* glsl */ `
vec3 onScreen(vec3 color) {
#ifdef TONE_MAPPING
  return color;
#else
  return pow(color, vec3(2.2)) * 1.4;
#endif
}
`;

export const HALO_FRAGMENT = /* glsl */ `
float haloAt(vec2 spread) {
  float fall = max(0.0, 1.0 - length(spread));
  return 0.3 * fall * fall + 0.45 * pow(fall, 5.0) + 0.7 * pow(fall, 18.0);
}
${ON_SCREEN}`;

/** Bidang pendar kosong di tiap titik. `corner` dan `halo` dibaca `faceEye`. */
export function haloQuads(spots: readonly HaloSpot[]): Record<'position' | 'corner' | 'halo', number[]> {
  return {
    position: spots.flatMap(({ at }) => CORNERS.flatMap(() => [...at])),
    corner: spots.flatMap(() => CORNERS.flat()),
    halo: spots.flatMap(({ sizeM }) => CORNERS.map(() => sizeM)),
  };
}

/** Lampu yang lebih rapat dari ini memendar sebagai satu lampu. */
const MERGE_M = 1;
const GLOWING = 1;
const HALO_PER_RADIUS = 3;
const SMALLEST_M = 1.5;

/** Mencari bagian bentuk yang menyala di malam hari lewat atribut `traits`. */
export function glowingSpots(shape: BufferGeometry): HaloSpot[] {
  const [position, traits] = [shape.getAttribute('position'), shape.getAttribute('traits')];
  const lamps: Box3[] = [];
  const p = new Vector3();
  for (let i = 0; i < position.count; i++) {
    if (traits.getY(i) < GLOWING) continue;
    p.fromBufferAttribute(position, i);
    const near = lamps.find((lamp) => lamp.distanceToPoint(p) < MERGE_M);
    if (near) near.expandByPoint(p);
    else lamps.push(new Box3(p.clone(), p.clone()));
  }
  return lamps.map((lamp) => {
    const size = lamp.getSize(p);
    const sizeM = Math.max(SMALLEST_M, Math.hypot(size.x, size.z) * HALO_PER_RADIUS);
    return { at: lamp.getCenter(p).toArray(), sizeM };
  });
}

export const attributesOf = (shape: BufferGeometry, parts: Record<string, [number[], number]>) => {
  for (const [name, [values, size]] of Object.entries(parts))
    shape.setAttribute(name, new Float32BufferAttribute(values, size));
  return shape;
};
