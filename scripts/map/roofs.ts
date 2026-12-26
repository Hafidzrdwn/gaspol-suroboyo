import type { FacadeKind } from '../../src/world/facades';
import type { Building } from './buildings';
import { type ChunkMeshes, QUAD_INDEX, type Vec3 } from './chunkMeshes';
import type { District } from './districts';
import { distance, distanceToSegment, hash01, insideRings, lerpPoint, rectOf, triangulate } from './geometry';
import { pick, TINT } from './palette';
import type { Point } from './project';
import { addSkirtRoof } from './skirtRoof';

interface Pitch {
  share: number;
  maxAreaM2: number;
  slope: number;
  /** Bagian yang keempat sisinya miring, bukan pelana. */
  hipShare: number;
  tints: readonly number[];
}

/** Tipe yang tidak ada di sini selalu beratap datar. */
const PITCHES: Partial<Record<FacadeKind, Pitch>> = {
  house: { share: 0.95, maxAreaM2: 400, slope: 0.55, hipShare: 0.4, tints: TINT.tiles },
  veranda: { share: 1, maxAreaM2: 700, slope: 0.62, hipShare: 0.55, tints: TINT.tiles },
  mosque: { share: 1, maxAreaM2: 1200, slope: 0.5, hipShare: 1, tints: TINT.orangeTiles },
  oldShop: { share: 0.55, maxAreaM2: 260, slope: 0.5, hipShare: 0.15, tints: TINT.tiles },
  colonial: { share: 0.7, maxAreaM2: 900, slope: 0.6, hipShare: 0.85, tints: TINT.tiles },
  warehouse: { share: 1, maxAreaM2: 6000, slope: 0.22, hipShare: 0, tints: TINT.sheets },
};
const EAVE_M = 0.45;

type Quad = [Point, Point, Point, Point];

export const anchorOf = ({ rings }: Building): Point => {
  const { minX, minY, maxX, maxY } = rectOf(rings[0]!);
  return [(minX + maxX) / 2, (minY + maxY) / 2];
};

export function outward(a: Point, b: Point): Vec3 {
  const length = distance(a, b) || 1;
  return [(b[1] - a[1]) / length, -(b[0] - a[0]) / length, 0];
}

/** Tapak diperlebar ke segala arah untuk tritisan. */
function widened(ring: readonly Point[], by: number): Point[] {
  return ring.map((p, i) => {
    const [m, n] = [outward(ring.at(i - 1)!, p), outward(p, ring[(i + 1) % ring.length]!)];
    return [p[0] + (m[0] + n[0]) * by, p[1] + (m[1] + n[1]) * by];
  });
}

/** Atap miring di atas tapak segi empat, dengan bubungan sejajar sisi panjang. */
function addPitchedRoof(
  out: ChunkMeshes,
  building: Building,
  pitch: Pitch,
  { wall, tint }: { wall: number; tint: number },
): void {
  const ring = building.rings[0]!;
  const isLongFirst = distance(ring[0]!, ring[1]!) >= distance(ring[1]!, ring[2]!);
  const walls = isLongFirst ? ring : [...ring.slice(1), ring[0]!];
  const [a, b, c, d] = widened(walls, EAVE_M) as Quad;
  const { slope } = pitch;
  const half = distance(b, c) / 2;
  const low = building.height - EAVE_M * slope;
  const top = low + half * slope;
  const isHip = hash01(building.seed, 8) < pitch.hipShare;
  const inset = isHip ? Math.min(0.42, half / distance(a, b)) : 0;
  const [from, to] = [lerpPoint(a, d, 0.5), lerpPoint(b, c, 0.5)];
  const ridgeFrom: Vec3 = [...lerpPoint(from, to, inset), top];
  const ridgeTo: Vec3 = [...lerpPoint(from, to, 1 - inset), top];
  const eave = (p: Point): Vec3 => [...p, low];
  const anchor = anchorOf(building);
  const flat = Math.hypot(1, slope);
  const leaning = (p: Point, q: Point): Vec3 => {
    const [x, y] = outward(p, q);
    return [(x * slope) / flat, (y * slope) / flat, 1 / flat];
  };
  const addSlope = (p: Point, q: Point, ...ridge: Vec3[]) =>
    out.addFace(anchor, {
      layer: 'roof',
      vertices: [eave(p), eave(q), ...ridge],
      index: QUAD_INDEX.slice(0, ridge.length * 3),
      normal: leaning(p, q),
      tint,
    });
  addSlope(a, b, ridgeTo, ridgeFrom);
  addSlope(c, d, ridgeFrom, ridgeTo);
  if (isHip) {
    addSlope(b, c, ridgeTo);
    addSlope(d, a, ridgeFrom);
    return;
  }
  addGables(out, building, walls as Quad, slope, wall);
}

/** Segitiga dinding di kedua ujung atap pelana. */
function addGables(
  out: ChunkMeshes,
  building: Building,
  [a, b, c, d]: Quad,
  slope: number,
  tint: number,
): void {
  const peak = building.height + (distance(b, c) / 2) * slope;
  for (const [p, q] of [
    [b, c],
    [d, a],
  ] as const) {
    const vertices: Vec3[] = [
      [...p, building.height],
      [...q, building.height],
      [...lerpPoint(p, q, 0.5), peak],
    ];
    out.addFace(anchorOf(building), {
      layer: 'gable',
      vertices,
      index: [0, 1, 2],
      normal: outward(p, q),
      tint,
    });
  }
}

/** Arah dinding terpanjang, supaya benda di atap sejajar gedungnya. */
function yawOf(ring: readonly Point[]): number {
  let [yaw, longest] = [0, 0];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    if (distance(a, b) > longest) [yaw, longest] = [Math.atan2(b[1] - a[1], b[0] - a[0]), distance(a, b)];
  });
  return yaw;
}

const SEARCH_STEPS = 9;

/** Titik di atap yang paling jauh dari tepi, tempat tandon dan AC. */
function widestSpot(rings: ReadonlyArray<readonly Point[]>): { at: Point; radius: number } {
  const { minX, minY, maxX, maxY } = rectOf(rings[0]!);
  let best: { at: Point; radius: number } = { at: [minX, minY], radius: 0 };
  for (let i = 1; i < SEARCH_STEPS; i++) {
    for (let j = 1; j < SEARCH_STEPS; j++) {
      const at: Point = [
        minX + ((maxX - minX) * i) / SEARCH_STEPS,
        minY + ((maxY - minY) * j) / SEARCH_STEPS,
      ];
      if (!insideRings(at, rings)) continue;
      const edges = rings.flatMap((ring) =>
        ring.map((p, k) => distanceToSegment(at, p, ring[(k + 1) % ring.length]!)),
      );
      const radius = Math.min(...edges);
      if (radius > best.radius) best = { at, radius };
    }
  }
  return best;
}

const MIN_DECK_M = 1.2;
/** Tapak rumit yang masih pantas beratap genteng. */
const SKIRT: ReadonlySet<FacadeKind> = new Set(['house', 'colonial', 'veranda', 'mosque']);
const SKIRT_MAX_M2 = 2400;

export function addRoof(
  out: ChunkMeshes,
  building: Building,
  style: { kind: FacadeKind; wall: number; packed: number; district: District | undefined },
): void {
  const { rings, area, height, seed } = building;
  const pitch = PITCHES[style.kind];
  const isPitched = hash01(seed, 6) < (pitch?.share ?? 0) || style.district === 'garden';
  const isTidy = style.district !== undefined && style.district !== 'oldTown';
  const tint = pick(isTidy ? TINT.orangeTiles : (pitch?.tints ?? TINT.tiles), hash01(seed, 4));
  const isQuad = rings.length === 1 && rings[0]!.length === 4;
  if (pitch && isPitched && isQuad && area < pitch.maxAreaM2) {
    addPitchedRoof(out, building, pitch, { wall: style.wall, tint });
    return;
  }
  const anchor = anchorOf(building);
  const { at, radius } = widestSpot(rings);
  if (pitch && isPitched && SKIRT.has(style.kind) && rings.length === 1 && area < SKIRT_MAX_M2) {
    const { slope } = pitch;
    if (addSkirtRoof(out, anchor, rings[0]!, { height, slope, room: radius, tint })) return;
  }
  out.addFlat(anchor, 'roof', rings.flat(), triangulate(rings), height, TINT.concrete);
  if (radius < MIN_DECK_M) return;
  out.addDeck(anchor, {
    at: [...at, height],
    radius,
    yaw: yawOf(rings[0]!),
    style: style.packed,
    tint: style.wall,
  });
}
