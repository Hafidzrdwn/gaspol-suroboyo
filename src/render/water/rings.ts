import { type IUniform, Vector3, Vector4 } from 'three';
import { toScene } from '../coords';

export const RINGS = 8;
export const RING_LIFE_S = 6;

/** Cincin riak yang melebar: letaknya di bidang air (x, z), umurnya, dan kuatnya 0 sampai 1. */
const rings = Array.from({ length: RINGS }, () => new Vector4());
export const ringUniform: IUniform<Vector4[]> = { value: rings };

const at = new Vector3();
let next = 0;

/** `x` dan `y` dalam sumbu sim. Yang tertua dipakai ulang. */
export function addRing(x: number, y: number, power: number): void {
  toScene(at, x, y, 0);
  rings[next]!.set(at.x, at.z, 0, power);
  next = (next + 1) % RINGS;
}

export function ageRings(dt: number): void {
  for (const ring of rings) {
    ring.z += dt;
    if (ring.z > RING_LIFE_S) ring.w = 0;
  }
}
