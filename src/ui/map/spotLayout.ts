import type { Place } from '../../world/places';
import { importanceOf } from './nearby';

export interface DrawnSpot {
  place: Place;
  x: number;
  y: number;
  hasName: boolean;
}

interface Box {
  x: number;
  y: number;
  /** Setengah lebar dan setengah tinggi. */
  w: number;
  h: number;
}

export const SPOT_RADIUS_PX = 11;
export const NAME_BELOW_PX = 21;
/** Skala peta terkecil tempat ikon dan namanya muncul, menurut pentingnya. */
const ICON_FROM_SCALE = [0, 0, 0.5, 1.1];
const NAME_FROM_SCALE = [0, 0.22, 0.8, 1.6];
const EDGE_PX = 30;

const touches = (a: Box, b: Box) => Math.abs(a.x - b.x) < a.w + b.w && Math.abs(a.y - b.y) < a.h + b.h;

/** Menaruh ikon dan nama tanpa bertumpuk. Yang penting mendapat tempat lebih dulu. */
export class SpotLayout {
  readonly spots: DrawnSpot[] = [];
  private readonly boxes: Box[] = [];

  /** `reserved` adalah tempat nama tujuan terpilih, yang selalu tampil. */
  constructor(
    reserved: Box | null,
    places: readonly Place[],
    scale: number,
    screen: { width: number; height: number },
    toScreen: (at: Place) => readonly [number, number],
    widthOf: (name: string) => number,
  ) {
    if (reserved) this.boxes.push(reserved);
    for (const place of places) {
      const importance = importanceOf(place);
      if (scale < ICON_FROM_SCALE[importance]!) continue;
      const [x, y] = toScreen(place);
      if (x < -EDGE_PX || y < -EDGE_PX || x > screen.width + EDGE_PX || y > screen.height + EDGE_PX) continue;
      if (!this.claim({ x, y, w: SPOT_RADIUS_PX + 1, h: SPOT_RADIUS_PX + 1 })) continue;
      const name = { x, y: y + NAME_BELOW_PX, w: widthOf(place.short) / 2 + 3, h: 8 };
      this.spots.push({ place, x, y, hasName: scale >= NAME_FROM_SCALE[importance]! && this.claim(name) });
    }
  }

  /** Benar kalau tempatnya masih kosong, dan langsung dipakai. */
  claim(box: Box): boolean {
    if (this.boxes.some((other) => touches(box, other))) return false;
    this.boxes.push(box);
    return true;
  }
}

/** Tempat di bawah ketukan, atau `null`. */
export function spotAt(spots: readonly DrawnSpot[], x: number, y: number): Place | null {
  const reach = 26;
  let [best, bestPx]: [Place | null, number] = [null, reach];
  for (const spot of spots) {
    const away = Math.hypot(spot.x - x, spot.y - y);
    if (away < bestPx) [best, bestPx] = [spot.place, away];
  }
  return best;
}
