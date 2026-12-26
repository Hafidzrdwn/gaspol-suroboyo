import { type Field, noiseField } from './noise';
import type { Pattern } from './surfacePatterns';

/** Petak tiap lapis noise, dari gumpalan besar ke serat halus. Beratnya turun separuh tiap lapis. */
const PUFFS = [6, 13, 27, 55, 111] as const;
const WISPS = [21, 43, 90, 180] as const;

/** Noise bertumpuk yang dilipat supaya tepinya menggembung seperti kapas. */
function billows(cells: readonly number[], seed: number): Field {
  const layers = cells.map((count, n) => noiseField(count, seed + n));
  const total = layers.reduce((sum, _, n) => sum + 0.55 ** n, 0);
  return layers[0]!.map((_, i) => {
    let sum = 0;
    for (const [n, layer] of layers.entries()) {
      const value = layer[i]!;
      sum += 0.55 ** n * (n === 0 ? value : 1 - Math.abs(2 * value - 1));
    }
    return sum / total;
  });
}

/** `tone` tebal awan dan `paint` serat halus yang menggerogoti tepinya. */
export function clouds(): Pattern {
  const tone = billows(PUFFS, 41);
  return { tone, height: tone, paint: billows(WISPS, 47) };
}
