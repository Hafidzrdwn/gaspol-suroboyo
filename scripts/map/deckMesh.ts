import { WATER_LEVEL_M } from '../../src/sim/basin';
import { hasSidewalk, KERB_HEIGHT_M } from '../../src/world/roadTraits';
import { addBlock } from './blocks';
import { type ChunkMeshes, QUAD_INDEX, type Vec3 } from './chunkMeshes';
import { distance, lerpPoint } from './geometry';
import { LEVEL_M, TINT } from './palette';
import type { Point } from './project';
import type { Deck } from './river';
import { frameAlong, offsetLine } from './roadLine';

const SLAB_BOTTOM_M = -0.7;
/** Balok gelap memanjang di bawah lantai, seperti di Jembatan Merah. */
const GIRDER = { everyM: 2.4, halfM: 0.24, bottomM: -1.2 } as const;
/** Bentang yang lebih panjang dari ini ditopang pilar di tengah sungai. */
const PIER = { spanM: 13, thickM: 0.7, insetM: 0.7, footM: WATER_LEVEL_M - 1 } as const;

/** Bidang di antara dua garis sejajar, menghadap ke kanan kalau dilihat dari garis pertama ke garis kedua. */
function addSheet(
  out: ChunkMeshes,
  [from, fromZ, to, toZ]: readonly [Point[], number, Point[], number],
  tint: number,
): void {
  for (let i = 1; i < from.length; i++) {
    const [a, b, c, d]: Vec3[] = [
      [...from[i - 1]!, fromZ],
      [...from[i]!, fromZ],
      [...to[i]!, toZ],
      [...to[i - 1]!, toZ],
    ] as [Vec3, Vec3, Vec3, Vec3];
    const [ux, uy] = [b![0] - a![0], b![1] - a![1]];
    const [vx, vy, vz] = [d![0] - a![0], d![1] - a![1], d![2] - a![2]];
    const normal: Vec3 = [uy * vz, -ux * vz, ux * vy - uy * vx];
    const size = Math.hypot(...normal) || 1;
    out.addFace(lerpPoint(from[i - 1]!, to[i]!, 0.5), {
      layer: 'gable',
      vertices: [a!, b!, c!, d!],
      index: QUAD_INDEX,
      normal: [normal[0] / size, normal[1] / size, normal[2] / size],
      tint,
    });
  }
}

function addPiers(out: ChunkMeshes, { line, halfM }: Deck): void {
  const length = line.slice(1).reduce((sum, p, i) => sum + distance(line[i]!, p), 0);
  const spans = Math.ceil(length / PIER.spanM);
  for (let n = 1; n < spans; n++)
    addBlock(out, frameAlong(line, (length * n) / spans), {
      ahead: PIER.thickM,
      aside: 2 * (halfM - PIER.insetM),
      low: PIER.footM,
      high: GIRDER.bottomM,
      tint: TINT.concrete,
    });
}

/** Lantai, balok, dan pilar jembatan. Aspal dan trotoarnya digambar seperti jalan biasa. */
export function addDeck(out: ChunkMeshes, deck: Deck): void {
  const { line, halfM, edge } = deck;
  const top = hasSidewalk(edge.cls) ? KERB_HEIGHT_M : LEVEL_M.road;
  const [right, left] = [offsetLine(line, -halfM), offsetLine(line, halfM)];
  addSheet(out, [right, LEVEL_M.ground, left, LEVEL_M.ground], TINT.concrete);
  addSheet(out, [left, SLAB_BOTTOM_M, right, SLAB_BOTTOM_M], TINT.paving);
  addSheet(out, [right, SLAB_BOTTOM_M, right, top], TINT.paleStone);
  addSheet(out, [left, top, left, SLAB_BOTTOM_M], TINT.paleStone);
  const girders = Math.max(2, Math.round((2 * halfM) / GIRDER.everyM));
  for (let n = 0; n < girders; n++) {
    const middle = halfM * (((n + 0.5) / girders) * 2 - 1);
    const [low, high] = [offsetLine(line, middle - GIRDER.halfM), offsetLine(line, middle + GIRDER.halfM)];
    addSheet(out, [low, GIRDER.bottomM, low, SLAB_BOTTOM_M], TINT.paving);
    addSheet(out, [high, SLAB_BOTTOM_M, high, GIRDER.bottomM], TINT.paving);
    addSheet(out, [high, GIRDER.bottomM, low, GIRDER.bottomM], TINT.paving);
  }
  addPiers(out, deck);
}
