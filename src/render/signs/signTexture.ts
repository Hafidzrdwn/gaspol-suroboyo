import { DataTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, Texture } from 'three';
import { paintSigns, sheetSize } from './paintSigns';
import type { SignRequest } from './signWorker';

/** HP memakai lembar lebih kecil supaya memori GPU tetap ringan. */
const SCALE = { phone: 0.625, laptop: 1 } as const;
const ANISOTROPY = { phone: 4, laptop: 8 } as const;

/** Krem polos selama papannya belum selesai digambar. */
export function createBlankSigns(): Texture {
  const blank = new DataTexture(new Uint8Array([214, 205, 188, 255]), 1, 1);
  blank.colorSpace = SRGBColorSpace;
  blank.needsUpdate = true;
  return blank;
}

function paintInWorker(request: SignRequest): Promise<ImageBitmap> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./signWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<ImageBitmap>) => {
      worker.terminate();
      resolve(data);
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(event);
    };
    worker.postMessage(request);
  });
}

function paintHere({ scale, streets }: SignRequest): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement('canvas'), sheetSize(scale));
  paintSigns(canvas.getContext('2d')!, scale, streets);
  return canvas;
}

/** Safari lama tidak punya kanvas di worker, jadi digambar di utas utama. */
export async function createSigns(streets: readonly string[]): Promise<Texture> {
  const device = matchMedia('(pointer: coarse)').matches ? 'phone' : 'laptop';
  const request = { scale: SCALE[device], streets };
  const image = await paintInWorker(request).catch(() => paintHere(request));
  const texture = new Texture<ImageBitmap | HTMLCanvasElement>(image);
  texture.flipY = false;
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = ANISOTROPY[device];
  texture.needsUpdate = true;
  return texture;
}
