import { decodeChunk, openGspl, readFloats } from '../../src/world/decodeChunk';
import { type ColliderHeader, chunkCenter, type GraphHeader } from '../../src/world/mapFormat';
import type { AreaBuild } from './assembleArea';
import { freeSpotCheck } from './freeSpot';
import { insideRings } from './geometry';
import { mainGraphShare, RoadIndex } from './junctions';
import type { Point } from './project';
import type { RoadGraph } from './roads';
import { isDoubled, polesOf } from './signals';

const MIN_MAIN_GRAPH_SHARE = 0.85;
/** Berdiri di jembatan dan bibir tanggul, jadi boleh berada di atas sungai. */
const BANKSIDE: ReadonlySet<string> = new Set(['railing', 'parapet', 'gardenLamp']);

const asBlobPart = (bytes: Uint8Array) => bytes as Uint8Array<ArrayBuffer>;

async function checkChunk(name: string, bytes: Uint8Array): Promise<string[]> {
  const chunk = await decodeChunk(asBlobPart(bytes));
  const problems = chunk.meshes.flatMap(({ layer, position, normal, tint, facade, way, index }) => {
    const count = position.length / 3;
    const matched =
      normal.length === count * 4 &&
      tint.length === count &&
      (!facade || facade.length === count * 2) &&
      (!way || way.length === count * 4);
    return [
      ...(matched ? [] : [`${name}/${layer}: jumlah titik antar buffer tidak sama`]),
      ...(index.every((i) => i < count) ? [] : [`${name}/${layer}: segitiga menunjuk titik yang tidak ada`]),
    ];
  });
  const badProp = chunk.props.find(({ instances }) => !instances.every(Number.isFinite));
  return badProp ? [...problems, `${name}: NaN di properti ${badProp.kind}`] : problems;
}

async function checkNetwork({ files }: AreaBuild): Promise<string[]> {
  const graph = await openGspl<GraphHeader>(asBlobPart(files.get('graph.gspl')!));
  const colliders = await openGspl<ColliderHeader>(asBlobPart(files.get('colliders.gspl')!));
  const { nodes, edges } = graph.header;
  const refs = [nodes, ...edges.map(({ points }) => points)];
  const graphIsFinite = refs.every((ref) => readFloats(graph, ref).every(Number.isFinite));
  const wallsAreFinite = readFloats(colliders, colliders.header.walls).every(Number.isFinite);
  return [
    ...(graphIsFinite ? [] : ['graph.gspl: ada NaN']),
    ...(wallsAreFinite ? [] : ['colliders.gspl: ada NaN']),
  ];
}

async function propPoints(files: AreaBuild['files']): Promise<Array<[kind: string, at: Point]>> {
  const packed = [...files].filter(([name]) => name.startsWith('c_')).map(([, bytes]) => bytes);
  const chunks = await Promise.all(packed.map((bytes) => decodeChunk(asBlobPart(bytes))));
  return chunks.flatMap(({ cx, cy, props }) =>
    props.flatMap(({ kind, instances }) =>
      Array.from({ length: instances.length / 4 }, (_, i): [string, Point] => [
        kind,
        [instances[i * 4]! + chunkCenter(cx), instances[i * 4 + 1]! + chunkCenter(cy)],
      ]),
    ),
  );
}

/** Tidak boleh ada benda di aspal, di dalam gedung, atau lampu merah yang dobel. */
export async function checkPlacement(build: AreaBuild): Promise<string[]> {
  const roads = new RoadIndex(build.graph);
  const isFree = freeSpotCheck({ ...build, roads });
  const poles = polesOf(build.signals);
  const placed = [
    ...(await propPoints(build.files)),
    ...poles.map(({ x, y }): [string, Point] => ['lampu merah', [x, y]]),
  ];
  const isOnBank = ([x, y]: Point) =>
    roads.clearance([x, y]) >= 0 && !build.buildings.some(({ rings }) => insideRings([x, y], rings));
  const misplaced = placed.filter(([kind, at]) => !(BANKSIDE.has(kind) ? isOnBank(at) : isFree(at, 0, 0)));
  const doubled = poles.filter((a, i) => poles.some((b, j) => j > i && isDoubled(a, b)));
  return [
    ...misplaced.map(([kind, at]) => `${kind} salah tempat di ${at.map(Math.round).join(', ')}`),
    ...doubled.map(({ x, y }) => `lampu merah dobel di ${Math.round(x)}, ${Math.round(y)}`),
  ];
}

/** Dinilai untuk semua petak sekaligus, karena jalan di satu petak bisa baru bertemu di petak sebelahnya. */
export function checkConnection(graphs: readonly RoadGraph[]): string[] {
  const share = mainGraphShare({
    nodes: new Map(graphs.flatMap(({ nodes }) => [...nodes])),
    edges: graphs.flatMap(({ edges }) => edges),
  });
  if (share >= MIN_MAIN_GRAPH_SHARE) return [];
  return [`Graf utama hanya memuat ${(share * 100).toFixed(1)}% panjang jalan`];
}

/** Daftar masalah yang harus menghentikan build. Kosong berarti aman. */
export async function validateArea(build: AreaBuild): Promise<string[]> {
  const chunks = [...build.files].filter(([name]) => name.startsWith('c_'));
  const problems = (await Promise.all(chunks.map(([name, bytes]) => checkChunk(name, bytes)))).flat();
  problems.push(...(await checkNetwork(build)), ...(await checkPlacement(build)));
  const { start } = build.manifest;
  if (start && build.buildings.some(({ rings }) => insideRings([start.x, start.y], rings))) {
    problems.push('Titik mulai berada di dalam gedung');
  }
  return problems;
}
