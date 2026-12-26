import { HalfFloatType, SRGBColorSpace, WebGLRenderTarget } from 'three';

/**
 * Gambar tempat dunia digambar sekali lagi, misalnya untuk spion dan pantulan air. Shader kota lama
 * disusunnya, dan three menyusun ulang semuanya untuk gambar yang warnanya belum siap tampil. Penanda XR
 * adalah satu-satunya cara memintanya memakai shader kanvas, jadi isinya sudah berwarna layar kecuali `isHdr`.
 */
export function createWorldTarget(width: number, height: number, isHdr: boolean): WebGLRenderTarget {
  if (isHdr) return new WebGLRenderTarget(width, height, { type: HalfFloatType });
  const target = new WebGLRenderTarget(width, height, {
    colorSpace: SRGBColorSpace,
    internalFormat: 'RGBA8',
  });
  return Object.assign(target, { isXRRenderTarget: true });
}
