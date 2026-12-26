import { hasSidewalk, walkwayM } from '../../src/world/roadTraits';
import type { Wall } from './colliders';
import { contour } from './contour';
import { clipRing, distance, lerpPoint, rectOf } from './geometry';
import { edgeLength } from './junctions';
import type { Point, Rect } from './project';
import { beside, frameAlong, offsetLine, sliceLine } from './roadLine';
import type { RoadEdge } from './roads';
import { type FlatArea, flatArea, isInAny } from './water';
import { type Obstacles, WaterField } from './waterField';

const SAMPLE_M = 1;
/** Lantai jembatan menumpu ke daratan sejauh ini. */
const LANDING_M = 1.4;
/** Tepi lantai di luar aspal kalau jalannya tidak bertrotoar. */
const BARE_EDGE_M = 0.6;
const BORDER_M = 0.02;
/** Rumah pengisi tidak berdiri di bibir tanggul. */
const BANK_M = 1;
const NOTHING: Obstacles = { graph: { nodes: new Map(), edges: [] }, solids: [] };

/** Lantai satu jembatan di atas air. */
export interface Deck {
  edge: RoadEdge;
  /** Sumbunya, hanya bagian yang melintasi air. */
  line: Point[];
  halfM: number;
  area: FlatArea;
}

export interface River {
  water: FlatArea[];
  /** Air beserta bibir tanggulnya. */
  banked: FlatArea[];
  decks: Deck[];
  field: WaterField | null;
}

function deckOf(edge: RoadEdge, water: readonly FlatArea[]): Deck | null {
  const halfM = edge.width / 2 + (hasSidewalk(edge.cls) ? walkwayM(edge.name) : BARE_EDGE_M);
  const length = edgeLength(edge);
  let [from, to] = [Infinity, -Infinity];
  for (let along = 0; along <= length; along += SAMPLE_M) {
    const frame = frameAlong(edge.points, along);
    if (![-halfM, 0, halfM].some((left) => isInAny(beside(frame, 0, left), water))) continue;
    from = Math.min(from, along);
    to = Math.max(to, along);
  }
  const line = sliceLine(edge.points, Math.max(0, from - LANDING_M), Math.min(length, to + LANDING_M));
  if (line.length < 2) return null;
  const ring = [...offsetLine(line, -halfM), ...offsetLine(line, halfM).reverse()];
  return { edge, line, halfM, area: flatArea(ring) };
}

/** Merapikan sungai dari OSM: jalan biasa dan gedung selalu di darat, jembatan tetap di atas air. */
export function carveRiver(raw: readonly FlatArea[], zone: Rect, obstacles: Obstacles): River {
  if (raw.length === 0) return { water: [], banked: [], decks: [], field: null };
  const field = new WaterField(raw, zone, obstacles);
  const within = (marginM: number) =>
    contour(field.rect, (x, y) => field.at(x, y) + marginM).flatMap((rings) => {
      const [outer, ...holes] = rings.map((ring) => clipRing(ring, zone));
      if (!outer || outer.length < 3) return [];
      return [{ ...flatArea(outer), rings: [outer, ...holes.filter((hole) => hole.length > 2)] }];
    });
  const water = within(0);
  const decks = obstacles.graph.edges.flatMap((edge) => (edge.bridge && deckOf(edge, water)) || []);
  return { water, banked: within(BANK_M), decks, field };
}

const isOnSide = ([x, y]: Point, { minX, minY, maxX, maxY }: Rect) =>
  Math.min(Math.abs(x - minX), Math.abs(x - maxX), Math.abs(y - minY), Math.abs(y - maxY)) < BORDER_M;

/** Tepi sungai, airnya di kiri. Garis potong di batas petak bukan tepi. */
export const shoresOf = ({ water }: Pick<River, 'water'>, zone: Rect): Wall[] =>
  water.flatMap(({ rings }) =>
    rings.flatMap((ring) =>
      ring.flatMap((a, i): Wall[] => {
        const b = ring[(i + 1) % ring.length]!;
        const isBorder = isOnSide(a, zone) && isOnSide(b, zone) && isOnSide(lerpPoint(a, b, 0.5), zone);
        return isBorder || distance(a, b) < 1e-3 ? [] : [[a, b]];
      }),
    ),
  );

/** Taman tidak menjorok ke sungai. */
export function carveParks(parks: readonly FlatArea[], { field }: River, zone: Rect): FlatArea[] {
  if (!field) return [...parks];
  return parks.flatMap((park) => {
    const own = new WaterField([park], zone, NOTHING);
    if (!own.touches(field)) return [park];
    const land = contour(own.rect, (x, y) => Math.min(own.at(x, y), -field.at(x, y)));
    return land.map((rings) => ({ ...park, rings, rect: rectOf(rings[0]!) }));
  });
}
