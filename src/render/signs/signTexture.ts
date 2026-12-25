import {
  DataTexture,
  ImageBitmapLoader,
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
  Texture,
} from 'three';

/** HP memakai lembar lebih kecil supaya unduhan dan memori GPU tetap ringan. */
const ANISOTROPY = { phone: 4, laptop: 8 } as const;

/** Krem polos selama gambarnya belum terunduh. */
export function createBlankSigns(): Texture {
  const blank = new DataTexture(new Uint8Array([214, 205, 188, 255]), 1, 1);
  blank.colorSpace = SRGBColorSpace;
  blank.needsUpdate = true;
  return blank;
}

/** Lembar gambar buatan `npm run signs:build`. Dibuka di luar utas utama supaya tidak menyendat. */
export async function loadSignSheet(): Promise<Texture> {
  const device = matchMedia('(pointer: coarse)').matches ? 'phone' : 'laptop';
  const loader = new ImageBitmapLoader().setOptions({ premultiplyAlpha: 'none' });
  const texture = new Texture(await loader.loadAsync(`/signs/${device}.webp`));
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = ANISOTROPY[device];
  texture.needsUpdate = true;
  return texture;
}
