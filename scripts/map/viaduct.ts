import { addBlock } from './blocks';
import { type ChunkMeshes, QUAD_INDEX, type Vec3 } from './chunkMeshes';
import { distance } from './geometry';
import { LEVEL_M, TINT } from './palette';
import type { Point } from './project';
import { frameOn, MOUND_HALF_M, PIER, type Span } from './railway';
import { offsetLine, type Station } from './roadLine';

/** Balok beton jingga: perut lengkung di dekat pilar, lalu pagar tepi yang sedikit menonjol. */
const DECK = { halfM: 2.6, bandHalfM: 2.78, bottomM: 4.95, bandM: 5.35, topM: 6.4 } as const;
const HAUNCH = { dropM: 1.05, reachM: 3.2 } as const;
const MOUND = { wallM: 3.3, shoulderM: 1.5, topM: 5.2 } as const;
const ABUTMENT = { aheadM: 1.4, halfM: 3.1, capM: 0.3 } as const;

/** Tepi kanan atau kiri jalur pada tinggi tertentu. */
interface Edge {
  side: 1 | -1;
  halfM: number;
  z: (n: number) => number;
}

class SpanMesh {
  private readonly out: ChunkMeshes;
  private readonly stations: readonly Station[];
  private readonly lines = new Map<number, Point[]>();

  constructor(out: ChunkMeshes, stations: readonly Station[]) {
    this.out = out;
    this.stations = stations;
  }

  private at({ side, halfM, z }: Edge, n: number): Vec3 {
    const offset = -side * halfM;
    const line =
      this.lines.get(offset) ??
      offsetLine(
        this.stations.map(({ at }) => at),
        offset,
      );
    this.lines.set(offset, line);
    return [...line[n]!, z(n)];
  }

  /** Pita dari tepi `a` ke tepi `b`, terlihat dari sisi yang berlawanan jarum jam. */
  strip(layer: 'gable' | 'roof' | 'ground', tint: number, a: Edge, b: Edge): void {
    for (let n = 1; n < this.stations.length; n++) {
      const vertices = [this.at(a, n - 1), this.at(a, n), this.at(b, n), this.at(b, n - 1)];
      const [p, q, r] = vertices as [Vec3, Vec3, Vec3];
      const [u, v] = [q.map((x, i) => x - p[i]!), r.map((x, i) => x - q[i]!)] as [number[], number[]];
      const cross = [
        u[1]! * v[2]! - u[2]! * v[1]!,
        u[2]! * v[0]! - u[0]! * v[2]!,
        u[0]! * v[1]! - u[1]! * v[0]!,
      ];
      const size = Math.hypot(...cross) || 1;
      const normal = cross.map((x) => x / size) as [number, number, number];
      this.out.addFace(this.stations[n]!.at, { layer, vertices, index: QUAD_INDEX, normal, tint });
    }
  }
}

const level =
  (z: number): Edge['z'] =>
  () =>
    z;
const facing = (side: 1 | -1, low: Edge, high: Edge): [Edge, Edge] =>
  side === 1 ? [low, high] : [high, low];

function addDeck(out: ChunkMeshes, { stations, piers }: Span): void {
  const mesh = new SpanMesh(out, stations);
  const rests = [stations[0]!.along, ...piers, stations.at(-1)!.along];
  const belly = (n: number) => {
    const away = Math.min(...rests.map((at) => Math.abs(at - stations[n]!.along)));
    return DECK.bottomM - HAUNCH.dropM * (1 - Math.min(1, away / HAUNCH.reachM)) ** 2;
  };
  const { halfM, bandHalfM, bandM, topM } = DECK;
  for (const side of [1, -1] as const) {
    const beam = { side, halfM };
    const band = { side, halfM: bandHalfM };
    mesh.strip('gable', TINT.ochre, ...facing(side, { ...beam, z: belly }, { ...beam, z: level(bandM) }));
    mesh.strip(
      'gable',
      TINT.orange,
      ...facing(side, { ...band, z: level(bandM) }, { ...band, z: level(topM) }),
    );
  }
  mesh.strip('gable', TINT.ochre, { side: -1, halfM, z: belly }, { side: 1, halfM, z: belly });
  const top = { halfM: bandHalfM, z: level(topM) };
  mesh.strip('roof', TINT.concrete, { ...top, side: 1 }, { ...top, side: -1 });
}

function addMound(out: ChunkMeshes, { stations }: Span): void {
  const mesh = new SpanMesh(out, stations);
  const { wallM, shoulderM, topM } = MOUND;
  for (const side of [1, -1] as const) {
    const wall = { side, halfM: MOUND_HALF_M };
    const foot = { ...wall, z: level(LEVEL_M.ground) };
    const lip = { ...wall, z: level(wallM) };
    mesh.strip('gable', TINT.paleStone, ...facing(side, foot, lip));
    mesh.strip('ground', TINT.park, ...facing(side, lip, { side, halfM: shoulderM, z: level(topM) }));
  }
  const top = { halfM: shoulderM, z: level(topM) };
  mesh.strip('roof', TINT.concrete, { ...top, side: 1 }, { ...top, side: -1 });
}

/** Dinding pangkal kuning bertutup jingga di kedua ujung tanggul. */
function addAbutments(out: ChunkMeshes, stations: readonly Station[]): void {
  const { aheadM, halfM, capM } = ABUTMENT;
  for (const [end, inner] of [
    [stations[0]!, stations[1]!],
    [stations.at(-1)!, stations.at(-2)!],
  ] as const) {
    const heading = Math.atan2(inner.at[1] - end.at[1], inner.at[0] - end.at[0]);
    const length = distance(end.at, inner.at) || 1;
    const share = aheadM / 2 / length;
    const at: Point = [
      end.at[0] + (inner.at[0] - end.at[0]) * share,
      end.at[1] + (inner.at[1] - end.at[1]) * share,
    ];
    const body = { ahead: aheadM, aside: 2 * halfM, low: LEVEL_M.ground, high: DECK.bandM };
    addBlock(out, { at, heading }, { ...body, tint: TINT.ochre });
    const cap = { ahead: aheadM + capM, aside: 2 * (halfM + capM), low: DECK.bandM, high: DECK.topM };
    addBlock(out, { at, heading }, { ...cap, tint: TINT.orange });
  }
}

/** Satu potong viaduk kereta: jembatan jingga di atas jalan, atau tanggul berumput berdinding batu. */
export function addViaduct(out: ChunkMeshes, span: Span): void {
  const { stations, isOpen, piers } = span;
  if (stations.length < 2) return;
  if (!isOpen) {
    addMound(out, span);
    addAbutments(out, stations);
    return;
  }
  addDeck(out, span);
  for (const along of piers) {
    const size = { ahead: PIER.aheadM, aside: 2 * PIER.halfM, low: LEVEL_M.ground, high: DECK.bottomM };
    addBlock(out, frameOn(span, along), { ...size, tint: TINT.ochre });
  }
}
