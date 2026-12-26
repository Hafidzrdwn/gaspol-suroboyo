import { walkwayM } from '../../src/world/roadTraits';
import { type District, districtOf } from './districts';
import { distance, hash01 } from './geometry';
import { edgeLength, type RoadIndex } from './junctions';
import { kerbSpot } from './kerbside';
import type { Point } from './project';
import type { PropPlacer } from './propPlacer';
import type { RoadEdge } from './roads';

export const YARD_PIECE_M = 1.6;
/** Bentuk: 0 jeruji putih berpilar gelap, 1 tembok abu berjeruji besi, 2 tembok putih dengan pagar tanaman, 3 jeruji hitam berpilar putih. */
const FORMS: Partial<Record<District, readonly number[]>> = {
  civic: [1, 2, 2],
  garden: [0, 0, 1, 2],
  memorial: [3],
  south: [2, 1, 2, 0],
};
const YARD = { behindM: 0.22, wallM: 2.4, lotPieces: 14, gatePieces: 3, clearOfEndM: 5 } as const;
/** Pelataran Balai Kota terbuka ke jalan, tanpa pagar. */
const PLAZA = { at: [520, -188], radiusM: 42 } as const;

/** Pagar halaman di belakang trotoar, terputus di gerbang tiap persil. `isWalled` tempat yang sudah bertembok sendiri. */
export function addYardWalls(
  edge: RoadEdge,
  roads: RoadIndex,
  placer: PropPlacer,
  isWalled: (p: Point) => boolean,
): void {
  const district = districtOf(edge);
  const forms = district && FORMS[district];
  if (!forms) return;
  const gap = walkwayM(edge.name) + YARD.behindM;
  const pieces = Math.floor((edgeLength(edge) - YARD.clearOfEndM) / YARD_PIECE_M);
  for (const side of [1, -1] as const)
    for (let n = Math.ceil(YARD.clearOfEndM / YARD_PIECE_M); n < pieces; n++) {
      if (n % YARD.lotPieces < YARD.gatePieces) continue;
      const { p, heading } = kerbSpot(edge, n * YARD_PIECE_M, side, gap);
      if (distance(p, [...PLAZA.at]) < PLAZA.radiusM || isWalled(p)) continue;
      if (roads.clearance(p) < gap - 0.15 || !placer.canStand(p, gap - 0.15, YARD.wallM, 'yardWall'))
        continue;
      const lot = Math.floor(n / YARD.lotPieces);
      const form = forms[Math.floor(hash01(edge.wayId + edge.from + side * 7, 300 + lot) * forms.length)]!;
      placer.stand('yardWall', form, p, heading);
    }
}
