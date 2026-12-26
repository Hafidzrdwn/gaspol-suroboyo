import type { ChunkAnswer, ChunkRequest } from './chunkReader';
import { type ReadyChunk, readyChunk } from './readyChunk';

const buffersOf = ({ mesh, water, props }: ReadyChunk) => [
  ...(water ? [water.position.buffer, water.index.buffer] : []),
  ...new Set(
    [mesh.position, mesh.normal, mesh.detail, mesh.index, ...props.map(({ instances }) => instances)].map(
      ({ buffer }) => buffer,
    ),
  ),
];

addEventListener('message', async ({ data }: MessageEvent<ChunkRequest>) => {
  const { id } = data;
  try {
    const chunk = await readyChunk(data);
    postMessage({ id, chunk } satisfies ChunkAnswer, { transfer: buffersOf(chunk) });
  } catch (error) {
    postMessage({ id, error: String(error) } satisfies ChunkAnswer);
  }
});
