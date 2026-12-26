import type { DecodedChunk, DecodedMesh } from '../../world/decodeChunk';
import { FLOOR_M } from '../../world/facades';
import { chunkCenter } from '../../world/mapFormat';
import type { Site } from '../../world/placeSites';
import { MARKING_ORDER } from '../../world/roadTraits';
import { addSignParts } from '../signs/signParts';
import { addFacadeParts } from './facadeParts';
import { LOOK } from './looks';
import type { Sheets } from './partSheet';
import { PartSheet } from './partSheet';
import { addRoofParts } from './roofParts';
import { roughMeshes } from './roughParts';
import { addSiteParts } from './siteParts';
import { columnsOf, eachWall } from './walls';

/** Satu chunk digabung menjadi satu mesh. Posisi dalam sentimeter dari pusat chunk, sumbu sim. */
export interface PackedChunk {
  position: Int16Array;
  normal: Int8Array;
  /**
   * Empat angka per titik.
   * Angka ketiga selalu nomor palet, cara menggambar (`LOOK`), dan urutan tumpuk.
   * Dinding: kolom jendela dan lantai, keduanya dikali `CELL_SCALE`, lalu ciri `packStyle` di angka keempat.
   * Papan: letak di lembar gambar (`TEXEL_STEP` per piksel), lalu terangnya di malam hari.
   * Jalan: jarak ke samping dan memanjang (cm), lalu ciri dari `packTraits` di angka keempat.
   */
  detail: Uint16Array;
  index: Uint16Array | Uint32Array;
  /** Banyaknya `index` yang tetap digambar dari jauh. Sisanya ornamen kecil. */
  farCount: number;
}

export const CELL_SCALE = 256;
export const LOOK_STEP = 64;
export const RANK_STEP = 1024;
const UINT16_LIMIT = 65536;

/** Membagi tiap dinding menjadi kolom dan lantai utuh, jadi jendela tidak terpotong di sudut. */
function addWindows(walls: DecodedMesh, detail: Uint16Array, base: number): void {
  eachWall(walls, (first, { kind }, { lengthM, heightM }) => {
    const columns = columnsOf(lengthM, kind);
    const floors = Math.max(1, Math.round(heightM / FLOOR_M));
    for (let corner = 0; corner < 4; corner++) {
      const at = (base + first + corner) * 4;
      detail[at] = corner === 1 || corner === 2 ? columns * CELL_SCALE : 0;
      detail[at + 1] = corner >= 2 ? floors * CELL_SCALE : 0;
      detail[at + 3] = walls.facade![(first + corner) * 2 + 1]!;
    }
  });
}

/** Lapisan dari peta ditambah ornamen yang dibuat saat chunk dibuka. */
type PackLayer = DecodedMesh['layer'] | 'trim' | 'metal' | 'sign' | 'floor' | 'hump' | 'hole';
type PackMesh = Omit<DecodedMesh, 'layer'> & { layer: PackLayer };

const emptySheets = () => ({
  trim: new PartSheet(),
  metal: new PartSheet(),
  sign: new PartSheet(),
  floor: new PartSheet(),
});
const toMeshes = ({ trim, metal, sign, floor }: Sheets): PackMesh[] => [
  trim.toMesh('trim'),
  metal.toMesh('metal'),
  sign.toMesh('sign'),
  floor.toMesh('floor'),
];

/** Mahkota menara terlihat dari jauh. Lis, kanopi, tandon, dan rangka papan hanya dari dekat. */
function ornamentsOf(
  { cx, cy, meshes, decks, signs, bumps }: DecodedChunk,
  sites: readonly Site[],
): { far: PackMesh[]; near: PackMesh[] } {
  const [far, near] = [emptySheets(), emptySheets()];
  const walls = meshes.find(({ layer }) => layer === 'building');
  if (walls) addFacadeParts(walls, near, far);
  addRoofParts(decks, near, far);
  addSignParts(signs, near, far);
  for (const site of sites) addSiteParts(site, [chunkCenter(cx), chunkCenter(cy)], near, far);
  return { far: toMeshes(far), near: [...toMeshes(near), ...roughMeshes(bumps)] };
}

const indexCount = (meshes: readonly PackMesh[]) => meshes.reduce((sum, { index }) => sum + index.length, 0);

const LOOK_OF_TINT: Partial<Record<PackLayer, readonly [look: number, byTint: Record<number, number>]>> = {
  ground: [LOOK.yard, { 19: LOOK.grass }],
  road: [LOOK.asphalt, { 20: LOOK.concrete, 21: LOOK.paving }],
  sidewalk: [LOOK.tiles, { 19: LOOK.grass, 22: LOOK.patterned, 25: LOOK.concrete }],
  kerb: [LOOK.kerb, {}],
  marking: [LOOK.marking, {}],
  building: [LOOK.wall, {}],
  gable: [LOOK.plaster, {}],
  trim: [LOOK.plaster, {}],
  metal: [LOOK.metal, {}],
  sign: [LOOK.sign, {}],
  floor: [LOOK.concrete, {}],
  hump: [LOOK.kerb, {}],
  hole: [LOOK.hole, {}],
  roof: [
    LOOK.metal,
    { 12: LOOK.rooftile, 13: LOOK.rooftile, 14: LOOK.rooftile, 38: LOOK.rooftile, 20: LOOK.concrete },
  ],
};

function copyVertices(mesh: PackMesh, out: PackedChunk, base: number): void {
  const { layer, position, tint, way } = mesh;
  const [usual, byTint] = LOOK_OF_TINT[layer] ?? [LOOK.plain, {}];
  // Marka diurutkan lewat kedalaman, jadi tidak perlu lebih tinggi dan menutupi kaki ban.
  const isFlat = layer === 'road' || layer === 'marking';
  for (let v = 0; v < tint.length; v++) {
    const at = (base + v) * 4;
    for (let axis = 0; axis < 3; axis++) out.position[at + axis] = position[v * 3 + axis]!;
    if (isFlat) out.position[at + 2] = 0;
    const look = byTint[tint[v]!] ?? usual;
    const rank = layer === 'marking' ? MARKING_ORDER : (way?.[v * 4 + 3] ?? 0);
    out.detail[at + 2] = tint[v]! + look * LOOK_STEP + rank * RANK_STEP;
    if (!way) continue;
    out.detail[at] = way[v * 4]!;
    out.detail[at + 1] = way[v * 4 + 1]!;
    out.detail[at + 3] = way[v * 4 + 2]!;
  }
  out.normal.set(mesh.normal, base * 4);
}

/** `sites` hanya yang berdiri di chunk ini. */
export function packChunk(chunk: DecodedChunk, sites: readonly Site[]): PackedChunk {
  const { far, near } = ornamentsOf(chunk, sites);
  // Air sungai punya bahan sendiri.
  const land = chunk.meshes.filter(({ layer }) => layer !== 'water');
  const meshes: PackMesh[] = [...land, ...far, ...near];
  const vertices = meshes.reduce((sum, { tint }) => sum + tint.length, 0);
  const indices = indexCount(meshes);
  const out: PackedChunk = {
    // Empat angka per titik supaya tiap titik mulai di kelipatan 4 byte.
    position: new Int16Array(vertices * 4),
    normal: new Int8Array(vertices * 4),
    detail: new Uint16Array(vertices * 4),
    index: vertices < UINT16_LIMIT ? new Uint16Array(indices) : new Uint32Array(indices),
    farCount: indices - indexCount(near),
  };
  let base = 0;
  let at = 0;
  for (const mesh of meshes) {
    copyVertices(mesh, out, base);
    if (mesh.layer === 'building') addWindows(mesh as DecodedMesh, out.detail, base);
    for (const i of mesh.index) out.index[at++] = base + i;
    base += mesh.tint.length;
  }
  return out;
}
