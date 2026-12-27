import type { Surface } from '../sim/types';
import type { RoadClass } from './mapFormat';
import { hasSidewalk, walkwayM } from './roadTraits';

export interface Road {
  name: string;
  cls: RoadClass;
  width: number;
  lanes: number;
  /** Satu arah selalu berjalan searah urutan titik. */
  oneway: boolean;
  bridge: boolean;
  /** Simpul di ujung awal dan akhir. Nomor yang sama berarti persimpangan yang sama. */
  from: number;
  to: number;
  /** x, y berselang-seling dalam meter. */
  points: ArrayLike<number>;
}

export interface RoadHit {
  road: Road;
  /** Jarak ke sumbu jalan. */
  distance: number;
  /** Jarak ke tepi jalan, negatif kalau berada di atas aspal. */
  clearance: number;
  /** Titik terdekat di sumbu jalan, arahnya, dan jaraknya dari awal jalan. */
  x: number;
  y: number;
  yaw: number;
  along: number;
}

interface Piece {
  road: Road;
  ax: number;
  ay: number;
  dx: number;
  dy: number;
  length: number;
  start: number;
}

/** Yang tergambar di satu titik tanah. */
export type Zone = 'road' | 'walk' | 'yard';

/** Menyaring jalan dan titik terdekat di sumbunya. */
type Accept = (road: Road, x: number, y: number) => boolean;

const CELL_M = 32;
const MAX_RINGS = 64;
const MAX_HALF_WIDTH_M = 20;
const PAVING_M = 2.5;
/** Debu dan pasir terkumpul sejauh ini dari tepi aspal. */
const DUSTY_EDGE_M = 1.5;
const cellOf = (metres: number) => Math.floor(metres / CELL_M);
const key = (cx: number, cy: number) => cx * 100003 + cy;

function piecesOf(road: Road): Piece[] {
  const { points } = road;
  const pieces: Piece[] = [];
  let start = 0;
  for (let i = 2; i < points.length; i += 2) {
    const [ax, ay] = [points[i - 2]!, points[i - 1]!];
    const [dx, dy] = [points[i]! - ax, points[i + 1]! - ay];
    const length = Math.hypot(dx, dy);
    if (length > 0) pieces.push({ road, ax, ay, dx, dy, length, start });
    start += length;
  }
  return pieces;
}

/** Dari titik terdekat di sumbu jalan ke (x, y). */
function toAxis({ ax, ay, dx, dy, length }: Piece, x: number, y: number): [dx: number, dy: number] {
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (length * length)));
  return [x - ax - dx * t, y - ay - dy * t];
}

/** Mencari jalan terdekat. Hasilnya satu objek yang dipakai ulang, berlaku sampai pencarian berikutnya. */
export class RoadIndex {
  private readonly cells = new Map<number, Piece[]>();
  private readonly hit: RoadHit | null;

  constructor(roads: readonly Road[]) {
    const first = roads[0];
    this.hit = first ? { road: first, distance: 0, clearance: 0, x: 0, y: 0, yaw: 0, along: 0 } : null;
    for (const piece of roads.flatMap(piecesOf)) this.insert(piece);
  }

  /** `null` hanya kalau peta tidak punya jalan yang diterima di sekitar titik itu. */
  nearest(x: number, y: number, accept?: Accept): RoadHit | null {
    if (!this.hit) return null;
    this.hit.clearance = Number.POSITIVE_INFINITY;
    const [cx, cy] = [cellOf(x), cellOf(y)];
    for (let ring = 0; ring <= MAX_RINGS; ring++) {
      this.scanRing(cx, cy, ring, (piece) => this.consider(piece, x, y, accept));
      // Jalan di luar cincin ini pasti lebih jauh dari yang sudah ketemu.
      if (this.hit.clearance < ring * CELL_M - MAX_HALF_WIDTH_M) return this.hit;
    }
    return Number.isFinite(this.hit.clearance) ? this.hit : null;
  }

  /** Aspal menang atas trotoar dan trotoar atas halaman, dari jalan mana pun di sekitar titik itu. */
  zoneAt(x: number, y: number): Zone {
    const [cx, cy] = [cellOf(x), cellOf(y)];
    let zone: Zone = 'yard';
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const piece of this.cells.get(key(cx + i, cy + j)) ?? []) {
          const { road } = piece;
          const clearance = Math.hypot(...toAxis(piece, x, y)) - road.width / 2;
          if (clearance <= 0) return 'road';
          if (hasSidewalk(road.cls) && clearance <= walkwayM(road.name)) zone = 'walk';
        }
    return zone;
  }

  /** 0 di tengah jalan, 1 di tepinya tempat debu dan pasir terkumpul. */
  dustAt(x: number, y: number): number {
    const clearance = this.nearest(x, y)?.clearance ?? 0;
    return Math.max(0, 1 - Math.abs(clearance) / DUSTY_EDGE_M);
  }

  surfaceAt(x: number, y: number): Surface {
    const clearance = this.nearest(x, y)?.clearance ?? Number.POSITIVE_INFINITY;
    if (clearance <= 0) return 'asphalt';
    return clearance <= PAVING_M ? 'paving' : 'dirt';
  }

  private insert(piece: Piece): void {
    const { ax, ay, dx, dy } = piece;
    for (let cx = cellOf(Math.min(ax, ax + dx)); cx <= cellOf(Math.max(ax, ax + dx)); cx++) {
      for (let cy = cellOf(Math.min(ay, ay + dy)); cy <= cellOf(Math.max(ay, ay + dy)); cy++) {
        const cell = this.cells.get(key(cx, cy));
        if (cell) cell.push(piece);
        else this.cells.set(key(cx, cy), [piece]);
      }
    }
  }

  private scanRing(cx: number, cy: number, ring: number, visit: (piece: Piece) => void): void {
    for (let i = -ring; i <= ring; i++) {
      const step = Math.abs(i) === ring ? 1 : 2 * ring;
      for (let j = -ring; j <= ring; j += step) {
        this.cells.get(key(cx + i, cy + j))?.forEach(visit);
      }
    }
  }

  private consider(piece: Piece, x: number, y: number, accept?: Accept): void {
    const { road, ax, ay, dx, dy, length, start } = piece;
    const hit = this.hit!;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (length * length)));
    const [px, py] = [ax + dx * t, ay + dy * t];
    const distance = Math.hypot(x - px, y - py);
    const clearance = distance - road.width / 2;
    if (clearance >= hit.clearance || (accept && !accept(road, px, py))) return;
    hit.road = road;
    hit.distance = distance;
    hit.clearance = clearance;
    hit.x = px;
    hit.y = py;
    hit.yaw = Math.atan2(dy, dx);
    hit.along = start + length * t;
  }
}
