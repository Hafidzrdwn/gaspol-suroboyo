import { decodeChunk, openGspl, readFloats } from '../../src/world/decodeChunk';
import type { ColliderHeader, GraphHeader } from '../../src/world/mapFormat';
import type { AreaBuild } from './assembleArea';
import { insideRings } from './geometry';
import { mainGraphShare } from './junctions';

const MIN_MAIN_GRAPH_SHARE = 0.85;

const asBlobPart = (bytes: Uint8Array) => bytes as Uint8Array<ArrayBuffer>;

async function checkChunk(name: string, bytes: Uint8Array): Promise<string[]> {
  const chunk = await decodeChunk(asBlobPart(bytes));
  const problems = chunk.meshes.flatMap(({ layer, position, normal, tint, facade, index }) => {
    const count = position.length / 3;
    const matched =
      normal.length === count * 4 && tint.length === count && (!facade || facade.length === count * 2);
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

/** Daftar masalah yang harus menghentikan build. Kosong berarti aman. */
export async function validateArea(build: AreaBuild): Promise<string[]> {
  const chunks = [...build.files].filter(([name]) => name.startsWith('c_'));
  const problems = (await Promise.all(chunks.map(([name, bytes]) => checkChunk(name, bytes)))).flat();
  problems.push(...(await checkNetwork(build)));
  const share = mainGraphShare(build.graph);
  if (share < MIN_MAIN_GRAPH_SHARE) {
    problems.push(`Graf utama hanya memuat ${(share * 100).toFixed(1)}% panjang jalan`);
  }
  const { start } = build.manifest;
  if (start && build.buildings.some(({ rings }) => insideRings([start.x, start.y], rings))) {
    problems.push('Titik mulai berada di dalam gedung');
  }
  return problems;
}
