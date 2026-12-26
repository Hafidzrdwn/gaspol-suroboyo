import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
} from 'three';
import type { MipLevel } from './mipChain';
import type { TreeMesh } from './treeMesh';

const ANISOTROPY = 4;

/** Lembar gambar daun beserta versi kecilnya yang sudah dihitung. */
export function textureOf(levels: MipLevel[]): DataTexture {
  const [base] = levels as [MipLevel];
  const texture = new DataTexture(base.data, base.width, base.height);
  texture.mipmaps = levels;
  texture.generateMipmaps = false;
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = ANISOTROPY;
  texture.needsUpdate = true;
  return texture;
}

export const geometryOf = ({ position, normal, uv, color, traits, index }: TreeMesh) =>
  new BufferGeometry()
    .setAttribute('position', new BufferAttribute(position, 3))
    .setAttribute('normal', new BufferAttribute(normal, 3))
    .setAttribute('uv', new BufferAttribute(uv, 2))
    .setAttribute('color', new BufferAttribute(color, 3))
    .setAttribute('traits', new BufferAttribute(traits, 2))
    .setIndex(new BufferAttribute(index, 1));
