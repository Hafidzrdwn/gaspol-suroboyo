import { paintSurfaces } from './surfacePixels';

const result = paintSurfaces();
postMessage(result, { transfer: [result.pixels.buffer] });
