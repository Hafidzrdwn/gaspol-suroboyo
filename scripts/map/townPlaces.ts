import type { PlaceRank, TownKind } from '../../src/world/places';
import type { AreaInput } from './assembleArea';
import type { Building } from './buildings';
import { distance, distanceToSegment, inRect, insideRings, lerpPoint, rectOf, signedArea } from './geometry';
import { centerOf, elementId, type OsmElement, ringsOf } from './osm';
import { kindOf } from './placeKinds';
import { fixFor, isHidden, type NameFix, shortNameOf, twinKey } from './placeNames';
import { type Point, projectBounds } from './project';
import type { World } from './readWorld';
import type { RoadEdge } from './roads';
import { SpatialIndex } from './spatialIndex';

export interface PlaceDraft {
  id: string;
  name: string;
  short: string;
  also: string[];
  kind: TownKind;
  isLandmark: boolean;
  rank: PlaceRank;
  at: Point;
  ring: Point[] | null;
  topM: number;
  door: Point;
  road: string;
}

const TALL_M = 45;
/** Luas tapak yang membuat sebuah tempat dikenal orang sekitarnya, per jenis. */
const KNOWN_FROM_M2: Partial<Record<TownKind, number>> = {
  mall: 0,
  monument: 0,
  museum: 0,
  market: 0,
  cemetery: 0,
  hotel: 250,
  temple: 300,
  mosque: 700,
  church: 700,
  health: 900,
  office: 900,
  government: 900,
  shop: 900,
  school: 2500,
  park: 2500,
};
const BIG_MALL_M2 = 4000;
const TWIN_M = 120;
const DOOR_SEARCH_M = 130;
/** Jalan di alamatnya boleh lebih jauh, misalnya mal yang berdiri di belakang ruko. */
const OWN_STREET_SEARCH_M = 260;
/** Pintu masuk biasanya di jalan yang lebih besar, walau gang di sampingnya lebih dekat. */
const DOOR_BONUS_M: Partial<Record<RoadEdge['cls'], number>> = {
  trunk: 45,
  primary: 45,
  secondary: 40,
  tertiary: 25,
  service: -60,
  living_street: -10,
};
const OWN_STREET_BONUS_M = 200;

function rankOf(kind: TownKind, area: number, topM: number): PlaceRank {
  if (kind === 'station') return 1;
  if (area > 0 && topM >= TALL_M) return 1;
  if (kind === 'mall' && area >= BIG_MALL_M2) return 1;
  return area >= (KNOWN_FROM_M2[kind] ?? Number.POSITIVE_INFINITY) ? 2 : 3;
}

function doorOf(
  corners: readonly Point[],
  street: string,
  { roads }: World,
): Pick<PlaceDraft, 'door' | 'road'> {
  let [best, door, road]: [number, Point, string] = [Number.POSITIVE_INFINITY, corners[0]!, ''];
  for (const { a, b, edge } of roads.near(corners, OWN_STREET_SEARCH_M)) {
    if (!edge.name) continue;
    const isOwn = edge.name === street;
    const reach = isOwn ? OWN_STREET_SEARCH_M : DOOR_SEARCH_M;
    const bonus = (DOOR_BONUS_M[edge.cls] ?? 0) + (isOwn ? OWN_STREET_BONUS_M : 0);
    for (const corner of corners) {
      const away = distanceToSegment(corner, a, b);
      if (away > reach || away - bonus >= best) continue;
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const along = ((corner[0] - a[0]) * dx + (corner[1] - a[1]) * dy) / (dx * dx + dy * dy || 1);
      [best, door, road] = [away - bonus, lerpPoint(a, b, Math.min(1, Math.max(0, along))), edge.name];
    }
  }
  return { door, road };
}

interface Source {
  id: string;
  name: string;
  kind: TownKind;
  isLandmark: boolean;
  at: Point;
  ring: Point[] | null;
  tags: Record<string, string>;
  fix: NameFix | undefined;
}

function toDraft(
  { id, name, kind, isLandmark, at, ring, tags, fix }: Source,
  world: World,
  roofAt: RoofFinder,
): PlaceDraft {
  const area = ring ? Math.abs(signedArea(ring)) : 0;
  const topM = fix?.topM ?? roofAt(id, at);
  const shown = fix?.name ?? name;
  const others = [...(fix?.also ?? []), tags.alt_name, tags.old_name, tags['name:id'], tags.brand];
  const also = others.flatMap((other) => other?.split(';') ?? []).filter((other) => other !== shown);
  return {
    id,
    name: shown,
    short: fix?.short ?? shortNameOf(shown),
    also: [...new Set(also)],
    kind,
    isLandmark,
    rank: isLandmark ? 1 : (fix?.rank ?? rankOf(kind, area, topM)),
    at,
    ring,
    topM,
    ...doorOf(ring ?? [at], fix?.road ?? tags['addr:street'] ?? '', world),
  };
}

type RoofFinder = (id: string, at: Point) => number;

function roofFinder(buildings: readonly Building[]): RoofFinder {
  const byId = new Map(buildings.map(({ id, height }) => [id, height]));
  const index = new SpatialIndex<Building>();
  for (const building of buildings) index.add(rectOf(building.rings[0]!), building);
  return (id, at) => {
    const own = byId.get(id);
    if (own !== undefined) return own;
    return [...index.near(rectOf([at]))].find(({ rings }) => insideRings(at, rings))?.height ?? 0;
  };
}

/** Tempat yang sama sering dipetakan dua kali: tapaknya dan titik di dalamnya. */
function isTwin(a: PlaceDraft, b: PlaceDraft): boolean {
  if (a.kind !== b.kind && !a.isLandmark) return false;
  if (distance(a.at, b.at) > TWIN_M && !(a.ring && insideRings(b.at, [a.ring]))) return false;
  const names = [a.name, ...a.also].map(twinKey);
  const key = twinKey(b.name);
  if (key.length < 2) return false;
  return names.some(
    (own) => own.length > 1 && (key.startsWith(own) || (!a.isLandmark && own.startsWith(key))),
  );
}

function mergeTwins(drafts: readonly PlaceDraft[]): PlaceDraft[] {
  const size = ({ ring }: PlaceDraft) => (ring ? Math.abs(signedArea(ring)) : 0);
  const kept: PlaceDraft[] = [];
  for (const draft of [...drafts].sort((a, b) => a.rank - b.rank || size(b) - size(a))) {
    const twin = kept.find((other) => isTwin(other, draft));
    if (!twin) kept.push(draft);
    else twin.also = [...new Set([...twin.also, draft.name, ...draft.also])].filter((n) => n !== twin.name);
  }
  return kept;
}

const largest = (rings: Point[][]) =>
  rings.sort((a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a)))[0] ?? null;

function sourceOf(element: OsmElement): Source[] {
  const { tags = {} } = element;
  const name = tags.name?.trim();
  if (!name || isHidden(name)) return [];
  const fix = fixFor(name);
  const kind = fix?.kind ?? kindOf(name, tags);
  if (!kind) return [];
  const ring = largest(ringsOf(element).outer);
  const at = centerOf(element);
  return [{ id: elementId(element), name, kind, isLandmark: false, at, ring, tags, fix }];
}

/** Semua tempat bernama di dalam petak, tanpa kembaran. */
export function townPlaces({ area, data, shopData }: AreaInput, world: World): PlaceDraft[] {
  const bounds = projectBounds(area.bounds);
  const { found, elementIds } = world.landmarks;
  const roofAt = roofFinder(world.buildings);
  const elements = new Map(
    [...data.elements, ...(shopData?.elements ?? [])].map((element) => [elementId(element), element]),
  );
  for (const id of elementIds) elements.delete(id);
  const famous = found.map(({ id, name, x, y, outlines }): Source => {
    const ring = largest(outlines.map((ring) => ring.map(([px, py]): Point => [px, py])));
    const fix = fixFor(id);
    const kind = fix?.kind ?? 'landmark';
    return { id, name, kind, isLandmark: true, at: [x, y], ring, tags: {}, fix };
  });
  const sources = [...famous, ...[...elements.values()].flatMap(sourceOf)];
  return mergeTwins(
    sources.filter(({ at }) => inRect(at, bounds)).map((source) => toDraft(source, world, roofAt)),
  );
}
