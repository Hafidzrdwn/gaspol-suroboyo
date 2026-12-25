import { type DecodedChunk, type DecodedProps, decodeChunk } from '../../world/decodeChunk';
import { CHUNK_SIZE_M, chunkCenter } from '../../world/mapFormat';
import { isInSite, type Site } from '../../world/placeSites';
import { openDriveways } from './driveways';
import { type PackedChunk, packChunk } from './packChunk';

/** Isi chunk yang tinggal dikirim ke GPU. */
export interface ReadyChunk {
  cx: number;
  cy: number;
  mesh: PackedChunk;
  props: DecodedProps[];
}

/** Trotoar tinggi dipotong di depan SPBU dan bengkel. */
function withDriveways(chunk: DecodedChunk, sites: readonly Site[]): DecodedChunk {
  const [cx, cy] = [chunkCenter(chunk.cx), chunkCenter(chunk.cy)];
  const near = sites.filter(({ x, y }) => Math.max(Math.abs(x - cx), Math.abs(y - cy)) < CHUNK_SIZE_M);
  if (near.length === 0) return chunk;
  const isOpen = (x: number, y: number) => near.some((site) => isInSite(site, cx + x / 100, cy + y / 100));
  return { ...chunk, meshes: chunk.meshes.map((mesh) => openDriveways(mesh, isOpen)) };
}

export async function readyChunk(bytes: ArrayBuffer, sites: readonly Site[]): Promise<ReadyChunk> {
  const chunk = await decodeChunk(bytes);
  const { cx, cy, props } = chunk;
  return { cx, cy, props, mesh: packChunk(withDriveways(chunk, sites)) };
}
