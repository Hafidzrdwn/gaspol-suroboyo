import { BAMBOO_BASE_M, BAMBOO_AT as SITE } from '../../src/world/monuments';
import { type ChunkMeshes, QUAD_INDEX, type Vec3 } from './chunkMeshes';
import { inRect, triangulate } from './geometry';
import { LEVEL_M } from './palette';
import type { Point, Rect } from './project';
import { beside } from './roadLine';
import { type FlatArea, flatArea } from './water';

export const BAMBOO_AT: Point = [...SITE];
const SIDES = 14;
const GOLD = 16;
const JOINT = 39;
const HOLLOW = 14;
const STONE = 32;
/** Tinggi ditaksir dari foto, dibandingkan dengan lampu taman di sebelahnya. */
const TRUNKS = [
  { ahead: 0, left: 0, radiusM: 1.05, topM: 16, dropM: 2.6, faces: -0.5 },
  { ahead: -1.5, left: 0.9, radiusM: 1, topM: 13.4, dropM: 2.6, faces: 2.5 },
  { ahead: 0.7, left: -1.75, radiusM: 1, topM: 12.4, dropM: 2.4, faces: -1.2 },
  { ahead: -0.9, left: -1.5, radiusM: 0.95, topM: 10.8, dropM: 2.2, faces: -2.4 },
  { ahead: 0.9, left: 1.7, radiusM: 1, topM: 9.8, dropM: 2.8, faces: 1.3 },
] as const;
type Trunk = (typeof TRUNKS)[number];
/** Ruas bambu dan gelang di antaranya. */
const NODE = { everyM: 2.5, highM: 0.16, outM: 0.06 } as const;
const PLINTH = [
  { radiusM: BAMBOO_BASE_M, low: LEVEL_M.ground, high: 0.4 },
  { radiusM: 4.4, low: 0.4, high: 0.62 },
] as const;
/** Bagian dalam batang yang gelap, sebagai bagian dari jari-jarinya. */
const HOLLOW_SHARE = 0.8;

const circle = (at: Point, radiusM: number): Point[] =>
  Array.from({ length: SIDES }, (_, i) => beside({ at, heading: (i / SIDES) * 2 * Math.PI }, radiusM, 0));

/** Alas monumen sebagai bidang padat, supaya bisa ditabrak dan tidak ditumbuhi pohon. */
export const bambooBase = (zone: Rect): FlatArea[] =>
  inRect(BAMBOO_AT, zone) ? [flatArea(circle(BAMBOO_AT, PLINTH[0].radiusM))] : [];

/** Selimut silinder. `topOf` memberi tinggi tepi atas di tiap titik. */
function addTube(
  out: ChunkMeshes,
  at: Point,
  radiusM: number,
  low: number,
  top: (p: Point) => number,
  tint: number,
) {
  const ring = circle(at, radiusM);
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % SIDES]!;
    const angle = ((i + 0.5) / SIDES) * 2 * Math.PI;
    out.addFace(BAMBOO_AT, {
      layer: 'gable',
      vertices: [
        [...a, low],
        [...b, low],
        [...b, top(b)],
        [...a, top(a)],
      ],
      index: QUAD_INDEX,
      normal: [Math.cos(angle), Math.sin(angle), 0],
      tint,
    });
  });
}

function addTrunk(out: ChunkMeshes, { ahead, left, radiusM, topM, dropM, faces }: Trunk): void {
  const at = beside({ at: BAMBOO_AT, heading: 0 }, ahead, left);
  const facing: Point = [Math.cos(faces), Math.sin(faces)];
  // Ujungnya dipotong miring: rendah di sisi `faces`, tinggi di sisi sebaliknya.
  const cut = ([x, y]: Point) => {
    const lean = ((x - at[0]) * facing[0] + (y - at[1]) * facing[1]) / radiusM;
    return topM - (dropM * (1 + lean)) / 2;
  };
  const base = PLINTH[1].high;
  addTube(out, at, radiusM, base, cut, GOLD);
  for (let z = base + NODE.everyM; z < topM - dropM - NODE.highM; z += NODE.everyM)
    addTube(out, at, radiusM + NODE.outM, z, () => z + NODE.highM, JOINT);
  const slope = dropM / (2 * radiusM);
  const size = Math.hypot(slope, 1);
  const normal: Vec3 = [(facing[0] * slope) / size, (facing[1] * slope) / size, 1 / size];
  for (const [share, lift, tint] of [
    [1, 0, GOLD],
    [HOLLOW_SHARE, 0.04, HOLLOW],
  ] as const) {
    const ring = circle(at, radiusM * share);
    const vertices = ring.map((p): Vec3 => [...p, cut(p) + lift]);
    out.addFace(BAMBOO_AT, { layer: 'gable', vertices, index: triangulate([ring]), normal, tint });
  }
}

/** Lima batang bambu beton kuning emas berujung miring di atas alas bundar. */
export function addBambooMonument(out: ChunkMeshes, zone: Rect): void {
  if (!inRect(BAMBOO_AT, zone)) return;
  for (const { radiusM, low, high } of PLINTH) {
    addTube(out, BAMBOO_AT, radiusM, low, () => high, STONE);
    const top = circle(BAMBOO_AT, radiusM);
    out.addFlat(BAMBOO_AT, 'gable', top, triangulate([top]), high, STONE);
  }
  for (const trunk of TRUNKS) addTrunk(out, trunk);
}
