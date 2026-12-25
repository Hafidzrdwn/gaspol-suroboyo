import type { DecodedChunk, DecodedMesh } from '../../world/decodeChunk';
import { LOOK } from './roadShader';

/** Satu chunk digabung menjadi satu mesh. Posisi dalam sentimeter dari pusat chunk, sumbu sim. */
export interface PackedChunk {
  position: Int16Array;
  normal: Int8Array;
  /**
   * Empat angka per titik.
   * Angka ketiga selalu nomor palet, cara menggambar (`LOOK`), dan urutan tumpuk.
   * Dinding: kolom jendela dan lantai, keduanya dikali `CELL_SCALE`, lalu benih di angka keempat.
   * Jalan: jarak ke samping dan memanjang (cm), lalu ciri dari `packTraits` di angka keempat.
   */
  detail: Uint16Array;
  index: Uint16Array | Uint32Array;
}

export const CELL_SCALE = 256;
export const LOOK_STEP = 32;
export const RANK_STEP = 512;
const WINDOW_EVERY_DM = 26;
const FLOOR_CM = 320;
const UINT16_LIMIT = 65536;

/** Membagi tiap dinding menjadi kolom dan lantai utuh, jadi jendela tidak terpotong di sudut. */
function addWindows({ position, facade }: DecodedMesh, detail: Uint16Array, base: number): void {
  if (!facade) return;
  const vertices = facade.length / 2;
  for (let i = 0; i < vertices; ) {
    // Dinding mulai dari tanah dan punya empat titik, segitiga pelana mulai dari ujung dinding.
    const isWall = position[i * 3 + 2]! < 0;
    if (!isWall) {
      i += 3;
      continue;
    }
    const lengthDm = facade[(i + 1) * 2]! - facade[i * 2]!;
    const columns = Math.min(255, Math.round(lengthDm / WINDOW_EVERY_DM));
    const floors = Math.max(1, Math.round(position[(i + 2) * 3 + 2]! / FLOOR_CM));
    const seed = Math.max(1, facade[i * 2 + 1]!);
    for (let corner = 0; corner < 4; corner++) {
      const at = (base + i + corner) * 4;
      detail[at] = corner === 1 || corner === 2 ? columns * CELL_SCALE : 0;
      detail[at + 1] = corner >= 2 ? floors * CELL_SCALE : 0;
      detail[at + 2]! += LOOK.wall * LOOK_STEP;
      detail[at + 3] = seed;
    }
    i += 4;
  }
}

const LOOK_OF_TINT: Partial<
  Record<DecodedMesh['layer'], readonly [look: number, byTint: Record<number, number>]>
> = {
  ground: [LOOK.grass, {}],
  road: [LOOK.asphalt, { 20: LOOK.concrete, 21: LOOK.paving }],
  sidewalk: [LOOK.tiles, { 19: LOOK.grass, 22: LOOK.patterned, 25: LOOK.concrete }],
  kerb: [LOOK.kerb, {}],
  marking: [LOOK.marking, {}],
};
/** Marka selalu di atas permukaan jalan mana pun. */
const MARKING_RANK = 20;

function copyVertices(mesh: DecodedMesh, out: PackedChunk, base: number): void {
  const { layer, position, tint, way } = mesh;
  const [usual, byTint] = LOOK_OF_TINT[layer] ?? [LOOK.plain, {}];
  for (let v = 0; v < tint.length; v++) {
    const at = (base + v) * 4;
    for (let axis = 0; axis < 3; axis++) out.position[at + axis] = position[v * 3 + axis]!;
    const look = byTint[tint[v]!] ?? usual;
    const rank = layer === 'marking' ? MARKING_RANK : (way?.[v * 4 + 3] ?? 0);
    out.detail[at + 2] = tint[v]! + look * LOOK_STEP + rank * RANK_STEP;
    if (!way) continue;
    out.detail[at] = way[v * 4]!;
    out.detail[at + 1] = way[v * 4 + 1]!;
    out.detail[at + 3] = way[v * 4 + 2]!;
  }
  out.normal.set(mesh.normal, base * 4);
}

export function packChunk({ meshes }: DecodedChunk): PackedChunk {
  const vertices = meshes.reduce((sum, { tint }) => sum + tint.length, 0);
  const indices = meshes.reduce((sum, { index }) => sum + index.length, 0);
  const out: PackedChunk = {
    // Empat angka per titik supaya tiap titik mulai di kelipatan 4 byte.
    position: new Int16Array(vertices * 4),
    normal: new Int8Array(vertices * 4),
    detail: new Uint16Array(vertices * 4),
    index: vertices < UINT16_LIMIT ? new Uint16Array(indices) : new Uint32Array(indices),
  };
  let base = 0;
  let at = 0;
  for (const mesh of meshes) {
    copyVertices(mesh, out, base);
    if (mesh.layer === 'building') addWindows(mesh, out.detail, base);
    for (const i of mesh.index) out.index[at++] = base + i;
    base += mesh.tint.length;
  }
  return out;
}
