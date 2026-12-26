import type { Building } from './buildings';
import { distance, distanceToSegment, inRect, insideRings, rectOf } from './geometry';
import type { RoadIndex } from './junctions';
import type { Point, Rect } from './project';
import { SpatialIndex } from './spatialIndex';
import { type FlatArea, isInAny } from './water';

const ROAD_SEARCH_M = 8;

export interface OpenLand {
  zone: Rect;
  roads: RoadIndex;
  buildings: readonly Building[];
  water: readonly FlatArea[];
  /** Tanggul dan pilar viaduk kereta. */
  mounds: readonly FlatArea[];
}

/** Jarak minimal ke dinding dan ke tepi aspal, dalam meter. */
export type FreeSpot = (p: Point, wallGap: number, roadGap: number) => boolean;

/** Mencatat letak benda yang sudah dipasang, supaya yang berikutnya tidak menimpanya. */
export class Spacing {
  private readonly placed = new SpatialIndex<{ at: Point; radius: number }>();

  isApart(p: Point, gap: number): boolean {
    return ![...this.placed.near(rectOf([p], gap))].some(({ at, radius }) => distance(p, at) < gap + radius);
  }

  /** `radius` ruang tambahan di sekeliling benda besar. */
  add(p: Point, radius = 0): void {
    this.placed.add(rectOf([p], radius), { at: p, radius });
  }
}

/** Satu-satunya pemeriksaan letak untuk semua benda yang dipasang otomatis. */
export function freeSpotCheck({ zone, roads, buildings, water, mounds }: OpenLand): FreeSpot {
  const index = new SpatialIndex<Building>();
  for (const building of buildings) index.add(rectOf(building.rings[0]!), building);
  const solid = [...water, ...mounds];
  return (p, wallGap, roadGap) => {
    if (!inRect(p, zone) || roads.clearance(p, ROAD_SEARCH_M) < roadGap || isInAny(p, solid)) return false;
    for (const { rings } of index.near(rectOf([p], wallGap))) {
      if (insideRings(p, rings)) return false;
      const ring = rings[0]!;
      if (ring.some((a, i) => distanceToSegment(p, a, ring[(i + 1) % ring.length]!) < wallGap)) return false;
    }
    return true;
  };
}
