import type { RoadClass } from '../../src/world/mapFormat';
import { hasSidewalk, KERB_HEIGHT_M, packTraits, WALK_STYLE } from '../../src/world/roadTraits';
import type { ChunkMeshes, Vec3 } from './chunkMeshes';
import { districtOf } from './districts';
import type { RoadIndex } from './junctions';
import { type KerbSample, MIN_PLANTED_M, outward, raisedEdges } from './kerbLine';
import { LEVEL_M, TINT } from './palette';
import { wayAt, wrapStart } from './roadMesh';
import type { RoadOrder } from './roadOrder';
import type { RoadEdge, RoadGraph } from './roads';

const KERB_WIDTH_M = 0.22;
/** Dipotong ke `reach` tiap contoh, jadi selalu tepi terluar trotoar. */
const OUTER = Number.POSITIVE_INFINITY;
const STRIPED: ReadonlySet<RoadClass> = new Set(['motorway', 'trunk', 'primary', 'secondary']);
const PATTERNED = new Set(['Jalan Tunjungan']);
const TERRACOTTA = new Set(['Jalan Pemuda', 'Jalan Yos Sudarso']);
const PIANO = new Set(['Jalan Walikota Mustajab']);
/** Di utara garis ini trotoar Yos Sudarso memakai ubin yang sama dengan Balai Kota. */
const PIANO_FROM_Y_M = -380;

type Corner = readonly [sample: KerbSample, r: number, z: number];

interface Panel {
  layer: 'kerb' | 'sidewalk';
  tint: number;
  traits: number;
  order: number;
}

/** Bidang segi empat yang menghadap `normal`, apa pun urutan sudutnya. */
function addPanel(
  out: ChunkMeshes,
  { layer, tint, traits, order }: Panel,
  corners: readonly Corner[],
  normal: Vec3,
) {
  const vertices = corners.map(([sample, r, z]): Vec3 => [...outward(sample, Math.min(r, sample.reach)), z]);
  const [a, b, c] = vertices as [Vec3, Vec3, Vec3];
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const facing =
    (uy * vz - uz * vy) * normal[0] + (uz * vx - ux * vz) * normal[1] + (ux * vy - uy * vx) * normal[2];
  const start = wrapStart(corners[0]![0].along);
  out.addFace([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], {
    layer,
    vertices,
    index: facing > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2],
    normal,
    tint,
    way: corners.flatMap(([sample, r]) =>
      wayAt(Math.min(r, sample.reach), sample.along - start, traits, order),
    ),
  });
}

const UP: Vec3 = [0, 0, 1];

function away({ out: [x, y] }: KerbSample, sign: 1 | -1): Vec3 {
  const length = Math.hypot(x, y) * sign;
  return [x / length, y / length, 0];
}

function addPiece(out: ChunkMeshes, a: KerbSample, b: KerbSample, kerb: Panel, walk: Panel): void {
  const across = (r0: number, z0: number, r1: number, z1: number): Corner[] => [
    [a, r0, z0],
    [b, r0, z0],
    [b, r1, z1],
    [a, r1, z1],
  ];
  addPanel(out, kerb, across(0, LEVEL_M.sidewalk, 0, KERB_HEIGHT_M), away(a, -1));
  addPanel(out, kerb, across(0, KERB_HEIGHT_M, KERB_WIDTH_M, KERB_HEIGHT_M), UP);
  addPanel(out, walk, across(KERB_WIDTH_M, KERB_HEIGHT_M, OUTER, KERB_HEIGHT_M), UP);
  if (a.isMedian) return;
  addPanel(out, walk, across(OUTER, LEVEL_M.ground, OUTER, KERB_HEIGHT_M), away(a, 1));
}

/** Penutup ujung, di mulut gang dan persimpangan. */
function addCap(out: ChunkMeshes, end: KerbSample, inner: KerbSample, kerb: Panel): void {
  const [dx, dy] = [end.base[0] - inner.base[0], end.base[1] - inner.base[1]];
  const length = Math.hypot(dx, dy) || 1;
  const corners: Corner[] = [
    [end, 0, LEVEL_M.sidewalk],
    [end, OUTER, LEVEL_M.sidewalk],
    [end, OUTER, KERB_HEIGHT_M],
    [end, 0, KERB_HEIGHT_M],
  ];
  addPanel(out, kerb, corners, [dx / length, dy / length, 0]);
}

function walkLook(edge: RoadEdge, { isMedian, reach, base }: KerbSample): { tint: number; tone: number } {
  const { name } = edge;
  const { plain, terracotta, piano, striped } = WALK_STYLE;
  if (isMedian) return { tint: reach >= MIN_PLANTED_M ? TINT.park : TINT.kerb, tone: plain };
  if (PATTERNED.has(name)) return { tint: TINT.patternedTiles, tone: plain };
  const district = districtOf(edge);
  if (district === 'oldTown') return { tint: TINT.sidewalk, tone: striped };
  if (district === 'memorial' || district === 'south')
    return { tint: TINT.terracottaTiles, tone: terracotta };
  const isTerracotta = TERRACOTTA.has(name);
  if (PIANO.has(name) || (isTerracotta && base[1] > PIANO_FROM_Y_M))
    return { tint: TINT.pianoTiles, tone: piano };
  return isTerracotta
    ? { tint: TINT.terracottaTiles, tone: terracotta }
    : { tint: TINT.sidewalk, tone: plain };
}

/** Kerb, trotoar yang ditinggikan, dan median di antara dua jalan searah. */
export function addKerbs(
  out: ChunkMeshes,
  graph: RoadGraph,
  roads: RoadIndex,
  orders: Map<RoadEdge, RoadOrder>,
): void {
  for (const edge of graph.edges) {
    if (!hasSidewalk(edge.cls)) continue;
    const order = orders.get(edge)!.over;
    const isStriped = STRIPED.has(edge.cls) && districtOf(edge) !== 'oldTown';
    // Shader mengenali kerb bercat dari jumlah lajurnya yang bukan nol.
    const kerb: Panel = {
      layer: 'kerb',
      tint: isStriped ? TINT.stripedKerb : TINT.kerb,
      traits: packTraits({ widthM: 0, lanes: Number(isStriped), tone: 0, hold: 0 }),
      order,
    };
    for (const run of [1, -1].flatMap((side) => raisedEdges(edge, side as 1 | -1, roads))) {
      const first = run[0]!;
      const bare: Panel = { layer: 'kerb', tint: TINT.kerb, traits: 0, order };
      const lanes = first.isMedian ? 0 : edge.lanes;
      for (let i = 1; i < run.length; i++) {
        const { tint, tone } = walkLook(edge, run[i - 1]!);
        const traits = packTraits({ widthM: 0, lanes, tone, hold: 0 });
        const walk: Panel = { layer: 'sidewalk', tint, traits, order };
        addPiece(out, run[i - 1]!, run[i]!, kerb, walk);
      }
      addCap(out, first, run[1]!, bare);
      addCap(out, run.at(-1)!, run.at(-2)!, bare);
    }
  }
}
