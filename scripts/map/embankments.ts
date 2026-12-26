import { WATER_LEVEL_M } from '../../src/sim/basin';
import { type ChunkMeshes, QUAD_INDEX, type Vec3 } from './chunkMeshes';
import type { Wall } from './colliders';
import { distance, lerpPoint } from './geometry';
import { LEVEL_M, TINT } from './palette';
import type { Point } from './project';
import type { Deck } from './river';
import { isInAny } from './water';

const PIECE_M = 6;
/** Bibir beton di atas tanah, tempat pagar berdiri. */
export const COPING = { behindM: 0.42, aheadM: 0.06, highM: 0.12 } as const;
/** Tanggul bertingkat seperti di Jalan Ambengan: dinding atas, undakan, lalu dinding bawah yang miring. */
const STEP = { z: -1.3, wideM: 0.75 } as const;
const FOOT = { z: WATER_LEVEL_M - 1, outM: 1.05 } as const;
/** Di bawah jembatan, dinding atas berhenti di dalam lantainya. */
const UNDER_DECK_M = -0.3;

/** Titik di profil tanggul: jarak ke arah sungai dan tingginya. */
type Knot = readonly [out: number, z: number, tint: number];

const PROFILE: readonly Knot[] = [
  [-COPING.behindM, LEVEL_M.ground, TINT.paleStone],
  [-COPING.behindM, COPING.highM, TINT.paleStone],
  [COPING.aheadM, COPING.highM, TINT.paleStone],
  [COPING.aheadM, COPING.highM - 0.2, TINT.concrete],
  [0, COPING.highM - 0.2, TINT.concrete],
  [0, STEP.z, TINT.paving],
  [STEP.wideM, STEP.z, TINT.concrete],
  [FOOT.outM, FOOT.z, TINT.concrete],
];
const UNDER_DECK: readonly Knot[] = [
  [0, UNDER_DECK_M, TINT.concrete],
  [0, STEP.z, TINT.paving],
  [STEP.wideM, STEP.z, TINT.concrete],
  [FOOT.outM, FOOT.z, TINT.concrete],
];

/** Arah menuju air di tiap ujung ruas, dibagi dua dengan ruas tetangganya supaya sudutnya tertutup. */
function inwards(shores: readonly Wall[]): Map<string, Point> {
  const sums = new Map<string, Point>();
  for (const [a, b] of shores) {
    const length = distance(a, b);
    for (const p of [a, b]) {
      const [x, y] = sums.get(p.join()) ?? [0, 0];
      sums.set(p.join(), [x - (b[1] - a[1]) / length, y + (b[0] - a[0]) / length]);
    }
  }
  for (const [key, [x, y]] of sums) {
    const size = Math.max(0.5, x * x + y * y);
    // Dua normal satuan yang dijumlahkan: dibagi setengah kuadratnya menjadi panjang miter.
    sums.set(key, size > 1.01 ? [(2 * x) / size, (2 * y) / size] : [x, y]);
  }
  return sums;
}

function addStrip(
  out: ChunkMeshes,
  [a, b]: Wall,
  [toA, toB]: readonly [Point, Point],
  [from, to]: readonly [Knot, Knot],
): void {
  const at = (p: Point, way: Point, [far, z]: Knot): Vec3 => [p[0] + way[0] * far, p[1] + way[1] * far, z];
  const vertices = [at(a, toA, from), at(b, toB, from), at(b, toB, to), at(a, toA, to)];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const length = Math.hypot(dx, dy);
  const [run, drop] = [to[0] - from[0], to[1] - from[1]];
  const size = Math.hypot(run, drop);
  const [level, up] = [-drop / size, run / size];
  const normal: Vec3 = [(-dy / length) * level, (dx / length) * level, up];
  const middle = lerpPoint(a, b, 0.5);
  out.addFace(middle, { layer: 'gable', vertices, index: QUAD_INDEX, normal, tint: from[2] });
}

/** Tanggul di kedua sisi sungai. `shores` berurutan dengan airnya di kiri. */
export function addEmbankments(out: ChunkMeshes, shores: readonly Wall[], decks: readonly Deck[]): void {
  const ways = inwards(shores);
  const covers = decks.map(({ area }) => area);
  for (const [a, b] of shores) {
    const [wayA, wayB] = [ways.get(a.join())!, ways.get(b.join())!];
    const pieces = Math.ceil(distance(a, b) / PIECE_M);
    for (let n = 0; n < pieces; n++) {
      const [from, to] = [n / pieces, (n + 1) / pieces];
      const wall: Wall = [lerpPoint(a, b, from), lerpPoint(a, b, to)];
      const way = [lerpPoint(wayA, wayB, from), lerpPoint(wayA, wayB, to)] as const;
      const isCovered = isInAny(lerpPoint(...wall, 0.5), covers);
      const profile = isCovered ? UNDER_DECK : PROFILE;
      profile.slice(1).forEach((knot, i) => {
        addStrip(out, wall, way, [profile[i]!, knot]);
      });
    }
  }
}
