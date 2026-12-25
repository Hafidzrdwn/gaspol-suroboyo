import type { ChunkAnswer, ChunkRequest } from './chunkReader';
import { type ReadyChunk, readyChunk } from './readyChunk';

const buffersOf = ({ mesh, props }: ReadyChunk) => [
  ...new Set(
    [mesh.position, mesh.normal, mesh.detail, mesh.index, ...props.map(({ instances }) => instances)].map(
      ({ buffer }) => buffer,
    ),
  ),
];

addEventListener('message', async ({ data: { id, bytes, sites } }: MessageEvent<ChunkRequest>) => {
  try {
    const chunk = await readyChunk(bytes, sites);
    postMessage({ id, chunk } satisfies ChunkAnswer, { transfer: buffersOf(chunk) });
  } catch (error) {
    postMessage({ id, error: String(error) } satisfies ChunkAnswer);
  }
});
