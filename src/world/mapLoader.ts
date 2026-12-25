import { type Segment, SegmentGrid } from '../sim/collide';
import { type Gspl, openGspl, readFloats } from './decodeChunk';
import {
  type BufferRef,
  type ColliderHeader,
  chunkFile,
  type GraphHeader,
  type MapManifest,
  type SignalPole,
} from './mapFormat';
import { type Road, RoadIndex } from './roadIndex';

const MAP_ROOT = '/map';
const AREA_IDS = ['pusat-a', 'pusat-b'] as const;
/** Manifest, graf, dan dinding untuk tiap petak. */
const FILES_PER_AREA = 3;

/** Satu file chunk. Dua petak bisa punya chunk dengan koordinat sama di perbatasannya. */
export interface ChunkRef {
  key: string;
  cx: number;
  cy: number;
  url: string;
}

export interface CityMap {
  manifests: MapManifest[];
  chunks: ChunkRef[];
  allRoads: Road[];
  roads: RoadIndex;
  walls: SegmentGrid;
  signals: SignalLight[];
}

/** Satu tiang lampu merah beserta gilirannya. */
export interface SignalLight extends SignalPole {
  phase: number;
  phases: number;
}

export async function fetchBytes(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} gagal dimuat (${response.status})`);
  return response.arrayBuffer();
}

async function fetchManifest(area: string): Promise<MapManifest> {
  const response = await fetch(`${MAP_ROOT}/${area}/manifest.json`);
  if (!response.ok) throw new Error(`Manifest ${area} gagal dimuat (${response.status})`);
  return (await response.json()) as MapManifest;
}

function wallsIn(file: Gspl<ColliderHeader>, ref: BufferRef): Segment[] {
  const v = readFloats(file, ref);
  return Array.from({ length: v.length / 4 }, (_, i) => ({
    ax: v[i * 4]!,
    ay: v[i * 4 + 1]!,
    bx: v[i * 4 + 2]!,
    by: v[i * 4 + 3]!,
  }));
}

function segmentsOf(file: Gspl<ColliderHeader>, loaded: ReadonlySet<string>): Segment[] {
  const { walls, seams } = file.header;
  const closed = seams.filter(({ neighbor }) => !loaded.has(neighbor));
  return [walls, ...closed.map((seam) => seam.walls)].flatMap((ref) => wallsIn(file, ref));
}

const roadsOf = (file: Gspl<GraphHeader>): Road[] =>
  file.header.edges.map(({ name, cls, width, lanes, oneway, from, to, points }) => ({
    name,
    cls,
    width,
    lanes,
    oneway,
    from: file.header.nodeIds[from]!,
    to: file.header.nodeIds[to]!,
    points: readFloats(file, points),
  }));

const lightsOf = ({ header }: Gspl<GraphHeader>): SignalLight[] =>
  header.signals.flatMap(({ phases, approaches }) =>
    approaches.flatMap(({ phase, pole }) => (pole ? [{ ...pole, phase, phases }] : [])),
  );

/** Memuat semua yang dibutuhkan sebelum pemain boleh bergerak. */
export async function loadCityMap(onProgress: (share: number) => void): Promise<CityMap> {
  let done = 0;
  const track = async <T>(work: Promise<T>): Promise<T> => {
    const result = await work;
    done++;
    onProgress(done / (AREA_IDS.length * FILES_PER_AREA));
    return result;
  };
  const areas = await Promise.all(
    AREA_IDS.map(async (id) => {
      const root = `${MAP_ROOT}/${id}`;
      const [manifest, graph, colliders] = await Promise.all([
        track(fetchManifest(id)),
        track(fetchBytes(`${root}/graph.gspl`).then(openGspl<GraphHeader>)),
        track(fetchBytes(`${root}/colliders.gspl`).then(openGspl<ColliderHeader>)),
      ]);
      const chunks = manifest.chunks.map(([cx, cy]) => {
        const url = `${root}/${chunkFile(cx, cy)}`;
        return { key: url, cx, cy, url };
      });
      return { manifest, graph, colliders, chunks };
    }),
  );
  const loaded = new Set<string>(AREA_IDS);
  const allRoads = areas.flatMap(({ graph }) => roadsOf(graph));
  return {
    allRoads,
    manifests: areas.map(({ manifest }) => manifest),
    chunks: areas.flatMap(({ chunks }) => chunks),
    roads: new RoadIndex(allRoads),
    signals: areas.flatMap(({ graph }) => lightsOf(graph)),
    walls: new SegmentGrid(areas.flatMap(({ colliders }) => segmentsOf(colliders, loaded))),
  };
}
