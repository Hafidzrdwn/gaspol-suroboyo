import type { Place } from '../../world/places';

export interface Nearby {
  /** Di dalam peta kecil, yang penting lebih dulu. */
  near: Place[];
  /** Landmark di luar peta kecil, ditunjukkan di tepinya. */
  far: Place[];
}

const FAR_REACH_M = 2500;
const MAX_FAR = 3;

/** SPBU dan bengkel dibutuhkan saat berkendara, jadi setara landmark. */
export const importanceOf = ({ kind, rank }: Place): number =>
  kind === 'fuel' || kind === 'repair' ? 1 : rank;

interface Room {
  radiusM: number;
  /** Jarak terdekat antar ikon supaya tidak bertumpuk. */
  gapM: number;
  max: number;
}

export function pickNearby(
  places: readonly Place[],
  { x, y }: { x: number; y: number },
  { radiusM, gapM, max }: Room,
): Nearby {
  const away = (place: Place) => Math.hypot(place.x - x, place.y - y);
  const inside = places.filter((place) => away(place) < radiusM);
  inside.sort((a, b) => importanceOf(a) - importanceOf(b) || away(a) - away(b));
  const near: Place[] = [];
  for (const place of inside)
    if (near.length < max && near.every((other) => Math.hypot(other.x - place.x, other.y - place.y) > gapM))
      near.push(place);
  const far = places
    .filter((place) => place.isLandmark && away(place) >= radiusM && away(place) < FAR_REACH_M)
    .sort((a, b) => away(a) - away(b))
    .slice(0, MAX_FAR);
  return { near, far };
}
