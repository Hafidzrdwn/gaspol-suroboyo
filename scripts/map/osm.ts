import { type Point, project } from './project';

interface LatLon {
  lat: number;
  lon: number;
}

export interface OsmNode extends LatLon {
  type: 'node';
  id: number;
  tags?: Record<string, string>;
}

export interface OsmWay {
  type: 'way';
  id: number;
  nodes: number[];
  geometry: LatLon[];
  tags?: Record<string, string>;
}

export interface OsmRelation {
  type: 'relation';
  id: number;
  members: Array<{ type: string; ref: number; role: string; geometry?: LatLon[] }>;
  tags?: Record<string, string>;
}

export type OsmElement = OsmNode | OsmWay | OsmRelation;

export interface OsmData {
  elements: OsmElement[];
}

export const elementId = (element: OsmElement) => `${element.type}/${element.id}`;
export const toPoints = (geometry: readonly LatLon[]): Point[] => geometry.map((p) => project(p.lat, p.lon));

const samePoint = (a: Point | undefined, b: Point | undefined) =>
  a !== undefined && b !== undefined && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;

/** Menyambung potongan garis multipolygon menjadi cincin tertutup tanpa titik penutup ganda. */
function joinRings(pieces: Point[][]): Point[][] {
  const open = pieces.filter((piece) => piece.length > 1);
  const rings: Point[][] = [];
  while (open.length > 0) {
    let ring = open.pop() as Point[];
    while (!samePoint(ring[0], ring.at(-1))) {
      const end = ring.at(-1);
      const next = open.findIndex((piece) => samePoint(piece[0], end) || samePoint(piece.at(-1), end));
      if (next < 0) break;
      const [piece] = open.splice(next, 1) as [Point[]];
      ring = ring.concat(samePoint(piece[0], end) ? piece.slice(1) : piece.reverse().slice(1));
    }
    if (samePoint(ring[0], ring.at(-1))) ring.pop();
    if (ring.length > 2) rings.push(ring);
  }
  return rings;
}

/** Cincin luar dan cincin lubang dari way tertutup atau relasi multipolygon. */
export function ringsOf(element: OsmElement): { outer: Point[][]; inner: Point[][] } {
  if (element.type === 'node') return { outer: [], inner: [] };
  if (element.type === 'way') return { outer: joinRings([toPoints(element.geometry)]), inner: [] };
  const pick = (inner: boolean) =>
    joinRings(
      element.members
        .filter((member) => member.geometry && (member.role === 'inner') === inner)
        .map((member) => toPoints(member.geometry ?? [])),
    );
  return { outer: pick(false), inner: pick(true) };
}

export function centerOf(element: OsmElement): Point {
  if (element.type === 'node') return project(element.lat, element.lon);
  const points = element.type === 'way' ? toPoints(element.geometry) : ringsOf(element).outer.flat();
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}
