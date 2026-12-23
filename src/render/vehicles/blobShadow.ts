import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial } from 'three';
import type { VehicleClass } from '../../sim/types';

const SIZE_M: Record<VehicleClass, readonly [halfLength: number, halfWidth: number]> = {
  bike: [1.15, 0.5],
  car: [2.35, 1.2],
};
const SEGMENTS = 24;
/** Tipis saja kalau bayangan matahari ikut digambar. */
export const BLOB_OPACITY = { alone: 1, withSun: 0.45 } as const;
const DARKNESS = 0.55;
const HEIGHT_M = 0.03;

/** Lingkaran gelap yang memudar ke tepi, supaya kendaraan terasa menapak. */
export function createBlobShadow(cls: VehicleClass): Mesh {
  const [halfLength, halfWidth] = SIZE_M[cls];
  const position: number[] = [];
  const color: number[] = [];
  const add = (radius: number, i: number, alpha: number) => {
    const angle = (i / SEGMENTS) * 2 * Math.PI;
    position.push(Math.cos(angle) * radius * halfLength, HEIGHT_M, -Math.sin(angle) * radius * halfWidth);
    color.push(0, 0, 0, alpha);
  };
  for (let i = 0; i < SEGMENTS; i++) {
    add(0, i, DARKNESS);
    add(0.55, i, DARKNESS);
    add(0.55, i + 1, DARKNESS);
    add(0.55, i, DARKNESS);
    add(1, i, 0);
    add(1, i + 1, 0);
    add(0.55, i, DARKNESS);
    add(1, i + 1, 0);
    add(0.55, i + 1, DARKNESS);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(color, 4));
  const material = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  return new Mesh(geometry, material);
}
