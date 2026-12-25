import { type DecodedChunk, type DecodedProps, decodeChunk } from '../../world/decodeChunk';
import { CHUNK_SIZE_M, chunkCenter, SIGN_FIELDS } from '../../world/mapFormat';
import { isInSite, type Site } from '../../world/placeSites';
import { openDriveways } from './driveways';
import { type PackedChunk, packChunk } from './packChunk';

/** Lebar papan yang masih bisa menembus kanopi SPBU. */
const SIGN_REACH_M = 2;

/** Isi chunk yang tinggal dikirim ke GPU. */
export interface ReadyChunk {
  cx: number;
  cy: number;
  mesh: PackedChunk;
  props: DecodedProps[];
  bumps: Int16Array;
}

/** Papan di atas petak SPBU dan bengkel ikut hilang bersama tiangnya. */
const keepSigns = (signs: Int16Array, isOpen: (x: number, y: number) => boolean) =>
  signs.filter((_, i) => {
    const first = i - (i % SIGN_FIELDS);
    return !isOpen(signs[first]!, signs[first + 1]!);
  });

/** Trotoar tinggi dipotong di depan SPBU dan bengkel. */
function withDriveways(chunk: DecodedChunk, sites: readonly Site[]): DecodedChunk {
  const [cx, cy] = [chunkCenter(chunk.cx), chunkCenter(chunk.cy)];
  const near = sites.filter(({ x, y }) => Math.max(Math.abs(x - cx), Math.abs(y - cy)) < CHUNK_SIZE_M);
  if (near.length === 0) return chunk;
  const isWithin = (x: number, y: number, reachM: number) =>
    near.some((site) => isInSite(site, cx + x / 100, cy + y / 100, reachM));
  const isOpen = (x: number, y: number) => isWithin(x, y, 0);
  const signs = keepSigns(chunk.signs, (x, y) => isWithin(x, y, SIGN_REACH_M));
  return { ...chunk, signs, meshes: chunk.meshes.map((mesh) => openDriveways(mesh, isOpen)) };
}

export async function readyChunk(bytes: ArrayBuffer, sites: readonly Site[]): Promise<ReadyChunk> {
  const chunk = await decodeChunk(bytes);
  const { cx, cy, props, bumps } = chunk;
  return { cx, cy, props, bumps, mesh: packChunk(withDriveways(chunk, sites)) };
}
