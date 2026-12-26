import { BufferAttribute, BufferGeometry, Color, SRGBColorSpace } from 'three';
import type { BakedModel } from '../../world/modelLoader';

const MM_PER_M = 1000;
const INT8 = 127;
const UINT8 = 255;

/** Model Blender menjadi bentuk yang dibaca bahan benda jalan. */
export function bakedShape({ position, normal, color, index }: BakedModel): BufferGeometry {
  const count = position.length / 3;
  const [at, way, tint] = [0, 1, 2].map(() => new Float32Array(count * 3)) as [
    Float32Array,
    Float32Array,
    Float32Array,
  ];
  const traits = new Float32Array(count * 3);
  const mixed = new Color();
  for (let i = 0; i < count; i++) {
    const [p, q] = [i * 3, i * 4];
    at.set([position[p]! / MM_PER_M, position[p + 2]! / MM_PER_M, -position[p + 1]! / MM_PER_M], p);
    way.set([normal[q]! / INT8, normal[q + 2]! / INT8, -normal[q + 1]! / INT8], p);
    mixed.setRGB(color[q]! / UINT8, color[q + 1]! / UINT8, color[q + 2]! / UINT8, SRGBColorSpace);
    mixed.toArray(tint, p);
    traits[p + 1] = color[q + 3]! / UINT8;
    traits[p + 2] = normal[q + 3]! / INT8;
  }
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(at, 3))
    .setAttribute('normal', new BufferAttribute(way, 3))
    .setAttribute('color', new BufferAttribute(tint, 3))
    .setAttribute('traits', new BufferAttribute(traits, 3))
    .setIndex(new BufferAttribute(index, 1));
}
