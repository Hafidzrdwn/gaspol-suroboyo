import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import type { SurfacePixels } from './surfacePixels';

const ANISOTROPY = { phone: 4, laptop: 8 } as const;

/** Abu-abu rata yang dipakai selama tekstur asli belum jadi. */
export const createBlankSurfaces = () => new DataArrayTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1);

function paintInWorker(): Promise<SurfacePixels> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./surfaceWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<SurfacePixels>) => {
      worker.terminate();
      resolve(data);
    };
    worker.onerror = reject;
  });
}

async function paint(): Promise<SurfacePixels> {
  try {
    return await paintInWorker();
  } catch {
    return (await import('./surfacePixels')).paintSurfaces();
  }
}

/** Tekstur aspal, beton, paving, ubin, kerb, dan retak dalam satu tumpukan. */
export async function createSurfaces(): Promise<{ texture: DataArrayTexture; tookMs: number }> {
  const { pixels, size, layers, tookMs } = await paint();
  const texture = new DataArrayTexture(pixels, size, size, layers);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = matchMedia('(pointer: coarse)').matches ? ANISOTROPY.phone : ANISOTROPY.laptop;
  texture.needsUpdate = true;
  return { texture, tookMs };
}
