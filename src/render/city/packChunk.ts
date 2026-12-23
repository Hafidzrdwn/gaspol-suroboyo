import type { DecodedChunk, DecodedMesh } from '../../world/decodeChunk';

/** Satu chunk digabung menjadi satu mesh. Posisi dalam sentimeter dari pusat chunk, sumbu sim. */
export interface PackedChunk {
  position: Int16Array;
  normal: Int8Array;
  /**
   * Empat angka per titik: `u`, `v`, nomor palet, benih.
   * Dinding: `u` kolom jendela dan `v` lantai, keduanya dikali `CELL_SCALE`, benih minimal 1.
   * Jalan: `u` jarak dari sumbu (cm, digeser `LATERAL_ZERO`), `v` setengah lebar (cm), benih 0.
   */
  detail: Uint16Array;
  index: Uint16Array | Uint32Array;
}

export const CELL_SCALE = 256;
export const LATERAL_ZERO = 32768;
const WINDOW_EVERY_DM = 26;
const FLOOR_CM = 320;
const UINT16_LIMIT = 65536;
/** Cakram persimpangan sedikit lebih tinggi dari pita jalan, supaya jalur ban tidak berkedip. */
const DISC_LIFT_CM = 1;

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
      detail[at + 3] = seed;
    }
    i += 4;
  }
}

function isRibbon(index: Uint32Array, k: number): boolean {
  const b = index[k]!;
  const quad = [b, b + 1, b + 2, b, b + 2, b + 3].every((want, n) => index[k + n] === want);
  const nextFace = Math.min(...[6, 7, 8].map((n) => index[k + n] ?? Number.POSITIVE_INFINITY));
  return quad && nextFace >= b + 4;
}

/** Memberi pita jalan jarak ke sumbunya, dan mengangkat cakram persimpangan. */
function addLanes({ position, index }: DecodedMesh, out: PackedChunk, base: number): void {
  const ribbon = new Set<number>();
  for (let k = 0; k < index.length; ) {
    if (!isRibbon(index, k)) {
      k += 3;
      continue;
    }
    const v = index[k]!;
    const width = Math.hypot(
      position[v * 3]! - position[(v + 3) * 3]!,
      position[v * 3 + 1]! - position[(v + 3) * 3 + 1]!,
    );
    for (let corner = 0; corner < 4; corner++) {
      const at = (base + v + corner) * 4;
      out.detail[at] = LATERAL_ZERO + ((corner < 2 ? -1 : 1) * width) / 2;
      out.detail[at + 1] = width / 2;
      ribbon.add(v + corner);
    }
    k += 6;
  }
  for (let v = 0; v < position.length / 3; v++) {
    if (!ribbon.has(v)) out.position[(base + v) * 4 + 2] = position[v * 3 + 2]! + DISC_LIFT_CM;
  }
}

function copyVertices({ position, normal, tint }: DecodedMesh, out: PackedChunk, base: number): void {
  for (let v = 0; v < tint.length; v++) {
    const at = (base + v) * 4;
    for (let axis = 0; axis < 3; axis++) out.position[at + axis] = position[v * 3 + axis]!;
    out.detail[at + 2] = tint[v]!;
  }
  out.normal.set(normal, base * 4);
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
    if (mesh.layer === 'road') addLanes(mesh, out, base);
    for (const i of mesh.index) out.index[at++] = base + i;
    base += mesh.tint.length;
  }
  return out;
}
