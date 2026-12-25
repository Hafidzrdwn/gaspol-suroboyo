import { hash, noiseField, SIZE } from './noise';
import type { Pattern } from './surfacePatterns';

/** Mengisi pola dari letak piksel. Baris pertama adalah sisi bawah dinding. */
function drawn(at: (x: number, y: number, i: number) => readonly [tone: number, height: number]): Pattern {
  const tone = new Float32Array(SIZE * SIZE);
  const height = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < tone.length; i++)
    [tone[i], height[i]] = at(i % SIZE, (i / SIZE) | 0, i) as [number, number];
  return { tone, height };
}

/** Plester bercat: belang tipis, bintik, dan bekas kuas. */
export function plaster(): Pattern {
  const [blotch, grain, brush] = [noiseField(7, 31), noiseField(190, 32), noiseField(90, 33, 14)];
  return drawn((_x, _y, i) => {
    const pit = grain[i]! < 0.06 ? -0.12 : 0;
    const tone = 0.5 + 0.12 * (blotch[i]! - 0.5) + 0.07 * (grain[i]! - 0.5) + 0.06 * (brush[i]! - 0.5) + pit;
    return [tone, 0.6 * grain[i]! + 0.4 * brush[i]!];
  });
}

const TILES = 8;

/** Genteng 25 cm yang bertumpuk: melengkung ke samping, dan bibirnya membayangi baris di bawahnya. */
export function rooftile(): Pattern {
  const unit = SIZE / TILES;
  const grain = noiseField(150, 34);
  return drawn((x, y, i) => {
    const row = Math.floor(y / unit);
    const shifted = (x + (row % 2) * (unit / 2)) % SIZE;
    const across = (shifted % unit) / unit;
    const up = (y % unit) / unit;
    const arch = Math.sin(Math.PI * across);
    const underLip = Math.max(0, (up - 0.8) * 5);
    const seam = across < 0.05 || across > 0.95 ? 0.14 : 0;
    const own = 0.2 * (hash(Math.floor(shifted / unit), row, 35) - 0.5);
    const tone = 0.42 + 0.16 * arch + own + 0.1 * (grain[i]! - 0.5) - 0.3 * underLip - seam;
    return [tone, 0.7 * arch + 0.6 * (1 - up)];
  });
}

const WAVES = 26;

/** Seng bergelombang. `paint` rendah di tempat yang mudah berkarat. */
export function metal(): Pattern {
  const [wear, grain] = [noiseField(14, 36, 5), noiseField(120, 37)];
  const pattern = drawn((x, _y, i) => {
    const wave = 0.5 + 0.5 * Math.sin((x / SIZE) * WAVES * 2 * Math.PI);
    return [0.42 + 0.16 * wave + 0.08 * (grain[i]! - 0.5), wave];
  });
  return { ...pattern, paint: wear.map((value) => 1 - value) };
}
