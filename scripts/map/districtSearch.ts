import { FLOOR_M } from '../../src/world/facades';
import type { Building } from './buildings';
import { DISTRICTS, type District, districtOf } from './districts';
import { hash01, lerpPoint } from './geometry';
import type { RoadIndex } from './junctions';

const SEARCH_M = 34;
const HOUSE_MAX_M2 = 1400;

/** Kawasan jalan terdekat yang dihadapi salah satu dinding gedung. */
export function districtFacing({ rings, height }: Building, roads: RoadIndex): District | undefined {
  const ring = rings[0]!;
  for (const [i, a] of ring.entries()) {
    const middle = lerpPoint(a, ring[(i + 1) % ring.length]!, 0.5);
    const found = roads.nearest(middle, SEARCH_M, ({ name }) => districtOf(name) !== undefined);
    const district = found && districtOf(found.edge.name);
    if (!district) continue;
    const { reachM, maxFloors } = DISTRICTS[district];
    const isNear = roads.nearest(middle, reachM, (edge) => edge === found.edge) !== null;
    if (isNear && height <= (maxFloors + 0.5) * FLOOR_M) return district;
  }
  return undefined;
}

/** Rumah kantor di depan Balai Kota hanya satu atau dua lantai. Tinggi dari tag OSM tidak diubah. */
export function withGardenHeight(building: Building, roads: RoadIndex): Building {
  if (!building.isGuessed || building.area > HOUSE_MAX_M2) return building;
  if (districtFacing(building, roads) !== 'garden') return building;
  return { ...building, height: FLOOR_M * (hash01(building.seed, 14) < 0.6 ? 1.3 : 2) };
}
