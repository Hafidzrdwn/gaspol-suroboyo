import list from '../../data/towers.json';
import { FACADE_KINDS, packStyle } from '../../src/world/facades';
import { type ChunkMeshes, QUAD_INDEX, type Vec3 } from './chunkMeshes';
import { distance, inRect, triangulate } from './geometry';
import { LEVEL_M } from './palette';
import type { Point, Rect } from './project';
import { beside } from './roadLine';

/** Bagian gedung yang menjulang di atas atapnya: menara, kubah, limasan, dan silinder kaca. */
interface Tower {
  /** Titik tengah dalam meter dari titik nol peta. */
  at: number[];
  /** Panjang searah `turn` dan lebarnya. Sama dengan garis tengah kalau `sides` lebih dari 4. */
  size: number[];
  turn: number;
  low: number;
  high: number;
  wall: number;
  sides?: number;
  /** Tipe fasad dindingnya. Tanpa ini dindingnya plester polos. */
  kind?: string;
  cap?: { shape: string; rise: number; eave: number; tint: number };
}

const DEG = Math.PI / 180;
const DM_PER_M = 10;
const CAP_RINGS: Record<string, readonly (readonly [size: number, up: number])[]> = {
  slab: [
    [1, 0],
    [1, 1],
  ],
  hip: [
    [1, 0],
    [0, 1],
  ],
  /** Papan nama berbentuk layar, runcing di kedua ujungnya. */
  sail: [
    [0.12, 0],
    [0.62, 0.16],
    [0.94, 0.36],
    [1, 0.52],
    [0.88, 0.7],
    [0.56, 0.88],
    [0.1, 1],
  ],
  /** Kubah bawang yang menggembung di atas tritisan. */
  dome: [
    [1, 0],
    [0.86, 0.12],
    [0.9, 0.3],
    [0.72, 0.62],
    [0.36, 0.86],
    [0.09, 0.94],
    [0.07, 1.12],
    [0, 1.2],
  ],
};

function ringOf({ at, size, turn, sides = 4 }: Tower, grow: number, scale = 1): Point[] {
  const frame = { at: [at[0]!, at[1]!] as Point, heading: turn * DEG };
  const [ahead, aside] = [size[0]! / 2 + grow, size[1]! / 2 + grow].map((half) => half * scale);
  if (sides === 4)
    return [
      beside(frame, -ahead!, -aside!),
      beside(frame, ahead!, -aside!),
      beside(frame, ahead!, aside!),
      beside(frame, -ahead!, aside!),
    ];
  return Array.from({ length: sides }, (_, i) => {
    const angle = (i / sides) * 2 * Math.PI;
    return beside(frame, Math.cos(angle) * ahead!, Math.sin(angle) * aside!);
  });
}

/** Benar kalau atap di titik ini sudah punya mahkota sendiri dari `data/towers.json`. */
export const hasTowerOn = (p: Point) =>
  (list as Tower[]).some(
    ({ at, size, low }) => low > 0 && distance(p, [at[0]!, at[1]!]) < Math.min(size[0]!, size[1]!) / 2,
  );

function addWalls(out: ChunkMeshes, tower: Tower): void {
  const anchor: Point = [tower.at[0]!, tower.at[1]!];
  const kind = FACADE_KINDS.find((name) => name === tower.kind);
  const ring = ringOf(tower, 0);
  const [low, high] = [tower.low || LEVEL_M.ground, tower.high];
  let along = 0;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const length = distance(a, b);
    const next = along + length * DM_PER_M;
    const facade = kind && {
      along: [along, next, next, along],
      style: packStyle({ kind, side: 'side', seed: 0 }),
    };
    out.addFace(anchor, {
      layer: facade ? 'building' : 'gable',
      vertices: [
        [...a, low],
        [...b, low],
        [...b, high],
        [...a, high],
      ],
      index: QUAD_INDEX,
      normal: [(b[1] - a[1]) / length, (a[0] - b[0]) / length, 0],
      tint: tower.wall,
      ...(facade && { facade }),
    });
    along = next;
  });
}

function addCap(out: ChunkMeshes, tower: Tower, cap: NonNullable<Tower['cap']>): void {
  const anchor: Point = [tower.at[0]!, tower.at[1]!];
  const layer = cap.shape === 'hip' ? 'roof' : 'gable';
  const rings = CAP_RINGS[cap.shape]!.map(([scale, up]) =>
    ringOf(tower, cap.eave, scale).map((p): Vec3 => [...p, tower.high + up * cap.rise]),
  );
  rings.slice(1).forEach((upper, r) => {
    const lower = rings[r]!;
    lower.forEach((a, i) => {
      const next = (i + 1) % lower.length;
      const [b, c, d] = [lower[next]!, upper[next]!, upper[i]!];
      const middle = [0, 1].map((axis) => (a[axis]! + b[axis]! + c[axis]! + d[axis]!) / 4 - anchor[axis]!);
      const flat = Math.hypot(middle[0]!, middle[1]!) || 1;
      const [low, high] = [a, d].map((p) => Math.hypot(p[0] - anchor[0], p[1] - anchor[1]));
      const lean = Math.atan2(low! - high!, d[2] - a[2]);
      const side = Math.cos(lean) / flat;
      const normal: Vec3 = [middle[0]! * side, middle[1]! * side, Math.sin(lean)];
      out.addFace(anchor, { layer, vertices: [a, b, c, d], index: QUAD_INDEX, normal, tint: cap.tint });
    });
  });
  if (cap.shape !== 'slab') return;
  const top = ringOf(tower, cap.eave);
  out.addFlat(anchor, layer, top, triangulate([top]), tower.high + cap.rise, cap.tint);
}

/** Menara dari `data/towers.json` yang berada di petak ini. Letak dan ukurannya dicocokkan dengan foto. */
export function addTowers(out: ChunkMeshes, bounds: Rect): void {
  for (const tower of list as Tower[]) {
    if (!inRect([tower.at[0]!, tower.at[1]!], bounds)) continue;
    addWalls(out, tower);
    if (tower.cap) addCap(out, tower, tower.cap);
    else {
      const top = ringOf(tower, 0);
      const anchor: Point = [tower.at[0]!, tower.at[1]!];
      out.addFlat(anchor, 'gable', top, triangulate([top]), tower.high, tower.wall);
    }
  }
}
