import type { TreeKind } from './treeKinds';

export const MAP_FORMAT_VERSION = 9;
export const CHUNK_SIZE_M = 256;

/** `offset` dalam byte dari awal area buffer, `count` jumlah angka (bukan jumlah titik). */
export interface BufferRef {
  offset: number;
  count: number;
}

export type MeshLayer =
  'ground' | 'road' | 'sidewalk' | 'kerb' | 'marking' | 'water' | 'building' | 'gable' | 'roof';
/** Perabot trotoar, kampung, dan tepi jalan. */
export type FurnitureKind =
  | 'bench'
  | 'gardenLamp'
  | 'bin'
  | 'planter'
  | 'bollard'
  | 'barrier'
  | 'waterBarrier'
  | 'utilityPole'
  | 'cart'
  | 'tent'
  | 'becak'
  | 'parkedBike';
export type PropKind = TreeKind | FurnitureKind | 'streetLamp' | 'cone' | 'roadSign' | 'signPole' | 'flag';

/** Titik memakai sumbu sim: x timur, y utara, z ke atas. Aspal ada di z = 0. */
export interface ChunkMesh {
  layer: MeshLayer;
  position: BufferRef;
  normal: BufferRef;
  tint: BufferRef;
  /** Dinding: jarak sepanjang dinding (dm) dan ciri dari `packStyle`. */
  facade: BufferRef | null;
  /**
   * Jalan, trotoar, dan kerb: empat angka per titik, yaitu jarak ke samping dan jarak memanjang (cm),
   * ciri dari `packTraits`, dan urutan tumpuk.
   */
  way: BufferRef | null;
  index: BufferRef;
}

export interface ChunkHeader {
  version: number;
  cx: number;
  cy: number;
  meshes: ChunkMesh[];
  /** Tiap benda: x dan y dari pusat chunk (m), arah, lalu skala. `form` membedakan bentuk satu jenis pohon. */
  props: Array<{ kind: PropKind; form: number; instances: BufferRef }>;
  /** Atap datar, `DECK_FIELDS` angka per gedung: x, y, z, radius (cm), arah (0,01 rad), ciri, warna. */
  decks: BufferRef;
  /** Papan dan spanduk, `SIGN_FIELDS` angka per papan. Urutannya sama dengan `Sign`. */
  signs: BufferRef;
  /** Polisi tidur dan lubang, `BUMP_FIELDS` angka: x, y (cm), arah (0,01 rad), setengah panjang dan lebar (cm), jenis. */
  bumps: BufferRef;
}

/** Rambu di tiang sendiri. Urutannya menjadi `form` benda `roadSign`. */
export const POST_SIGNS = ['noParking', 'noStopping', 'oneWay', 'noEntry', 'limit40', 'crossing'] as const;
export type PostSign = (typeof POST_SIGNS)[number];

export const DECK_FIELDS = 7;
export const SIGN_FIELDS = 9;
export const BUMP_FIELDS = 6;

/**
 * Cara papan terpasang. `board` rata di dinding, `blade` menjorok dari dinding, `banner` kain di antara
 * dua tiang, `billboard` di atas tiang besar, `guide` di lengan tiang, `flat` hanya gambarnya, `gate` di atas gapura,
 * `cable` dan `lights` rentangan kabel dengan `height` sebagai lengkungannya.
 */
export const SIGN_MOUNTS = [
  'board',
  'blade',
  'banner',
  'billboard',
  'guide',
  'flat',
  'gate',
  'cable',
  'lights',
  'plate',
] as const;
export type SignMount = (typeof SIGN_MOUNTS)[number];

/** Letak titik tengah dan ukuran dalam meter. `yaw` arah hadap muka papan. */
export interface Sign {
  x: number;
  y: number;
  z: number;
  yaw: number;
  width: number;
  height: number;
  /** Nomor gambar dari `signArt`. */
  art: number;
  mount: SignMount;
  /** Jarak tiang ke samping dari tengah papan, hanya untuk `guide`. */
  poleAside: number;
}

export type RoadClass =
  | 'motorway'
  | 'trunk'
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'unclassified'
  | 'residential'
  | 'living_street'
  | 'service';

/** Jalan satu arah selalu berjalan dari `from` ke `to`. */
export interface GraphEdge {
  from: number;
  to: number;
  name: string;
  cls: RoadClass;
  width: number;
  lanes: number;
  oneway: boolean;
  bridge: boolean;
  points: BufferRef;
}

/** Tiang lampu merah. `yaw` menghadap kendaraan yang datang. */
export interface SignalPole {
  x: number;
  y: number;
  yaw: number;
  /** Lengan menjulur ke atas lajur, untuk jalan lebar. */
  hasArm: boolean;
}

export interface SignalApproach {
  /** Nomor sisi di `edges`. */
  edge: number;
  /** Benar kalau kendaraan masuk ke persimpangan lewat ujung akhir sisi. */
  atEnd: boolean;
  /** Arah dengan fase yang sama menyala bersama. */
  phase: number;
  stopAlongM: number;
  pole: SignalPole | null;
}

/** Satu persimpangan nyata, yang bisa terdiri dari beberapa simpul. */
export interface SignalGroup {
  phases: number;
  approaches: SignalApproach[];
}

export interface GraphHeader {
  version: number;
  /** ID yang sama di dua petak berarti simpul yang sama. ID negatif adalah potongan di batas petak. */
  nodeIds: number[];
  nodes: BufferRef;
  edges: GraphEdge[];
  signals: SignalGroup[];
}

export interface ColliderHeader {
  version: number;
  walls: BufferRef;
  /** Dinding yang hanya dipasang selama petak tetangganya belum dimuat. */
  seams: Array<{ neighbor: string; walls: BufferRef }>;
}

export interface MapSpot {
  id: string;
  name: string;
  x: number;
  y: number;
}

export interface MapLandmark extends MapSpot {
  outlines: Array<Array<[x: number, y: number]>>;
}

export interface MapPlace extends MapSpot {
  kind: 'fuel' | 'repair';
}

export interface MapManifest {
  version: number;
  id: string;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  chunks: Array<[cx: number, cy: number]>;
  landmarks: MapLandmark[];
  places: MapPlace[];
  /** Nama jalan di papan, urut sesuai nomor gambarnya. Sama untuk semua petak. */
  streets: string[];
  start: { x: number; y: number; yaw: number } | null;
}

export const chunkFile = (cx: number, cy: number) => `c_${cx}_${cy}.gspl`;
export const chunkCoord = (metres: number) => Math.floor(metres / CHUNK_SIZE_M);
export const chunkCenter = (coord: number) => (coord + 0.5) * CHUNK_SIZE_M;
