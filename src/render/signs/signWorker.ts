import { paintSigns, sheetSize } from './paintSigns';

export interface SignRequest {
  scale: number;
  streets: readonly string[];
}

addEventListener('message', ({ data: { scale, streets } }: MessageEvent<SignRequest>) => {
  const { width, height } = sheetSize(scale);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas 2D tidak tersedia di worker');
  paintSigns(ctx, scale, streets);
  const image = canvas.transferToImageBitmap();
  postMessage(image, { transfer: [image] });
});
