import { clamp } from '../../sim/math';
import type { CityDrawing } from './cityDrawing';

const SCALE = { min: 0.12, max: 4, fitted: 1.5 } as const;
const FIT_MARGIN = 0.8;

/** Bagian peta yang sedang terlihat: titik tengah dalam meter, dan piksel layar per meter. */
export class MapView {
  x = 0;
  y = 0;
  scale = 0.6;
  private readonly bounds: CityDrawing['bounds'];
  private readonly onChange: () => void;

  constructor(bounds: CityDrawing['bounds'], onChange: () => void) {
    this.bounds = bounds;
    this.onChange = onChange;
  }

  /** Menggeser lembar peta sejauh piksel layar. */
  pan(right: number, below: number): void {
    const { minX, maxX, minY, maxY } = this.bounds;
    this.x = clamp(this.x - right / this.scale, minX, maxX);
    this.y = clamp(this.y + below / this.scale, minY, maxY);
    this.onChange();
  }

  /** Titik di bawah jari atau kursor (piksel dari tengah kanvas) tetap di tempatnya. */
  zoom(factor: number, right = 0, below = 0): void {
    const next = clamp(this.scale * factor, SCALE.min, SCALE.max);
    const shift = next / this.scale - 1;
    this.scale = next;
    this.pan(-right * shift, -below * shift);
  }

  /** Menampilkan semua titik (x, y berselang-seling) di kanvas seukuran ini. */
  fit(points: ArrayLike<number>, width: number, height: number): void {
    let [left, right, low, high] = [points[0]!, points[0]!, points[1]!, points[1]!];
    for (let i = 2; i < points.length; i += 2) {
      left = Math.min(left, points[i]!);
      right = Math.max(right, points[i]!);
      low = Math.min(low, points[i + 1]!);
      high = Math.max(high, points[i + 1]!);
    }
    this.x = (left + right) / 2;
    this.y = (low + high) / 2;
    const room = Math.min(width / Math.max(1, right - left), height / Math.max(1, high - low));
    this.scale = clamp(room * FIT_MARGIN, SCALE.min, SCALE.fitted);
    this.onChange();
  }
}
