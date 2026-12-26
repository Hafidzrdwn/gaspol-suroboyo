import { noiseField } from './noise';
import type { Pattern } from './surfacePatterns';

const CREST = { broad: 9, middle: 19, fine: 41 } as const;
/** Kemiringan disimpan dalam 8 bit, jadi gelombang yang landai ini diperbesar dulu. */
const STEEPER = 7;

/** Riak air. `height` untuk kemiringannya, dan `tone` jaring cahaya yang terkumpul di bawahnya. */
export function ripples(): Pattern {
  const [broad, middle, fine] = [
    noiseField(CREST.broad, 61),
    noiseField(CREST.middle, 62),
    noiseField(CREST.fine, 63),
  ];
  const height = broad.map((value, i) => STEEPER * (value + 0.5 * middle[i]! + 0.22 * fine[i]!));
  // Garis terang muncul di tempat dua lapis noise bertemu di tengah.
  const tone = middle.map((value, i) => {
    const [a, b] = [1 - Math.abs(2 * value - 1), 1 - Math.abs(2 * broad[i]! - 1)];
    return (0.65 * a + 0.35 * b) ** 4;
  });
  return { tone, height };
}
