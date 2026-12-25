import type { CityMap } from '../world/mapLoader';
import { notice } from './guide';

const WARN_WITHIN_M = 40;
/** Peringatan muncul lagi hanya setelah pemain menjauh sejauh ini. */
const FORGET_BEYOND_M = 80;

/** Memberi tahu pemain yang melaju ke pagar batas peta. */
export function watchBorder({ manifests }: CityMap): (at: { x: number; y: number; yaw: number }) => void {
  const bounds = manifests.map((manifest) => manifest.bounds);
  const [west, south] = [Math.min(...bounds.map((b) => b.minX)), Math.min(...bounds.map((b) => b.minY))];
  const [east, north] = [Math.max(...bounds.map((b) => b.maxX)), Math.max(...bounds.map((b) => b.maxY))];
  let isWarned = false;
  return ({ x, y, yaw }) => {
    const gap = Math.min(x - west, east - x, y - south, north - y);
    if (gap > FORGET_BEYOND_M) isWarned = false;
    if (isWarned || gap > WARN_WITHIN_M) return;
    const [ahead, up] = [x + Math.cos(yaw) * WARN_WITHIN_M, y + Math.sin(yaw) * WARN_WITHIN_M];
    if (Math.min(ahead - west, east - ahead, up - south, north - up) > 0) return;
    isWarned = true;
    notice.value = 'Batas peta di depan. Putar balik';
  };
}
