import type { RoadClass } from '../../src/world/mapFormat';
import { GANG_STYLE, MAX_TONE } from '../../src/world/roadTraits';
import { hash01 } from './geometry';
import type { Junction } from './junctions';
import { TINT } from './palette';
import type { RoadEdge } from './roads';

export type RoadSurface = 'asphalt' | 'concrete' | 'paving';

const SURFACES: Record<string, RoadSurface> = {
  concrete: 'concrete',
  'concrete:plates': 'concrete',
  'concrete:lanes': 'concrete',
  paving_stones: 'paving',
  Paving: 'paving',
  sett: 'paving',
};
export const SURFACE_TINT: Record<RoadSurface, number> = {
  asphalt: TINT.asphalt,
  concrete: TINT.concrete,
  paving: TINT.paving,
};
const CLASS_RANK: Record<RoadClass, number> = {
  service: 2,
  living_street: 2,
  residential: 3,
  unclassified: 3,
  tertiary: 4,
  secondary: 5,
  primary: 6,
  trunk: 7,
  motorway: 7,
};
const STRAIGHT_ON_COS = Math.cos((30 * Math.PI) / 180);

/** Gang kampung tanpa tag hampir selalu berpaving, sesuai tetangganya yang bertag. */
export const readSurface = (tag: string | undefined, cls: RoadClass): RoadSurface =>
  SURFACES[tag ?? ''] ?? (!tag && cls === 'living_street' ? 'paving' : 'asphalt');

/** Urutan tumpuk di persimpangan. Yang lebih besar digambar di atas. */
export function rankOf({ surface, cls }: Pick<RoadEdge, 'surface' | 'cls'>): number {
  if (surface === 'asphalt') return CLASS_RANK[cls];
  return surface === 'concrete' ? 1.5 : 1;
}

/** Kampung Maspati mengecat pavingnya warna-warni. Gang Bubutan memakai paving gelap berpita. */
function gangStyle(name: string): number {
  if (name.startsWith('Jalan Maspati')) return GANG_STYLE.painted;
  return /Bubutan (I|V)+$/.test(name) ? GANG_STYLE.laced : GANG_STYLE.plain;
}

/** Jalan yang sama selalu berona sama, walau terpotong jadi banyak ruas. */
export function toneOf({ name, wayId, surface }: RoadEdge): number {
  if (surface === 'paving') return gangStyle(name);
  const seed = name ? [...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 1e9, 7) : wayId;
  return Math.round(hash01(seed, 21) * MAX_TONE);
}

const headingFrom = ({ from, points }: RoadEdge, node: number) => {
  const [a, b] = from === node ? [points[0]!, points[1]!] : [points.at(-1)!, points.at(-2)!];
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
};

/** Benar kalau `other` meneruskan `edge` hampir lurus lewat simpul `node`. */
export const goesOnInto = (edge: RoadEdge, other: RoadEdge, node: number) =>
  Math.cos(headingFrom(other, node) - headingFrom(edge, node)) < -STRAIGHT_ON_COS;

/** Benar kalau di simpul ini jalan tertindih jalan lain yang setara, jadi cirinya perlu memudar. */
export function fadesAt(edge: RoadEdge, node: number, { edges }: Junction): boolean {
  return edges.some((other) => {
    if (other === edge || rankOf(other) < rankOf(edge)) return false;
    return !(goesOnInto(edge, other, node) && toneOf(other) === toneOf(edge) && other.lanes === edge.lanes);
  });
}
