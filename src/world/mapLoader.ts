import type { Basin } from '../sim/basin';
import { type Segment, SegmentGrid } from '../sim/collide';
import { type Gspl, openGspl, readFloats } from './decodeChunk';
import {
  type BufferRef,
  type ColliderHeader,
  chunkFile,
  type GraphHeader,
  type MapManifest,
  type SignalApproach,
  type SignalPole,
} from './mapFormat';
import { openPlaces, type Place, type RoofGrid } from './places';
import { readRiver } from './river';
import { type Road, RoadIndex } from './roadIndex';

const MAP_ROOT = '/map';
/** Manifest, graf, dinding, dan nama tempat untuk tiap petak. */
const FILES_PER_AREA = 4;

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
  river: Basin;
  /** Tepi Kalimas untuk digambar di peta. */
  water: Float32Array[];
  places: Place[];
  roofs: RoofGrid[];
  signals: SignalLight[];
  crossings: SignalCrossing[];
}

/** Satu tiang lampu merah beserta gilirannya. */
export interface SignalLight extends SignalPole {
  phase: number;
  phases: number;
}

/** Satu persimpangan berlampu beserta jalan-jalan yang datang ke sana. */
export interface SignalCrossing {
  phases: number;
  approaches: Array<Omit<SignalApproach, 'edge' | 'pole'> & { road: Road }>;
}

export async function fetchBytes(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} gagal dimuat (${response.status})`);
  return response.arrayBuffer();
}

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(`${MAP_ROOT}/${path}`);
  if (!response.ok) throw new Error(`${path} gagal dimuat (${response.status})`);
  return (await response.json()) as T;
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

export const roadsOf = (file: Gspl<GraphHeader>): Road[] =>
  file.header.edges.map(({ name, cls, width, lanes, oneway, bridge, from, to, points }) => ({
    name,
    cls,
    width,
    lanes,
    oneway,
    bridge,
    from: file.header.nodeIds[from]!,
    to: file.header.nodeIds[to]!,
    points: readFloats(file, points),
  }));

const ringsIn = (key: 'river' | 'decks', files: ReadonlyArray<Gspl<ColliderHeader>>) =>
  files.flatMap((file) => file.header[key].map((ref) => readFloats(file, ref)));

const lightsOf = ({ header }: Gspl<GraphHeader>): SignalLight[] =>
  header.signals.flatMap(({ phases, approaches }) =>
    approaches.flatMap(({ phase, pole }) => (pole ? [{ ...pole, phase, phases }] : [])),
  );

/** `roads` harus dari berkas yang sama, karena arah datang menyebut nomor jalannya. */
export const crossingsOf = ({ header }: Gspl<GraphHeader>, roads: readonly Road[]): SignalCrossing[] =>
  header.signals.map(({ phases, approaches }) => ({
    phases,
    approaches: approaches.map(({ edge, atEnd, phase, stopAlongM }) => ({
      road: roads[edge]!,
      atEnd,
      phase,
      stopAlongM,
    })),
  }));

/** Memuat semua yang dibutuhkan sebelum pemain boleh bergerak. */
export async function loadCityMap(onProgress: (share: number) => void): Promise<CityMap> {
  const areaIds = await fetchJson<string[]>('areas.json');
  let done = 0;
  const track = async <T>(work: Promise<T>): Promise<T> => {
    const result = await work;
    done++;
    onProgress(done / (areaIds.length * FILES_PER_AREA));
    return result;
  };
  const areas = await Promise.all(
    areaIds.map(async (id) => {
      const root = `${MAP_ROOT}/${id}`;
      const [manifest, graph, colliders, town] = await Promise.all([
        track(fetchJson<MapManifest>(`${id}/manifest.json`)),
        track(fetchBytes(`${root}/graph.gspl`).then((bytes) => openGspl<GraphHeader>(bytes))),
        track(fetchBytes(`${root}/colliders.gspl`).then((bytes) => openGspl<ColliderHeader>(bytes))),
        track(fetchBytes(`${root}/places.gspl`).then(openPlaces)),
      ]);
      const chunks = manifest.chunks.map(([cx, cy]) => {
        const url = `${root}/${chunkFile(cx, cy)}`;
        return { key: url, cx, cy, url };
      });
      return { manifest, graph, colliders, town, chunks };
    }),
  );
  const loaded = new Set(areaIds);
  const colliders = areas.map((area) => area.colliders);
  const roadsByArea = areas.map(({ graph }) => roadsOf(graph));
  const allRoads = roadsByArea.flat();
  const water = ringsIn('river', colliders);
  return {
    allRoads,
    manifests: areas.map(({ manifest }) => manifest),
    chunks: areas.flatMap(({ chunks }) => chunks),
    roads: new RoadIndex(allRoads),
    signals: areas.flatMap(({ graph }) => lightsOf(graph)),
    crossings: areas.flatMap(({ graph }, i) => crossingsOf(graph, roadsByArea[i]!)),
    walls: new SegmentGrid(colliders.flatMap((file) => segmentsOf(file, loaded))),
    river: readRiver(water, ringsIn('decks', colliders)),
    water,
    places: areas.flatMap(({ town }) => town.places),
    roofs: areas.map(({ town }) => town.roofs),
  };
}
